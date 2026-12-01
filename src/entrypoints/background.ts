// The background script: the extension's long-lived "server" process.
// In MV3 it is event-driven: the browser can unload it when idle and wake it on events
// (alarms, messages, startup). Never rely on global variables surviving between events.
// Later: sync engine, knowledge store access, analyzer worker, badge updates.

export default defineBackground(() => {
  console.log('[Hotaru] background started', { id: browser.runtime.id });
});
