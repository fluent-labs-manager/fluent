import { useRefreshOnFocus } from '@/composables/useRefreshOnFocus.ts';
import { getCurrentScope, onScopeDispose, ref, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, Ref } from 'vue';

import { getTaughtCoursesStub } from '@/api/teaching/TeachingApi.ts';
import type {
  TaughtCourse,
  TaughtCourseScope,
} from '@/api/teaching/TaughtCourse.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

interface UseTaughtCoursesResult {
  courses: Ref<TaughtCourse[]>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  reload: () => Promise<void>;
}

// enabled — грузить ли данные: дисциплины есть только у преподавателя
export function useTaughtCourses(
  enabled: MaybeRefOrGetter<boolean> = true,
  scope: TaughtCourseScope = 'teaching',
): UseTaughtCoursesResult {
  const courses = ref<TaughtCourse[]>([]);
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
      const result = await getTaughtCoursesStub(scope);
      if (requestId === lastRequestId) {
        courses.value = result;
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
        courses.value = [];
        error.value = null;
        isLoading.value = false;
      }
    },
    { immediate: true },
  );

  return { courses, isLoading, error, reload };
}
