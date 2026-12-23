import { describe, it, expect, vi, afterEach } from 'vitest';
import { createLabReviewStore } from '@/mocks/labReviewStore.ts';
import { toIsoDateTime } from '@/utils/IsoDateTime.ts';
afterEach(() => {
  vi.useRealTimers();
});
describe('история проверок', () => {
  it('содержит каждую принятую и отклонённую попытку, исключая ожидания и отзыв', () => {
    const store = createLabReviewStore();
    const initial = store.getHistory();
    expect(
      initial
        .filter((item) => item.labId === 102)
        .map((item) => item.attemptNumber),
    ).toEqual([2, 1]);
    expect(initial.some((item) => item.id === 2021)).toBe(false);
    const sent = store.submit(
      1,
      102,
      null,
      null,
      toIsoDateTime('2026-12-18T10:00:00Z'),
      undefined,
      ['https://github.com/user/repo'],
    );
    store.withdraw(1, 102, sent.attempts.at(-1)?.id ?? -1);
    expect(store.getHistory()).toEqual(initial);
  });
  it('сортирует новое решение первым и сохраняет нулевую оценку и время проверки', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
    const store = createLabReviewStore();
    store.review(2021, { result: 'accepted', grade: 0, comment: 'Принято' });
    expect(store.getHistory()[0]).toMatchObject({
      id: 2021,
      result: 'accepted',
      grade: 0,
      maxGrade: 10,
      reviewedAt: '2026-12-18T12:00:00.000Z',
    });
    const snapshot = store.getHistory();
    if (snapshot[0]) {
      snapshot[0].grade = 100;
    }
    expect(store.getHistory()[0]?.grade).toBe(0);
  });
});

describe('сохранённые вопросы', () => {
  it.each(['accepted', 'rejected'] as const)(
    'сохраняет вопросы выбранной попытки при решении %s',
    (result) => {
      const store = createLabReviewStore();
      const questions = ['  Вопрос 1  ', '', 'Вопрос 2'];
      store.review(
        2021,
        result === 'accepted'
          ? { result, grade: 8, comment: null, questions }
          : { result, comment: 'Исправить', questions },
      );
      questions.push('Чужая правка');
      expect(store.getReview(2021).attempt.questions).toEqual([
        'Вопрос 1',
        'Вопрос 2',
      ]);
      const restored = createLabReviewStore(store.snapshot());
      expect(restored.getReview(2021).attempt.questions).toEqual([
        'Вопрос 1',
        'Вопрос 2',
      ]);
    },
  );
});
