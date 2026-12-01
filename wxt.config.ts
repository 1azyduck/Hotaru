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
    // Permissions are intentionally empty for now. They get added per roadmap step:
    // `storage`/`alarms` and http://127.0.0.1:8765/* (AnkiConnect) in step 2.
    permissions: [],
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
