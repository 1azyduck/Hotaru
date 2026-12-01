import { type MessageKey, t } from './i18n';

/** Fills every element marked data-i18n="key" with that message (checked by a unit test). */
export function applyI18n(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n as MessageKey);
  }
}
