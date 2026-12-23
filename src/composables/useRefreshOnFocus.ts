import { getCurrentScope, onScopeDispose, toValue } from 'vue';
import type { MaybeRefOrGetter } from 'vue';

// Перечитываем серверный снимок при возвращении к открытой вкладке.
// Подписка принадлежит экземпляру страницы и удаляется при размонтировании.
export function useRefreshOnFocus(
  reload: () => Promise<void>,
  enabled: MaybeRefOrGetter<boolean> = true,
): void {
  let scheduled = false;
  let active = true;
  function refresh(): void {
    if (
      document.visibilityState !== 'visible' ||
      !toValue(enabled) ||
      scheduled
    ) {
      return;
    }
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (active && toValue(enabled)) {
        void reload();
      }
    });
  }
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    });
  }
}
