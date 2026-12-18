import { mount, flushPromises } from '@vue/test-utils';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import TeacherGradingPage from '@/views/TeacherGradingPage.vue';
import { getReviewQueueStub } from '@/api/labs/LabsApi.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';

vi.mock('@/api/labs/LabsApi.ts', () => ({ getReviewQueueStub: vi.fn() }));

interface MockRouter {
  push: (to: Record<string, unknown>) => void;
}

vi.mock('vue-router', () => ({
  useRouter: (): MockRouter => ({
    push: vi.fn(),
  }),
}));

describe('TeacherGradingPage.vue', (): void => {
  beforeEach(() => {
    vi.mocked(getReviewQueueStub).mockReset();
    vi.mocked(getReviewQueueStub).mockResolvedValue([
      {
        id: 2,
        studentName: 'Иван Иванов',
        studentGroup: 'P1111',
        courseId: 31,
        courseTitle: 'Дисциплина Г',
        labNumber: 2,
        labTitle: 'Работа Б',
        submittedAt: '20 октября, 10:00',
      },
    ]);
  });

  it('загружает выбранную работу без файлов и варианта демонстрационного студента', async () => {
    const wrapper = mount(TeacherGradingPage, { props: { reviewId: 2 } });
    expect(wrapper.get('[role="status"]').text()).toBe('Загрузка работы…');
    expect(wrapper.find('.student-name').exists()).toBe(false);
    await flushPromises();
    expect(wrapper.get('.student-name').text()).toBe('Иван Иванов');
    expect(wrapper.get('.lab-number').text()).toBe('Лабораторная №2');
    expect(wrapper.text()).toContain('Дисциплина Г');
    expect(wrapper.text()).toContain('Работа Б');
    expect(wrapper.get('.badge').text()).toBe('P1111');
    expect(wrapper.find('.file-chip').exists()).toBe(false);
    expect(wrapper.find('.review-actions').exists()).toBe(false);
    expect(
      wrapper.get<HTMLTextAreaElement>('.question-input').element.value,
    ).toBe('');
  });

  it('запоздавший ответ предыдущей работы не заменяет выбранную', async () => {
    let resolveFirst: (items: ReviewQueueItem[]) => void = () => undefined;
    const firstRequest = new Promise<ReviewQueueItem[]>((resolve) => {
      resolveFirst = resolve;
    });
    vi.mocked(getReviewQueueStub).mockReturnValueOnce(firstRequest);
    const wrapper = mount(TeacherGradingPage, { props: { reviewId: 999 } });
    await wrapper.setProps({ reviewId: 2 });
    await flushPromises();
    expect(wrapper.get('.student-name').text()).toBe('Иван Иванов');
    resolveFirst([]);
    await flushPromises();
    expect(wrapper.get('.student-name').text()).toBe('Иван Иванов');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('при неизвестном идентификаторе не показывает форму другого студента', async () => {
    const wrapper = mount(TeacherGradingPage, { props: { reviewId: 999 } });
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Работа не найдена в очереди.',
    );
    expect(wrapper.find('.grading-workspace').exists()).toBe(false);
  });

  it('при ошибке запроса не показывает демонстрационную работу', async () => {
    vi.mocked(getReviewQueueStub).mockRejectedValue(new Error('offline'));
    const wrapper = mount(TeacherGradingPage, { props: { reviewId: 2 } });
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Не удалось загрузить работу',
    );
    expect(wrapper.find('.grading-workspace').exists()).toBe(false);
  });

  it('рендерит заголовок оценивания и имя студента', (): void => {
    const wrapper = mount(TeacherGradingPage);
    expect(wrapper.find('.page-title').text()).toBe('Оценивание');
    expect(wrapper.find('.student-name').text()).toBe('Горелова Ульяна');
  });

  it('добавляет новый вопрос по клику на кнопку', async (): Promise<void> => {
    const wrapper = mount(TeacherGradingPage);
    const initialCount = wrapper.findAll('.question-block').length;

    await wrapper.find('.add-question-btn').trigger('click');
    expect(wrapper.findAll('.question-block').length).toBe(initialCount + 1);
  });

  it('показывает ошибку при некорректном балле', async (): Promise<void> => {
    const wrapper = mount(TeacherGradingPage);
    await wrapper.find('.grade-input').setValue(15);
    await wrapper.find('.save-grade-btn').trigger('click');

    expect(wrapper.find('.field-error').text()).toBe(
      'Балл должен быть от 0 до 10',
    );
  });
});
