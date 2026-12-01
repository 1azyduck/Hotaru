import { containsJapanese } from '@/nlp/script';

// The content script runs inside every web page (in an isolated JS world: it sees the
// page's DOM but not the page's JS variables). Later: scanning, highlighting, hover card.
//
// Step 1 only proves the pipeline works: it logs whether the page has Japanese text.
// No host permission is declared yet, so `matches` here is what grants page access.

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    const text = document.body?.innerText ?? '';
    console.log('[Hotaru] content script loaded; Japanese on page:', containsJapanese(text));
  },
});
