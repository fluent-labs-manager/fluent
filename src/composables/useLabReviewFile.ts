import {
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue';
import type { MaybeRefOrGetter, Ref, ShallowRef } from 'vue';
import { getLabAttemptFileStub } from '@/api/labs/LabsApi.ts';
import type { LabAttempt } from '@/api/labs/LabAttempt.dto.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import { createLabFilePreview, downloadLabFile } from '@/utils/LabFile.ts';
import type { LabFilePreview } from '@/utils/LabFile.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

interface UseLabReviewFileResult {
  preview: ShallowRef<LabFilePreview | null>;
  isOpen: Ref<boolean>;
  busy: Ref<'preview' | 'download' | null>;
  error: Ref<string | null>;
  openPreview: () => Promise<void>;
  closePreview: () => void;
  download: (attempt?: LabAttempt) => Promise<void>;
}

export function useLabReviewFile(
  source: MaybeRefOrGetter<LabReview | null>,
  enabled: MaybeRefOrGetter<boolean> = true,
): UseLabReviewFileResult {
  const preview = shallowRef<LabFilePreview | null>(null);
  const isOpen = ref(false);
  const busy = ref<'preview' | 'download' | null>(null);
  const error = ref<string | null>(null);
  let generation = 0;

  function closePreview(): void {
    generation += 1;
    preview.value?.dispose();
    preview.value = null;
    isOpen.value = false;
    busy.value = null;
  }
  watch(
    () => [toValue(source)?.attempt.id, toValue(enabled)] as const,
    () => {
      closePreview();
      error.value = null;
    },
    { flush: 'sync' },
  );
  if (getCurrentScope() !== undefined) {
    onScopeDispose(closePreview);
  }

  async function load(
    action: 'preview' | 'download',
    attempt?: LabAttempt,
  ): Promise<void> {
    const review = toValue(source);
    if (!toValue(enabled) || review === null || busy.value !== null) {
      return;
    }
    const target = attempt ?? review.attempt;
    if (target.file === null) {
      error.value = 'Файл не приложен';
      return;
    }
    const requestGeneration = generation;
    busy.value = action;
    error.value = null;
    if (action === 'preview') {
      preview.value?.dispose();
      preview.value = null;
      isOpen.value = true;
    }
    try {
      const file = await getLabAttemptFileStub(target.id);
      if (requestGeneration !== generation) {
        return;
      }
      if (action === 'download') {
        downloadLabFile(file, target.file.name);
      } else {
        const result = await createLabFilePreview(file, target.file.name);
        if (requestGeneration !== generation) {
          result?.dispose();
          return;
        }
        preview.value = result;
      }
    } catch (fileError: unknown) {
      if (requestGeneration === generation) {
        error.value =
          fileError instanceof ApiRequestError
            ? fileError.message
            : 'Не удалось открыть файл. Повторите запрос.';
      }
    } finally {
      if (requestGeneration === generation) {
        busy.value = null;
      }
    }
  }

  return {
    preview,
    isOpen,
    busy,
    error,
    openPreview: () => load('preview'),
    closePreview,
    download: (attempt) => load('download', attempt),
  };
}
