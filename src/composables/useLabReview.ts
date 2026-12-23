import { getCurrentScope, onScopeDispose, ref, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, Ref } from 'vue';
import { getLabReviewStub } from '@/api/labs/LabsApi.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

interface UseLabReviewResult {
  review: Ref<LabReview | null>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  reload: () => Promise<void>;
}

export function useLabReview(
  attemptId: MaybeRefOrGetter<number | null>,
  enabled: MaybeRefOrGetter<boolean> = true,
): UseLabReviewResult {
  const review = ref<LabReview | null>(null);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  let lastRequestId = 0;

  async function reload(): Promise<void> {
    const requestId = ++lastRequestId;
    review.value = null;
    error.value = null;
    isLoading.value = false;
    if (!toValue(enabled)) {
      return;
    }
    const id = toValue(attemptId);
    if (id === null) {
      error.value = 'Выберите работу из очереди';
      return;
    }
    if (!Number.isSafeInteger(id) || id <= 0) {
      error.value = 'Попытка не найдена';
      return;
    }
    isLoading.value = true;
    try {
      const result = await getLabReviewStub(id);
      if (requestId === lastRequestId) {
        review.value = result;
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

  watch(
    () => [toValue(attemptId), toValue(enabled)] as const,
    () => {
      void reload();
    },
    { immediate: true },
  );
  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      lastRequestId += 1;
    });
  }
  return { review, isLoading, error, reload };
}
