import { getCurrentScope, onScopeDispose, ref, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, Ref } from 'vue';
import { getLabAttemptFileStub } from '@/api/labs/LabsApi.ts';
import type { LabAttempt } from '@/api/labs/LabAttempt.dto.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import { downloadLabFile } from '@/utils/LabFile.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

interface UseLabReviewFileResult {
  isDownloading: Ref<boolean>;
  error: Ref<string | null>;
  download: (attempt?: LabAttempt) => Promise<void>;
}

export function useLabReviewFile(
  source: MaybeRefOrGetter<LabReview | null>,
  enabled: MaybeRefOrGetter<boolean> = true,
): UseLabReviewFileResult {
  const isDownloading = ref(false);
  const error = ref<string | null>(null);
  let generation = 0;

  function reset(): void {
    generation += 1;
    isDownloading.value = false;
    error.value = null;
  }

  watch(
    [
      (): number | undefined => toValue(source)?.attempt.id,
      (): boolean => toValue(enabled),
    ],
    reset,
    { flush: 'sync' },
  );
  if (getCurrentScope() !== undefined) {
    onScopeDispose(reset);
  }

  async function download(attempt?: LabAttempt): Promise<void> {
    const review = toValue(source);
    if (!toValue(enabled) || review === null || isDownloading.value) {
      return;
    }
    const target = attempt ?? review.attempt;
    if (target.file === null) {
      error.value = 'Файл не приложен';
      return;
    }
    const requestGeneration = generation;
    isDownloading.value = true;
    error.value = null;
    try {
      const file = await getLabAttemptFileStub(target.id);
      if (requestGeneration === generation) {
        downloadLabFile(file, target.file.name);
      }
    } catch (fileError: unknown) {
      if (requestGeneration === generation) {
        error.value =
          fileError instanceof ApiRequestError
            ? fileError.message
            : 'Не удалось скачать файл. Повторите запрос.';
      }
    } finally {
      if (requestGeneration === generation) {
        isDownloading.value = false;
      }
    }
  }

  return { isDownloading, error, download };
}
