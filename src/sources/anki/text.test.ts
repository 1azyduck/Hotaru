import { describe, expect, it } from 'vitest';
import { hasFurigana, htmlToText, parseFurigana } from './text';

describe('htmlToText', () => {
  it.each([
    ['金', '金'],
    ['Welcome<br>', 'Welcome'],
    ['これは<b>金</b>がかかった。', 'これは金がかかった。'],
    ['a&nbsp;&amp;&nbsp;b', 'a & b'],
    ['&#39;x&#x41;&#65;', "'xAA"],
    ['&unknown;', '&unknown;'],
    ['[sound:abc.mp3]', ''],
    ['<div>one</div><div>two</div>', 'one two'],
    ['<img src="x.webp">', ''],
    ['  spaced \n  out ', 'spaced out'],
  ])('%j → %j', (input, expected) => {
    expect(htmlToText(input)).toBe(expected);
  });
});

describe('parseFurigana', () => {
  it.each([
    ['金[かね]', '金', 'かね'],
    ['食[た]べる', '食べる', 'たべる'],
    ['評[ひょう] 価[か]', '評価', 'ひょうか'],
    [' 日本[にほん]語[ご]', '日本語', 'にほんご'],
    ['お 金[かね]', 'お金', 'おかね'],
    ['たべる', 'たべる', 'たべる'],
  ])('%j → %j / %j', (input, text, reading) => {
    expect(parseFurigana(input)).toEqual({ text, reading });
  });

  it('detects furigana', () => {
    expect(hasFurigana('金[かね]')).toBe(true);
    expect(hasFurigana('金')).toBe(false);
  });
});
