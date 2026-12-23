import { effectScope, nextTick, ref } from 'vue';
import type { EffectScope } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { getReviewHistoryStub } from '@/api/labs/LabsApi.ts';
import { useReviewHistory } from '@/composables/useReviewHistory.ts';
import type { ReviewHistoryItem } from '@/api/labs/ReviewHistory.dto.ts';
import { reviewQueueFixture } from '../fixtures.ts';
vi.mock('@/api/labs/LabsApi.ts', () => ({ getReviewHistoryStub: vi.fn() }));
const items: ReviewHistoryItem[] = reviewQueueFixture.map((item) => ({
  ...item,
  studentGroup: item.id === 502 ? 'P0002' : item.studentGroup,
  result: 'accepted',
  attemptNumber: 1,
  grade: 0,
  maxGrade: 10,
  reviewedAt: null,
}));
let scope: EffectScope;
beforeEach(() => {
  scope = effectScope();
  vi.mocked(getReviewHistoryStub)
    .mockReset()
    .mockResolvedValue(structuredClone(items));
});
afterEach(() => {
  scope.stop();
});
describe('поиск и загрузка истории', () => {
  it('ищет без учёта регистра по нескольким полям одновременно', async () => {
    const state = scope.run(() => useReviewHistory());
    if (!state) {
      throw new Error('Нет состояния');
    }
    await flushPromises();
    state.search.value = '  p0000 СТУДЕНТ Работа Б 2 ';
    expect(state.filteredHistory.value.map((item) => item.id)).toEqual([501]);
    state.search.value = 'p000 ЛР 2';
    expect(state.filteredHistory.value.map((item) => item.id)).toEqual([501]);
    state.search.value = 'p000 ЛР1';
    expect(state.filteredHistory.value.map((item) => item.id)).toEqual([502]);
    state.search.value = 'несуществующий';
    expect(state.filteredHistory.value).toEqual([]);
    state.search.value = '';
    expect(state.filteredHistory.value).toHaveLength(2);
  });
  it('игнорирует поздний ответ после потери роли', async () => {
    let finish: (value: ReviewHistoryItem[]) => void = () => undefined;
    vi.mocked(getReviewHistoryStub).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const enabled = ref(true);
    const state = scope.run(() => useReviewHistory(enabled));
    enabled.value = false;
    await nextTick();
    finish(items);
    await flushPromises();
    expect(state?.history.value).toEqual([]);
    expect(state?.isLoading.value).toBe(false);
  });
  it('показывает ошибку и позволяет повторить запрос', async () => {
    vi.mocked(getReviewHistoryStub).mockRejectedValueOnce(new Error('Ошибка'));
    const state = scope.run(() => useReviewHistory());
    await flushPromises();
    expect(state?.error.value).toBe('Не удалось загрузить историю');
    await state?.reload();
    expect(state?.history.value).toHaveLength(2);
    expect(state?.error.value).toBeNull();
  });
});
