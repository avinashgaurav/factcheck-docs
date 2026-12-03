// Right-click menus: "Use as Manti notes" saves the selection as notes; "Check with Manti" saves it as the draft and opens the popup.
const MENUS = [
  { id: "manti-check", title: "Check with Manti" },
  { id: "manti-notes", title: "Use as Manti notes" },
];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const m of MENUS) chrome.contextMenus.create({ ...m, contexts: ["selection"] });
  });
});

// selectionText flattens line breaks, so read the selection from the page when we can (activeTab is granted by the click)
async function selected(info, tab) {
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [info.frameId ?? 0] }, func: () => getSelection().toString() });
    if (res?.result?.trim()) return res.result;
  } catch { /* chrome:// pages, the PDF viewer and the web store block scripts */ }
  return info.selectionText ?? "";
}

async function openPopup() {
  try { await chrome.action.openPopup(); }
  catch { await chrome.windows.create({ url: "popup.html?win=1", type: "popup", width: 440, height: 680 }); }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const text = await selected(info, tab);
  if (info.menuItemId === "manti-notes") {
    await chrome.storage.local.set({ notes: text });
    chrome.action.setBadgeBackgroundColor({ color: "#14b8a6" });
    chrome.action.setBadgeText({ text: "notes" });
    setTimeout(() => chrome.action.setBadgeText({ text: "" }), 2500);
  } else if (info.menuItemId === "manti-check") {
    await chrome.storage.local.set({ draft: text, autorun: true });
    await openPopup();
  }
});
