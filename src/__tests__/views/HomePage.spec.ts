import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  RouterLinkStub,
} from '@vue/test-utils';
import { createPinia } from 'pinia';
import HomePage from '@/views/HomePage.vue';
import { getCurrentUserStub } from '@/api/users/UsersApi.ts';
import { getSemestersStub } from '@/api/semesters/SemestersApi.ts';
import { getTaughtCoursesStub } from '@/api/teaching/TeachingApi.ts';
import {
  getCourseLabsStub,
  getLabSubmissionStub,
  getReviewQueueStub,
} from '@/api/labs/LabsApi.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import {
  courseLabsFixture,
  labSubmissionFixture,
  semestersFixture,
  studentFixture,
  taughtCoursesFixture,
  teacherFixture,
} from '../fixtures.ts';

vi.mock('@/api/users/UsersApi.ts', () => ({ getCurrentUserStub: vi.fn() }));
vi.mock('@/api/semesters/SemestersApi.ts', () => ({
  getSemestersStub: vi.fn(),
}));
vi.mock('@/api/teaching/TeachingApi.ts', () => ({
  getTaughtCoursesStub: vi.fn(),
}));
vi.mock('@/api/labs/LabsApi.ts', () => ({
  getCourseLabsStub: vi.fn(),
  getLabSubmissionStub: vi.fn(),
  getReviewQueueStub: vi.fn(),
}));

enableAutoUnmount(afterEach);

async function mountPage(): Promise<ReturnType<typeof mount>> {
  const wrapper = mount(HomePage, {
    global: { plugins: [createPinia()], stubs: { RouterLink: RouterLinkStub } },
  });
  await flushPromises();
  return wrapper;
}

describe('HomePage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-10T12:00:00+03:00'));
    vi.mocked(getCurrentUserStub).mockResolvedValue(
      structuredClone(studentFixture),
    );
    vi.mocked(getSemestersStub).mockResolvedValue(
      structuredClone(semestersFixture)
        .slice(0, 1)
        .map((semester) => ({
          ...semester,
          courses: [structuredClone(courseLabsFixture.course)],
        })),
    );
    vi.mocked(getCourseLabsStub).mockResolvedValue(
      structuredClone(courseLabsFixture),
    );
    vi.mocked(getLabSubmissionStub).mockResolvedValue(
      structuredClone(labSubmissionFixture),
    );
    vi.mocked(getTaughtCoursesStub).mockResolvedValue(
      structuredClone(taughtCoursesFixture),
    );
    vi.mocked(getReviewQueueStub).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('пока пользователь загружается, не показывает временный заголовок и статистику', async () => {
    vi.mocked(getCurrentUserStub).mockReturnValue(new Promise(() => undefined));
    const wrapper = await mountPage();
    expect(wrapper.get('h1').text()).toBe('');
    expect(wrapper.get('[role="status"]').text()).toContain(
      'Загрузка главной страницы',
    );
    expect(wrapper.find('.home-stat-card').exists()).toBe(false);
    expect(wrapper.find('.home-schedule-item').exists()).toBe(false);
  });

  it('показывает статистику студента и демонстрационное расписание', async () => {
    const wrapper = await mountPage();
    expect(wrapper.get('h1').text()).toBe('Панель учебы');
    expect(
      wrapper.findAll('.home-stat-card__value').map((item) => item.text()),
    ).toEqual(['4,50 / 5,0', '1', '1 из 3', '0']);
    expect(wrapper.text()).toContain('На доработке: 1');
    expect(wrapper.get('#schedule-title').text()).toBe('Сегодня, 20 октября');
    expect(
      wrapper.findAll('.home-schedule-item__title').map((item) => item.text()),
    ).toEqual(['Веб программирование', 'Нейроинформатика']);
    expect(wrapper.text()).toContain('Прогресс семестра');
    expect(wrapper.text()).not.toContain('Раздел в разработке');
  });

  it('при пустом ответе показывает нулевые показатели без ложного сообщения о сданных работах', async () => {
    vi.mocked(getSemestersStub).mockResolvedValue([]);
    const wrapper = await mountPage();
    expect(
      wrapper.findAll('.home-stat-card__value').map((item) => item.text()),
    ).toEqual(['—', '0', '0 из 0', '0']);
    expect(wrapper.text()).not.toContain('Прогресс семестра');
    expect(wrapper.text()).not.toContain('все работы сданы');
    expect(wrapper.findAll('.home-schedule-item')).toHaveLength(2);
  });

  it('преподавателю показывает группы, очередь и ссылки на дисциплину', async () => {
    vi.mocked(getCurrentUserStub).mockResolvedValue(
      structuredClone(teacherFixture),
    );
    vi.mocked(getReviewQueueStub).mockResolvedValue([
      {
        id: 1,
        studentName: 'Студент Первый',
        studentGroup: 'P1111',
        courseId: 31,
        courseTitle: 'Дисциплина Г',
        labNumber: 2,
        labTitle: 'Работа Б',
        submittedAt: '20 октября, 10:00',
      },
    ]);
    const wrapper = await mountPage();
    expect(wrapper.get('h1').text()).toBe('Текущий семестр');
    expect(
      wrapper.findAll('.home-page__counts strong').map((item) => item.text()),
    ).toEqual(['2', '2']);
    expect(wrapper.text()).toContain('Студент Первый · ЛР №2');
    expect(wrapper.text()).toContain('Работ на проверку: 1');
    const courseLink = wrapper
      .findAllComponents(RouterLinkStub)
      .find((link) => link.text().includes('Дисциплина Г'));
    expect(courseLink?.props('to')).toEqual({
      name: 'score-builder',
      query: { course: 31 },
    });
    const reviewLink = wrapper
      .findAllComponents(RouterLinkStub)
      .find((link) => link.text().includes('Студент Первый'));
    expect(reviewLink?.props('to')).toEqual({
      name: 'grading',
      query: { review: 1 },
    });
    expect(wrapper.find('.home-schedule-item').exists()).toBe(false);
    expect(getSemestersStub).not.toHaveBeenCalled();
  });

  it('при пустой очереди преподавателя показывает сообщение об отсутствии работ', async () => {
    vi.mocked(getCurrentUserStub).mockResolvedValue(
      structuredClone(teacherFixture),
    );
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('Ничего не ждёт — работ на проверке нет.');
  });

  it('повторно загружает сводку после ошибки', async () => {
    vi.mocked(getSemestersStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Сервис временно недоступен'),
    );
    const wrapper = await mountPage();
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Сервис временно недоступен',
    );
    expect(wrapper.find('.home-stat-card').exists()).toBe(false);
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.findAll('.home-stat-card')).toHaveLength(4);
    expect(getSemestersStub).toHaveBeenCalledTimes(2);
  });

  it('повторно загружает пользователя, если ошибка возникла до получения роли', async () => {
    vi.mocked(getCurrentUserStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Нет связи'),
    );
    const wrapper = await mountPage();
    expect(wrapper.get('[role="alert"]').text()).toContain('Нет связи');
    expect(getSemestersStub).not.toHaveBeenCalled();
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.get('h1').text()).toBe('Панель учебы');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(getCurrentUserStub).toHaveBeenCalledTimes(2);
  });
});
