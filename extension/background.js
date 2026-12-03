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

// the toolbar popup if Chrome allows it here, else one Manti window that is reused
async function openPopup() {
  try { await chrome.action.openPopup(); return; } catch {}
  const { winId } = await chrome.storage.session.get("winId");
  if (winId) { try { await chrome.windows.update(winId, { focused: true }); return; } catch {} }
  const w = await chrome.windows.create({ url: "popup.html?win=1", type: "popup", width: 440, height: 680 });
  await chrome.storage.session.set({ winId: w.id });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "manti-check") chrome.action.setBadgeText({ text: "" }).catch(() => {});
  const text = await selected(info, tab);
  if (info.menuItemId === "manti-notes") {
    await chrome.storage.local.set({ notes: text });
    // a short "notes" badge confirms the save (if the worker sleeps first, the next click clears it)
    chrome.action.setBadgeBackgroundColor({ color: "#14b8a6" }).catch(() => {});
    chrome.action.setBadgeText({ text: "notes" }).catch(() => {});
    setTimeout(() => chrome.action.setBadgeText({ text: "" }).catch(() => {}), 2500);
  } else if (info.menuItemId === "manti-check") {
    await chrome.storage.local.set({ draft: text, autorun: true });
    try { await openPopup(); } catch { await chrome.storage.local.set({ autorun: false }); }
  }
});
