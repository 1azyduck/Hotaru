// Popup script. Runs each time the toolbar popup opens and is destroyed when it closes.
// Later: comprehension score, sync status, global/per-site toggles.

// UI text comes from public/_locales/<lang>/messages.json. WXT generates types for the
// message keys, so a typo in a key is a compile error rather than a blank label.
function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

setText('title', browser.i18n.getMessage('extName'));
setText('status', browser.i18n.getMessage('popupPlaceholder'));
