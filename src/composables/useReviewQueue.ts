import { useRefreshOnFocus } from '@/composables/useRefreshOnFocus.ts';
import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
} from 'vue';
import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue';
import { getReviewQueueStub } from '@/api/labs/LabsApi.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

interface CourseOption {
  id: number | 'all';
  title: string;
}
interface UseReviewQueueResult {
  queue: Ref<ReviewQueueItem[]>;
  filteredQueue: ComputedRef<ReviewQueueItem[]>;
  courses: ComputedRef<CourseOption[]>;
  selectedCourseId: Ref<number | 'all'>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  reload: () => Promise<void>;
}

export function useReviewQueue(
  enabled: MaybeRefOrGetter<boolean> = true,
): UseReviewQueueResult {
  const queue = ref<ReviewQueueItem[]>([]);
  const selectedCourseId = ref<number | 'all'>('all');
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  let lastRequestId = 0;

  async function reload(): Promise<void> {
    if (!toValue(enabled)) {
      return;
    }
    const requestId = ++lastRequestId;
    isLoading.value = true;
    error.value = null;
    try {
      const result = await getReviewQueueStub();
      if (requestId === lastRequestId) {
        queue.value = result;
      }
    } catch (loadError: unknown) {
      if (requestId === lastRequestId) {
        queue.value = [];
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

  const filteredQueue = computed(() =>
    queue.value.filter(
      (item) =>
        selectedCourseId.value === 'all' ||
        item.courseId === selectedCourseId.value,
    ),
  );
  const courses = computed<CourseOption[]>(() => [
    { id: 'all', title: 'Все дисциплины' },
    ...Array.from(
      new Map(
        queue.value.map((item) => [
          item.courseId,
          { id: item.courseId, title: item.courseTitle },
        ]),
      ).values(),
    ),
  ]);

  useRefreshOnFocus(reload, enabled);
  watch(
    () => toValue(enabled),
    (value) => {
      if (value) {
        void reload();
      } else {
        lastRequestId += 1;
        queue.value = [];
        isLoading.value = false;
        error.value = null;
      }
    },
    { immediate: true },
  );
  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      lastRequestId += 1;
    });
  }
  return {
    queue,
    filteredQueue,
    courses,
    selectedCourseId,
    isLoading,
    error,
    reload,
  };
}
