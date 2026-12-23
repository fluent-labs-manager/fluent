import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import Select from 'primevue/select';
import type { Router } from 'vue-router';
import TeacherReviewQueuePage from '@/views/TeacherReviewQueuePage.vue';
import { getReviewQueueStub } from '@/api/labs/LabsApi.ts';
import { useUserStore } from '@/stores/user.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import {
  reviewQueueFixture,
  studentFixture,
  teacherFixture,
} from '../fixtures.ts';

vi.mock('@/api/labs/LabsApi.ts', () => ({ getReviewQueueStub: vi.fn() }));
const mounted: ReturnType<typeof mount>[] = [];
beforeEach(() => {
  vi.mocked(getReviewQueueStub)
    .mockReset()
    .mockResolvedValue(structuredClone(reviewQueueFixture));
});
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => {
    wrapper.unmount();
  });
});
async function mountPage(
  student = false,
): Promise<{ wrapper: ReturnType<typeof mount>; router: Router }> {
  const pinia = createPinia();
  setActivePinia(pinia);
  useUserStore().user = structuredClone(
    student ? studentFixture : teacherFixture,
  );
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/review-queue', component: TeacherReviewQueuePage },
      {
        path: '/grading/:attemptId?',
        name: 'grading',
        component: { template: '<div />' },
      },
    ],
  });
  await router.push('/review-queue');
  const wrapper = mount(TeacherReviewQueuePage, {
    global: { plugins: [pinia, router] },
  });
  mounted.push(wrapper);
  await flushPromises();
  return { wrapper, router };
}

describe('очередь преподавателя', () => {
  it('показывает данные API: студент, группа, дисциплина, работа и дата', async () => {
    const { wrapper } = await mountPage();
    expect(wrapper.find('h1').text()).toBe('Очередь проверок');
    expect(wrapper.findAll('.student-item')).toHaveLength(2);
    expect(wrapper.text()).toContain('Тестовый Студент');
    expect(wrapper.text()).toContain('P0000 · Курс А');
    expect(wrapper.text()).toContain('ЛР 2 · Работа Б');
    expect(wrapper.find('time').attributes('datetime')).toBe(
      reviewQueueFixture[0]?.submittedAt,
    );
  });
  it('фильтрует очередь по дисциплине', async () => {
    const { wrapper } = await mountPage();
    wrapper.findComponent(Select).vm.$emit('update:modelValue', 12);
    await flushPromises();
    expect(wrapper.findAll('.student-item')).toHaveLength(1);
    expect(wrapper.find('.student-item').text()).toContain('Другой Студент');
  });
  it('ведёт к конкретной попытке без данных студента в query', async () => {
    const { wrapper, router } = await mountPage();
    await wrapper.find('.student-item').trigger('click', { button: 0 });
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/grading/501');
    expect(router.currentRoute.value.query).toEqual({});
  });
  it('показывает загрузку без старых строк', async () => {
    vi.mocked(getReviewQueueStub).mockReturnValue(new Promise(() => undefined));
    const { wrapper } = await mountPage();
    expect(wrapper.text()).toContain('Загрузка очереди…');
    expect(wrapper.find('.student-item').exists()).toBe(false);
  });
  it('показывает пустую очередь', async () => {
    vi.mocked(getReviewQueueStub).mockResolvedValue([]);
    const { wrapper } = await mountPage();
    expect(wrapper.text()).toContain('Нет работ на проверке');
  });
  it('после ошибки даёт повторить запрос', async () => {
    vi.mocked(getReviewQueueStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Сервис недоступен'),
    );
    const { wrapper } = await mountPage();
    expect(wrapper.text()).toContain(
      'Не удалось загрузить очередь: Сервис недоступен',
    );
    const retry = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Повторить загрузку');
    await retry?.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.student-item')).toHaveLength(2);
    expect(wrapper.text()).not.toContain('Сервис недоступен');
  });
  it('не запрашивает данные очереди для студента', async () => {
    await mountPage(true);
    expect(getReviewQueueStub).not.toHaveBeenCalled();
  });
});
