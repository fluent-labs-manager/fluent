import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TeacherGradingPage from '@/views/TeacherGradingPage.vue';
import { createLabFilePreview, downloadLabFile } from '@/utils/LabFile.ts';
import {
  getLabReviewStub,
  getLabAttemptFileStub,
  saveLabReviewStub,
} from '@/api/labs/LabsApi.ts';
import { useUserStore } from '@/stores/user.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import {
  labReviewFixture,
  studentFixture,
  teacherFixture,
} from '../fixtures.ts';
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('@/api/labs/LabsApi.ts', () => ({
  getLabReviewStub: vi.fn(),
  getLabAttemptFileStub: vi.fn(),
  saveLabReviewStub: vi.fn(),
}));
vi.mock('@/utils/LabFile.ts', () => ({
  createLabFilePreview: vi.fn(),
  downloadLabFile: vi.fn(),
}));
vi.mock('vue-router', () => ({
  useRouter: (): { push: ReturnType<typeof vi.fn> } => ({ push }),
}));
const mounted: ReturnType<typeof mount>[] = [];
beforeEach(() => {
  push.mockReset();
  const accepted = structuredClone(labReviewFixture);
  accepted.attempt.result = 'accepted';
  vi.mocked(saveLabReviewStub).mockReset().mockResolvedValue(accepted);
  vi.mocked(getLabAttemptFileStub)
    .mockReset()
    .mockResolvedValue(new Blob(['code']));
  vi.mocked(createLabFilePreview).mockReset().mockResolvedValue({
    kind: 'text',
    text: '<script>not executed</script>',
    dispose: vi.fn(),
  });
  vi.mocked(downloadLabFile).mockReset();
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
  fromHistory = false,
): Promise<ReturnType<typeof mount>> {
  const pinia = createPinia();
  setActivePinia(pinia);
  useUserStore().user = structuredClone(
    student ? studentFixture : teacherFixture,
  );
  const wrapper = mount(TeacherGradingPage, {
    props: { attemptId, fromHistory },
    global: { plugins: [pinia] },
  });
  mounted.push(wrapper);
  await flushPromises();
  return wrapper;
}

describe('выбранная попытка', () => {
  it('возвращает в историю ещё до загрузки попытки', async () => {
    vi.mocked(getLabReviewStub).mockReturnValueOnce(
      new Promise(() => undefined),
    );
    const wrapper = await mountPage(501, false, true);
    expect(wrapper.find('.grading-spinner').exists()).toBe(true);
    const back = wrapper.get('.back-btn');
    expect(back.text()).toBe('Назад в историю');
    await back.trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'grading-history' });
  });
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
    expect(wrapper.text()).toContain('Сохранённая проверка');
    expect(wrapper.find('.grading-workspace').exists()).toBe(true);
    expect(wrapper.find('.grade-input').exists()).toBe(false);
    expect(wrapper.find('.save-grade-btn').exists()).toBe(false);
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

describe('действия преподавателя', () => {
  it('принимает с оценкой и комментарием и возвращает в очередь', async () => {
    const wrapper = await mountPage();
    await wrapper.get('#review-grade').setValue('8.5');
    await wrapper.get('#review-feedback').setValue('Хорошо');
    await wrapper.get('.save-grade-btn').trigger('click');
    await flushPromises();
    expect(saveLabReviewStub).toHaveBeenCalledWith(501, {
      result: 'accepted',
      grade: 8.5,
      comment: 'Хорошо',
    });
    expect(push).toHaveBeenCalledWith({ name: 'review-queue' });
  });
  it('возврат требует комментария и не требует оценки', async () => {
    const wrapper = await mountPage();
    await wrapper.get('.return-btn').trigger('click');
    expect(wrapper.text()).toContain('Укажите причину возврата');
    expect(saveLabReviewStub).not.toHaveBeenCalled();
    await wrapper.get('#review-feedback').setValue('Исправьте тесты');
    await wrapper.get('.return-btn').trigger('click');
    await flushPromises();
    expect(saveLabReviewStub).toHaveBeenCalledWith(501, {
      result: 'rejected',
      comment: 'Исправьте тесты',
    });
  });
  it('ошибка оставляет поля на месте и повтор сохраняет решение', async () => {
    vi.mocked(saveLabReviewStub).mockRejectedValueOnce(
      new ApiRequestError(500, 'Ошибка сохранения'),
    );
    const wrapper = await mountPage();
    await wrapper.get('#review-grade').setValue('7');
    await wrapper.get('#review-feedback').setValue('Комментарий');
    await wrapper.get('.save-grade-btn').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Ошибка сохранения');
    expect(
      (wrapper.get('#review-grade').element as HTMLInputElement).value,
    ).toBe('7');
    expect(
      (wrapper.get('#review-feedback').element as HTMLTextAreaElement).value,
    ).toBe('Комментарий');
    expect(push).not.toHaveBeenCalled();
    const retry = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Повторить сохранение');
    expect(retry).toBeDefined();
    await retry?.trigger('click');
    await flushPromises();
    expect(saveLabReviewStub).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenCalledOnce();
  });
  it('конфликт запрещает повтор и предлагает обновить работу', async () => {
    vi.mocked(saveLabReviewStub).mockRejectedValue(
      new ApiRequestError(409, 'Попытка уже проверена'),
    );
    const wrapper = await mountPage();
    await wrapper.get('#review-grade').setValue('7');
    await wrapper.get('.save-grade-btn').trigger('click');
    await flushPromises();
    expect(wrapper.get('.save-grade-btn').attributes('disabled')).toBeDefined();
    expect(wrapper.get('.return-btn').attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Обновить работу');
    expect(push).not.toHaveBeenCalled();
  });
  it('предпросмотра нет, скачивание использует исходный файл', async () => {
    const wrapper = await mountPage();
    expect(wrapper.text()).not.toContain('Просмотреть файл');
    const download = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Скачать файл');
    expect(download).toBeDefined();
    await download?.trigger('click');
    await flushPromises();
    expect(downloadLabFile).toHaveBeenCalledWith(
      expect.any(Blob),
      'otchet.pdf',
    );
  });
});

describe('сохранённая проверка', () => {
  it('показывает оценку и комментарий выбранной попытки и не показывает более новые сдачи', async () => {
    const data = structuredClone(labReviewFixture);
    data.attempt.result = 'accepted';
    data.attempt.grade = 0;
    data.attempt.teacherComment = 'Комментарий этой проверки';
    data.attempts = [
      {
        ...data.attempt,
        id: 502,
        number: 4,
        teacherComment: 'Более поздняя проверка',
      },
    ];
    vi.mocked(getLabReviewStub).mockResolvedValue(data);
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('Итоговый балл: 0,00 / 10');
    expect(wrapper.text()).toContain('Комментарий этой проверки');
    expect(wrapper.text()).not.toContain('Более поздняя проверка');
    expect(wrapper.findAll('textarea,input')).toHaveLength(0);
    expect(saveLabReviewStub).not.toHaveBeenCalled();
    await wrapper.find('.back-btn').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'grading-history' });
  });
  it('показывает причину возврата без оценки и действий проверки', async () => {
    const data = structuredClone(labReviewFixture);
    data.attempt.result = 'rejected';
    data.attempt.teacherComment = 'Исправить вычисления';
    vi.mocked(getLabReviewStub).mockResolvedValue(data);
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('Возвращено на доработку');
    expect(wrapper.text()).toContain('Исправить вычисления');
    expect(wrapper.find('.saved-grade').exists()).toBe(false);
    expect(wrapper.find('.return-btn').exists()).toBe(false);
  });
});

describe('отображение сохранённой защиты', () => {
  it('показывает сохранённые вопросы и общий компонент результата', async () => {
    const data = structuredClone(labReviewFixture);
    data.attempt.result = 'accepted';
    data.attempt.questions = ['Объясните код', 'Почему такая сложность?'];
    vi.mocked(getLabReviewStub).mockResolvedValue(data);
    const wrapper = await mountPage();
    expect(wrapper.find('.saved-questions').text()).toContain('Объясните код');
    expect(wrapper.findAll('.saved-questions li')).toHaveLength(2);
    expect(wrapper.find('.saved-result.attempt-result--accepted').text()).toBe(
      'Принято',
    );
  });
  it('не показывает отозванные попытки в истории преподавателя', async () => {
    const data = structuredClone(labReviewFixture);
    data.attempts = [
      {
        ...data.attempt,
        id: 1,
        number: 1,
        result: 'withdrawn',
        teacherComment: 'Отзыв',
      },
      {
        ...data.attempt,
        id: 2,
        number: 2,
        result: 'rejected',
        teacherComment: 'Исправить код',
      },
    ];
    vi.mocked(getLabReviewStub).mockResolvedValue(data);
    const wrapper = await mountPage();
    expect(wrapper.text()).not.toContain('Отозвано');
    expect(wrapper.findAll('.lab-attempt-card')).toHaveLength(1);
    expect(wrapper.find('.lab-attempt-card').text()).toContain('Исправить код');
  });
});
