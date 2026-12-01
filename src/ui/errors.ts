// One user-facing explanation (with the fix) per error kind.

import type { ConnectResult } from '@/sources/anki/setup';
import type { SyncErrorKind } from '@/shared/settings';
import { t } from './i18n';

type FailedConnect = Extract<ConnectResult, { ok: false }>['kind'];
export type ErrorKind = SyncErrorKind | FailedConnect;

export function errorText(kind: ErrorKind, detail = ''): string {
  switch (kind) {
    case 'unreachable':
      return t('errUnreachable');
    case 'forbidden':
      // The origin AnkiConnect must trust: moz-extension://<id> or chrome-extension://<id>
      return t('errForbidden', new URL(browser.runtime.getURL('/')).origin);
    case 'permission_denied':
      return t('errPermissionDenied');
    case 'api_key':
      return t('errApiKey');
    case 'old_version':
      return t('errOldVersion');
    case 'anki_error':
      return t('errAnkiError', detail);
    case 'bad_response':
      return t('errBadResponse');
    case 'not_configured':
      return t('errNotConfigured');
    case 'unknown':
      return t('errUnknown', detail);
  }
}
