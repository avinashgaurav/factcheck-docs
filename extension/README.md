# Manti for Chrome

Check an AI-written draft right where you are: ChatGPT, Gmail, Notion, a wiki, any page.

1. Select your notes on a page, right-click, **Use as Manti notes** (or paste them in the popup).
2. Select the AI's draft, right-click, **Check with Manti**.
3. Read the flags. **Fix and copy** fixes what is safe and copies the fixed draft.

The checks are the same 25 as the website and CLI, copied from `src/` at build time. They run in the extension; nothing is uploaded. The AI double-check is not in the extension yet.

Google Docs draws its page on a canvas, so its text can't be right-clicked: copy it and paste it into the popup.

## Try it before it's in the store

```bash
npm run build:extension
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `extension/` folder.

## Publish to the Chrome Web Store

`npm run build:extension` also writes `dist/manti-extension.zip`. Upload it at the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole) (one-time $5 registration). The listing text is in [docs/chrome-store/LISTING.md](../docs/chrome-store/LISTING.md).

## Privacy

Manti for Chrome collects nothing and sends nothing. Your notes and last draft are kept on your computer (`chrome.storage.local`) so they are there next time; **Clear** removes them. The extension reads a page only when you pick one of its right-click menu items, and only the text you selected.

## Versions

The extension has its own version in `extension/manifest.json`. Bump it whenever you rebuild for the store, including after engine changes in `src/`.
