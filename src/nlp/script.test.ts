import { describe, expect, it } from 'vitest';
import { containsJapanese, isKanaOnly } from './script';

describe('containsJapanese', () => {
  it.each([
    ['食べる', true],
    ['ひらがな', true],
    ['カタカナ', true],
    ['ｶﾀｶﾅ', true],
    ['Hello 世界', true],
    ['人々', true],
    ['Hello world', false],
    ['12345!?', false],
    ['', false],
  ])('%j → %s', (input, expected) => {
    expect(containsJapanese(input)).toBe(expected);
  });
});

describe('isKanaOnly', () => {
  it.each([
    ['これ', true],
    ['コーヒー', true],
    ['食べる', false],
    ['abc', false],
    ['', false],
  ])('%j → %s', (input, expected) => {
    expect(isKanaOnly(input)).toBe(expected);
  });
});
