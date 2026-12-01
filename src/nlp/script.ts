// Character-script helpers. Pure functions with no browser APIs, so they are easy to unit test.

// Unicode ranges:
//   Hiragana  U+3040–U+309F
//   Katakana  U+30A0–U+30FF (plus halfwidth U+FF66–U+FF9F)
//   CJK Unified Ideographs U+4E00–U+9FFF, Extension A U+3400–U+4DBF
//   々 (U+3005, the kanji repetition mark)
const JAPANESE_CHAR = /[぀-ゟ゠-ヿｦ-ﾟ㐀-䶿一-鿿々]/u;
const KANA_ONLY = /^[぀-ゟ゠-ヿｦ-ﾟー]+$/u;

/** True if the string contains at least one kana or kanji character. */
export function containsJapanese(text: string): boolean {
  return JAPANESE_CHAR.test(text);
}

/** True if the string is non-empty and made only of hiragana/katakana (and ー). */
export function isKanaOnly(text: string): boolean {
  return KANA_ONLY.test(text);
}
