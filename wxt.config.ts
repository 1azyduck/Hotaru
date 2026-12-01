import { defineConfig } from 'wxt';

// WXT config: https://wxt.dev/api/config.html
// WXT generates manifest.json from this file plus the files in src/entrypoints/.
export default defineConfig({
  srcDir: 'src',
  // WXT defaults Firefox to Manifest V2; we want MV3 everywhere.
  manifestVersion: 3,
  manifest: {
    // __MSG_x__ placeholders are filled from public/_locales/<lang>/messages.json.
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // Keep these minimal; every addition is shown to users at install time.
    // storage: settings + sync state. alarms: periodic sync. (IndexedDB needs no permission.)
    permissions: ['storage', 'alarms'],
    // AnkiConnect on its default port. Page access for highlighting comes from the
    // content script's `matches`.
    host_permissions: ['http://127.0.0.1:8765/*', 'http://localhost:8765/*'],
    action: {
      default_title: '__MSG_extName__',
    },
    browser_specific_settings: {
      gecko: {
        // A stable add-on ID is required by Firefox for storage APIs and for publishing.
        // Change it before the first AMO submission if you want a different one.
        id: 'hotaru@hotaru-extension',
        strict_min_version: '142.0',
        // Firefox requires new extensions to declare data collection. We collect nothing.
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  },
});
