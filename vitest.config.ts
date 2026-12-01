import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  // WxtVitest gives tests the same @/ aliases and auto-imports as the extension,
  // and an in-memory fake of the `browser` API.
  plugins: [WxtVitest()],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
