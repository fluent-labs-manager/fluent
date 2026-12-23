import { describe, expect, it } from 'vitest';
import { createLabReviewStore } from '@/mocks/labReviewStore.ts';
import { toIsoDateTime } from '@/utils/IsoDateTime.ts';

const date = toIsoDateTime('2026-11-19T12:00:00+03:00');
const file = { name: 'new.py', size: 5 };

describe('актуальный прогресс и очередь', () => {
  it('ожидающая попытка не увеличивает прогресс, принятие обновляет все представления', () => {
    const store = createLabReviewStore();
    expect(store.getCourse(1)).toMatchObject({
      completedLabs: 1,
      totalLabs: 3,
    });
    const sent = store.submit(1, 102, file, null, date);
    expect(store.getCourse(1).completedLabs).toBe(1);
    const id = sent.attempts.at(-1)?.id ?? -1;
    store.review(id, { result: 'accepted', grade: 10, comment: null });
    const course = store
      .getSemesters()[0]
      ?.courses.find((item) => item.id === 1);
    expect(course).toMatchObject({ completedLabs: 2, totalLabs: 3 });
    expect(store.getCourseLabs(1).course).toEqual(course);
    expect(store.getSubmission(1, 102).course).toEqual(course);
    expect(store.getSubmission(1, 102).lab).toMatchObject({
      status: 'submitted',
      grade: 10,
    });
  });

  it('возврат и пересдача не считаются выполненной работой', () => {
    const store = createLabReviewStore();
    const before = store.getSemesters()[0]?.averageGrade;
    store.review(2021, { result: 'rejected', comment: 'Исправить' });
    expect(store.getCourse(2).completedLabs).toBe(1);
    store.submit(2, 202, file, null, date);
    expect(store.getCourse(2).completedLabs).toBe(1);
    expect(store.getSemesters()[0]?.averageGrade).toBe(before);
  });

  it('нулевая оценка входит в число выполненных и в среднее', () => {
    const store = createLabReviewStore();
    expect(store.getSemesters()[0]?.averageGrade).toBeCloseTo(33.1 / 7);
    store.review(2021, { result: 'accepted', grade: 0, comment: null });
    expect(store.getCourse(2).completedLabs).toBe(2);
    expect(store.getSemesters()[0]?.averageGrade).toBeCloseTo(33.1 / 8);
  });

  it('без оценок среднее null, после первой нулевой оценки — 0', () => {
    const original = createLabReviewStore();
    const store = createLabReviewStore([original.getLab(1, 102)]);
    expect(store.getSemesters()[0]?.averageGrade).toBeNull();
    const sent = store.submit(1, 102, file, null, date);
    store.review(sent.attempts.at(-1)?.id ?? -1, {
      result: 'accepted',
      grade: 0,
      comment: null,
    });
    expect(store.getSemesters()[0]?.averageGrade).toBe(0);
    expect(store.getCourse(5)).toMatchObject({
      completedLabs: 0,
      totalLabs: 0,
    });
  });

  it('сумма ожиданий кабинета равна очереди, каталог не исчезает после проверки', () => {
    const store = createLabReviewStore();
    const initial = store.getTaughtCourses('review');
    expect(
      initial.reduce((sum, course) => sum + course.pendingReviews, 0),
    ).toBe(store.getQueue().length);
    expect(initial.find((course) => course.id === 2)?.pendingReviews).toBe(1);
    store.review(2021, { result: 'accepted', grade: 8, comment: null });
    const after = store.getTaughtCourses('review');
    expect(after.map((course) => course.id)).toEqual(
      initial.map((course) => course.id),
    );
    expect(after.reduce((sum, course) => sum + course.pendingReviews, 0)).toBe(
      0,
    );
    store.submit(1, 102, file, null, date);
    expect(
      store.getTaughtCourses('review').find((course) => course.id === 1)
        ?.pendingReviews,
    ).toBe(1);
  });

  it('каталог конструктора ведомостей сохраняет только подготовленные дисциплины', () => {
    const store = createLabReviewStore();
    expect(store.getTaughtCourses().map((course) => course.id)).toEqual([
      1, 6, 7,
    ]);
    const result = store.getTaughtCourses();
    result[0]?.groups.push('changed');
    expect(store.getTaughtCourses()[0]?.groups).not.toContain('changed');
  });
});
