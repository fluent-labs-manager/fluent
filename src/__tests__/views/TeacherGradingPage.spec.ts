import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TeacherGradingPage from '@/views/TeacherGradingPage.vue';
import { getLabReviewStub } from '@/api/labs/LabsApi.ts';
import { useUserStore } from '@/stores/user.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import {
  labReviewFixture,
  studentFixture,
  teacherFixture,
} from '../fixtures.ts';
vi.mock('@/api/labs/LabsApi.ts', () => ({ getLabReviewStub: vi.fn() }));
vi.mock('vue-router', () => ({
  useRouter: (): { push: ReturnType<typeof vi.fn> } => ({ push: vi.fn() }),
}));
const mounted: ReturnType<typeof mount>[] = [];
beforeEach(() => {
  vi.mocked(getLabReviewStub)
    .mockReset()
    .mockResolvedValue(structuredClone(labReviewFixture));
});
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => {
    wrapper.unmount();
  });
});
async function mountPage(
  attemptId: number | null = 501,
  student = false,
): Promise<ReturnType<typeof mount>> {
  const pinia = createPinia();
  setActivePinia(pinia);
  useUserStore().user = structuredClone(
    student ? studentFixture : teacherFixture,
  );
  const wrapper = mount(TeacherGradingPage, {
    props: { attemptId },
    global: { plugins: [pinia] },
  });
  mounted.push(wrapper);
  await flushPromises();
  return wrapper;
}

describe('выбранная попытка', () => {
  it('загружает именно выбранную попытку и её студента и максимум', async () => {
    const wrapper = await mountPage();
    expect(getLabReviewStub).toHaveBeenCalledWith(501);
    expect(wrapper.find('.student-name').text()).toBe('Тестовый Студент');
    expect(wrapper.text()).toContain('Курс А · Работа Б');
    expect(wrapper.text()).toContain('otchet.pdf');
    expect(wrapper.find('.grade-input').attributes('max')).toBe('10');
  });
  it('без ID предлагает выбрать работу и не запрашивает данные', async () => {
    const wrapper = await mountPage(null);
    expect(wrapper.text()).toContain('Выберите работу из очереди');
    expect(getLabReviewStub).not.toHaveBeenCalled();
    expect(wrapper.find('.grading-workspace').exists()).toBe(false);
  });
  it('неверный ID не отправляет в API', async () => {
    const wrapper = await mountPage(Number.NaN);
    expect(wrapper.text()).toContain('Попытка не найдена');
    expect(getLabReviewStub).not.toHaveBeenCalled();
  });
  it('несуществующая попытка показывает 404 без чужих данных', async () => {
    vi.mocked(getLabReviewStub).mockRejectedValue(
      new ApiRequestError(404, 'Попытка не найдена'),
    );
    const wrapper = await mountPage(999);
    expect(wrapper.text()).toContain('Попытка не найдена');
    expect(wrapper.find('.student-name').exists()).toBe(false);
  });
  it('у проверенной попытки нет формы оценивания', async () => {
    const data = structuredClone(labReviewFixture);
    data.attempt.result = 'accepted';
    vi.mocked(getLabReviewStub).mockResolvedValue(data);
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('Эта попытка уже проверена');
    expect(wrapper.find('.grading-workspace').exists()).toBe(false);
  });
  it('ошибка загрузки позволяет повторить запрос', async () => {
    vi.mocked(getLabReviewStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Сервис недоступен'),
    );
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('Сервис недоступен');
    await wrapper.find('.p-button').trigger('click');
    await flushPromises();
    expect(wrapper.find('.student-name').text()).toBe('Тестовый Студент');
  });
  it('для студента не загружает детали', async () => {
    await mountPage(501, true);
    expect(getLabReviewStub).not.toHaveBeenCalled();
  });
});
