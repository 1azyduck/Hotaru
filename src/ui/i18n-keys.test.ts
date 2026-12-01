// data-i18n="key" in HTML isn't type-checked, so check here that every key exists.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const messages = JSON.parse(
  readFileSync(join(process.cwd(), 'public/_locales/en/messages.json'), 'utf8'),
) as Record<string, unknown>;

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? htmlFiles(join(dir, e.name))
      : e.name.endsWith('.html')
        ? [join(dir, e.name)]
        : [],
  );
}

describe('data-i18n keys', () => {
  for (const file of htmlFiles(join(process.cwd(), 'src/entrypoints'))) {
    it(`exist in messages.json: ${file.split(/[\\/]src[\\/]/)[1]}`, () => {
      const keys = [...readFileSync(file, 'utf8').matchAll(/data-i18n="([^"]+)"/g)].map(
        (m) => m[1]!,
      );
      expect(keys.filter((k) => !(k in messages))).toEqual([]);
    });
  }
});
