import { describe, expect, it } from 'vitest';
import { createLabReviewStore } from '@/mocks/labReviewStore.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import { toIsoDateTime } from '@/utils/IsoDateTime.ts';

const date = toIsoDateTime('2026-11-19T12:00:00+03:00');
const file = { name: 'solution.pdf', size: 42 };

describe('единое состояние сдачи и проверки', () => {
  it.each([
    [1, 102, 10],
    [2, 203, 15],
  ])(
    'максимум работы %s/%s равен %s и сохраняется при возврате и пересдаче',
    (courseId, labId, maxGrade) => {
      const store = createLabReviewStore();
      const sent = store.submit(courseId, labId, file, null, date);
      const attemptId = sent.attempts.at(-1)?.id ?? -1;
      expect(store.getReview(attemptId)).toMatchObject({
        maxGrade,
        lab: { maxGrade },
      });
      const before = store.getReview(attemptId);
      expect(() =>
        store.review(attemptId, {
          result: 'accepted',
          grade: maxGrade + 0.1,
          comment: null,
        }),
      ).toThrow(ApiRequestError);
      expect(store.getReview(attemptId)).toEqual(before);
      store.review(attemptId, { result: 'rejected', comment: 'Доработать' });
      expect(store.getLab(courseId, labId).lab.maxGrade).toBe(maxGrade);
      const resubmitted = store.submit(courseId, labId, file, null, date);
      const accepted = store.review(resubmitted.attempts.at(-1)?.id ?? -1, {
        result: 'accepted',
        grade: maxGrade,
        comment: null,
      });
      expect(accepted.lab).toMatchObject({
        status: 'submitted',
        grade: maxGrade,
        maxGrade,
      });
      expect(accepted.attempt.grade).toBe(maxGrade);
    },
  );

  it('сдача появляется в очереди с идентификаторами и деталями той же попытки', () => {
    const store = createLabReviewStore();
    const sent = store.submit(1, 102, file, 'Исправлено', date);
    const attempt = sent.attempts.at(-1);
    expect(store.getQueue()).toContainEqual(
      expect.objectContaining({
        id: attempt?.id,
        studentId: 1,
        labId: 102,
        courseId: 1,
        submittedAt: date,
      }),
    );
    expect(store.getReview(attempt?.id ?? -1)).toMatchObject({
      student: { id: 1 },
      lab: { status: 'pending-review' },
      attempt: { file, comment: 'Исправлено', number: 3 },
    });
  });

  it('принятие сохраняет нулевую оценку в работе и истории и убирает попытку из очереди', () => {
    const store = createLabReviewStore();
    const result = store.review(2021, {
      result: 'accepted',
      grade: 0,
      comment: ' Проверено ',
    });
    expect(result.lab).toMatchObject({ status: 'submitted', grade: 0 });
    expect(result.attempt).toMatchObject({
      result: 'accepted',
      grade: 0,
      teacherComment: 'Проверено',
    });
    expect(store.getQueue().some((item) => item.id === 2021)).toBe(false);
    expect(store.getLab(2, 202).lab).toEqual(result.lab);
  });

  it('возврат разрешает новую сдачу и сохраняет историю; старую попытку проверить нельзя', () => {
    const store = createLabReviewStore();
    store.review(2021, { result: 'rejected', comment: ' Исправить график ' });
    expect(store.getLab(2, 202).lab).toMatchObject({ status: 'not-submitted' });
    const sent = store.submit(2, 202, file, null, date);
    expect(sent.attempts).toHaveLength(2);
    expect(sent.attempts[0]).toMatchObject({
      result: 'rejected',
      teacherComment: 'Исправить график',
    });
    expect(sent.attempts[1]).toMatchObject({ number: 2, result: 'pending' });
    const before = store.getLab(2, 202);
    expect(() =>
      store.review(2021, { result: 'accepted', grade: 5, comment: null }),
    ).toThrow(ApiRequestError);
    expect(store.getLab(2, 202)).toEqual(before);
    expect(store.getQueue().map((item) => item.id)).toContain(
      sent.attempts[1]?.id,
    );
  });

  it.each([Number.NaN, Infinity, -1, 10.1])(
    'неверная оценка %s ничего не изменяет',
    (grade) => {
      const store = createLabReviewStore();
      const before = store.getReview(2021);
      expect(() =>
        store.review(2021, { result: 'accepted', grade, comment: null }),
      ).toThrow(ApiRequestError);
      expect(store.getReview(2021)).toEqual(before);
    },
  );

  it('возврат без причины и повторное решение не изменяют данные', () => {
    const store = createLabReviewStore();
    const before = store.getReview(2021);
    expect(() =>
      store.review(2021, { result: 'rejected', comment: '  ' }),
    ).toThrow(ApiRequestError);
    expect(store.getReview(2021)).toEqual(before);
    store.review(2021, { result: 'accepted', grade: 5, comment: null });
    const accepted = store.getReview(2021);
    expect(() =>
      store.review(2021, { result: 'rejected', comment: 'Передумал' }),
    ).toThrow(ApiRequestError);
    expect(store.getReview(2021)).toEqual(accepted);
  });

  it('повторная сдача ожидающей или недоступной работы и чужой студент не меняют состояние', () => {
    const store = createLabReviewStore();
    const before = store.getLab(2, 202);
    expect(() => store.submit(2, 202, file, null, date)).toThrow(
      ApiRequestError,
    );
    expect(() => store.submit(1, 103, file, null, date)).toThrow(
      ApiRequestError,
    );
    expect(() => store.submit(1, 102, file, null, date, 999)).toThrow(
      ApiRequestError,
    );
    expect(() => store.getReview(-1)).toThrow(ApiRequestError);
    expect(store.getLab(2, 202)).toEqual(before);
  });

  it('снимки не дают менять хранилище снаружи; экземпляры изолированы', () => {
    const store = createLabReviewStore();
    const snapshot = store.getReview(2021);
    if (snapshot.attempt.file !== null) {
      snapshot.attempt.file.name = 'changed';
    }
    snapshot.student.name = 'changed';
    expect(store.getReview(2021).attempt.file?.name).toBe(
      'gradient_descent.ipynb',
    );
    store.review(2021, { result: 'accepted', grade: 5, comment: null });
    expect(createLabReviewStore().getReview(2021).attempt.result).toBe(
      'pending',
    );
  });
});
