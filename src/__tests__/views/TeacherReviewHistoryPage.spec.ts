import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import TeacherReviewHistoryPage from '@/views/TeacherReviewHistoryPage.vue';
import { getReviewHistoryStub } from '@/api/labs/LabsApi.ts';
import { useUserStore } from '@/stores/user.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import {
  reviewQueueFixture,
  studentFixture,
  teacherFixture,
} from '../fixtures.ts';
import type { ReviewHistoryItem } from '@/api/labs/ReviewHistory.dto.ts';
vi.mock('@/api/labs/LabsApi.ts', () => ({ getReviewHistoryStub: vi.fn() }));
const items: ReviewHistoryItem[] = reviewQueueFixture.map((item) => ({
  ...item,
  result: 'accepted',
  attemptNumber: 1,
  grade: 0,
  maxGrade: 10,
  reviewedAt: null,
}));
const mounted: ReturnType<typeof mount>[] = [];
beforeEach(() => {
  vi.mocked(getReviewHistoryStub)
    .mockReset()
    .mockResolvedValue(structuredClone(items));
});
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => {
    wrapper.unmount();
  });
});
async function mountPage(student = false): Promise<{
  wrapper: ReturnType<typeof mount>;
  router: ReturnType<typeof createRouter>;
}> {
  const pinia = createPinia();
  setActivePinia(pinia);
  useUserStore().user = structuredClone(
    student ? studentFixture : teacherFixture,
  );
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/grading',
        name: 'grading-history',
        component: TeacherReviewHistoryPage,
      },
      {
        path: '/grading/:attemptId',
        name: 'grading',
        component: { template: '<div />' },
      },
    ],
  });
  await router.push('/grading');
  const wrapper = mount(TeacherReviewHistoryPage, {
    global: { plugins: [pinia, router] },
  });
  mounted.push(wrapper);
  await flushPromises();
  return { wrapper, router };
}
describe('история оценивания', () => {
  it('показывает карточки, нулевой балл и открывает выбранную попытку', async () => {
    const { wrapper, router } = await mountPage();
    expect(wrapper.findAll('.history-item')).toHaveLength(2);
    expect(wrapper.text()).toContain('P0000 · Курс А');
    expect(wrapper.text()).toContain('0,00 / 10');
    await wrapper.find('.history-item').trigger('click', { button: 0 });
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe(
      '/grading/501?from=history',
    );
  });
  it('отличает отсутствие истории от отсутствия результатов поиска', async () => {
    const { wrapper } = await mountPage();
    await wrapper.find('input').setValue('Нет такого студента');
    expect(wrapper.text()).toContain('По вашему запросу ничего не найдено');
    vi.mocked(getReviewHistoryStub).mockResolvedValue([]);
    await wrapper.find('[aria-label="Обновить историю"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Проверенных работ пока нет');
  });
  it('показывает загрузку и ошибку с успешным повтором', async () => {
    vi.mocked(getReviewHistoryStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Сервис недоступен'),
    );
    const { wrapper } = await mountPage();
    expect(wrapper.text()).toContain('Сервис недоступен');
    const retry = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Повторить загрузку');
    await retry?.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.history-item')).toHaveLength(2);
    vi.mocked(getReviewHistoryStub).mockReturnValue(
      new Promise(() => undefined),
    );
    await wrapper.find('[aria-label="Обновить историю"]').trigger('click');
    expect(wrapper.text()).toContain('Загрузка истории…');
    expect(wrapper.findAll('.history-item')).toHaveLength(0);
  });
  it('не загружает историю для студента', async () => {
    await mountPage(true);
    expect(getReviewHistoryStub).not.toHaveBeenCalled();
  });
});
