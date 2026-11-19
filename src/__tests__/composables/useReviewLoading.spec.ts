import { effectScope, nextTick, ref } from 'vue';
import type { EffectScope } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLabReviewStub, getReviewQueueStub } from '@/api/labs/LabsApi.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import { useReviewQueue } from '@/composables/useReviewQueue.ts';
import { useLabReview } from '@/composables/useLabReview.ts';
import { labReviewFixture, reviewQueueFixture } from '../fixtures.ts';

vi.mock('@/api/labs/LabsApi.ts', () => ({
  getLabReviewStub: vi.fn(),
  getReviewQueueStub: vi.fn(),
}));
let scope: EffectScope;
beforeEach(() => {
  scope = effectScope();
  vi.resetAllMocks();
});
afterEach(() => {
  scope.stop();
});

function pending<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('загрузка данных проверки', () => {
  it('поздний ответ первого обновления не перезаписывает свежую очередь', async () => {
    const first = pending<ReviewQueueItem[]>();
    vi.mocked(getReviewQueueStub)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce([]);
    const queue = scope.run(() => useReviewQueue());
    if (queue === undefined) {
      throw new Error('scope inactive');
    }
    await queue.reload();
    first.resolve(structuredClone(reviewQueueFixture));
    await flushPromises();
    expect(queue.queue.value).toEqual([]);
    expect(queue.isLoading.value).toBe(false);
  });

  it('при потере роли игнорирует незавершённую загрузку', async () => {
    const request = pending<ReviewQueueItem[]>();
    vi.mocked(getReviewQueueStub).mockReturnValue(request.promise);
    const enabled = ref(false);
    const queue = scope.run(() => useReviewQueue(enabled));
    if (queue === undefined) {
      throw new Error('scope inactive');
    }
    expect(getReviewQueueStub).not.toHaveBeenCalled();
    enabled.value = true;
    await nextTick();
    expect(getReviewQueueStub).toHaveBeenCalledOnce();
    enabled.value = false;
    await nextTick();
    request.resolve(structuredClone(reviewQueueFixture));
    await flushPromises();
    expect(queue.queue.value).toEqual([]);
    expect(queue.isLoading.value).toBe(false);
  });

  it('смена ID попытки игнорирует ответ предыдущей работы', async () => {
    const first = pending<LabReview>();
    const second = structuredClone(labReviewFixture);
    second.attempt.id = 502;
    second.student.name = 'Новый Студент';
    vi.mocked(getLabReviewStub)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(second);
    const id = ref(501);
    const review = scope.run(() => useLabReview(id));
    if (review === undefined) {
      throw new Error('scope inactive');
    }
    id.value = 502;
    await nextTick();
    await flushPromises();
    first.resolve(structuredClone(labReviewFixture));
    await flushPromises();
    expect(review.review.value?.student.name).toBe('Новый Студент');
    expect(review.review.value?.attempt.id).toBe(502);
  });

  it('после размонтирования не записывает поздний ответ', async () => {
    const request = pending<LabReview>();
    vi.mocked(getLabReviewStub).mockReturnValue(request.promise);
    const review = scope.run(() => useLabReview(501));
    if (review === undefined) {
      throw new Error('scope inactive');
    }
    scope.stop();
    request.resolve(structuredClone(labReviewFixture));
    await flushPromises();
    expect(review.review.value).toBeNull();
  });
});
