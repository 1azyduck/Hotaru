// Cleaning Anki field values. Fields are HTML and may contain Anki's furigana syntax.
// Pure string functions (no DOMParser), because Chrome's MV3 background is a service worker
// without a DOM.

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (match, name: string) => {
    if (name[0] === '#') {
      const code =
        name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : +name.slice(1);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? match;
  });
}

/** HTML field value → plain text: drops tags, [sound:...] refs, entities; collapses spaces. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/\[sound:[^\]]*\]/g, ' ')
      .replace(/<(br|\/div|\/p|\/li)\b[^>]*>/gi, ' ')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

// Anki furigana syntax: "日本[にほん]語[ご]", with an optional space before each base so that
// "評[ひょう] 価[か]" works. Same pattern Anki itself uses: / ?([^ >]+?)\[(.+?)\]/.
const FURIGANA = / ?([^ >[\]]+?)\[([^\]]+)\]/g;

export function hasFurigana(text: string): boolean {
  return /\[[^\]]+\]/.test(text);
}

/** "食[た]べる" → { text: "食べる", reading: "たべる" }. Text without brackets is unchanged. */
export function parseFurigana(text: string): { text: string; reading: string } {
  return {
    text: text.replace(FURIGANA, '$1').trim(),
    reading: text.replace(FURIGANA, '$2').trim(),
  };
}
