import { useRefreshOnFocus } from '@/composables/useRefreshOnFocus.ts';
import { getCurrentScope, onScopeDispose, ref, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, Ref } from 'vue';

import { getSemestersStub } from '@/api/semesters/SemestersApi.ts';
import type { Semester } from '@/api/semesters/Semester.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

interface UseSemestersResult {
  semesters: Ref<Semester[]>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  reload: () => Promise<void>;
}

// enabled — грузить ли данные
export function useSemesters(
  enabled: MaybeRefOrGetter<boolean> = true,
): UseSemestersResult {
  const semesters = ref<Semester[]>([]);
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  let lastRequestId = 0;
  async function load(background = false): Promise<void> {
    if (!toValue(enabled)) {
      return;
    }
    const requestId = ++lastRequestId;
    if (!background) {
      isLoading.value = true;
    }
    error.value = null;
    try {
      const result = await getSemestersStub();
      if (requestId === lastRequestId) {
        semesters.value = result;
      }
    } catch (loadError: unknown) {
      if (requestId === lastRequestId) {
        error.value =
          loadError instanceof ApiRequestError
            ? loadError.message
            : 'Неизвестная ошибка';
      }
    } finally {
      if (requestId === lastRequestId) {
        isLoading.value = false;
      }
    }
  }
  async function reload(): Promise<void> {
    await load();
  }
  useRefreshOnFocus(() => load(true), enabled);
  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      lastRequestId += 1;
    });
  }

  watch(
    () => toValue(enabled),
    (isEnabled) => {
      if (isEnabled) {
        void reload();
      } else {
        lastRequestId += 1;
        semesters.value = [];
        error.value = null;
        isLoading.value = false;
      }
    },
    { immediate: true },
  );

  return { semesters, isLoading, error, reload };
}
