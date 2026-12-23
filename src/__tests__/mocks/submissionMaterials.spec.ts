import { describe, it, expect } from 'vitest';
import { createLabReviewStore } from '@/mocks/labReviewStore.ts';
import { toIsoDateTime } from '@/utils/IsoDateTime.ts';
const date = toIsoDateTime('2026-11-19T12:00:00+03:00');
describe('материалы и отзыв попытки', () => {
  it('сохраняет ссылки без файла, отзыв и повторную сдачу в истории', () => {
    const store = createLabReviewStore();
    const sent = store.submit(1, 102, null, 'Ссылка', date, undefined, [
      ' https://github.com/user/repo ',
      'https://github.com/user/repo',
    ]);
    const attempt = sent.attempts.at(-1);
    if (attempt === undefined) {
      throw new Error('Нет попытки');
    }
    expect(attempt).toMatchObject({
      file: null,
      links: ['https://github.com/user/repo'],
      result: 'pending',
    });
    const withdrawn = store.withdraw(1, 102, attempt.id);
    expect(withdrawn.lab.status).toBe('not-submitted');
    expect(withdrawn.attempts.at(-1)?.result).toBe('withdrawn');
    expect(store.getQueue().some((item) => item.id === attempt.id)).toBe(false);
    expect(() =>
      store.review(attempt.id, { result: 'accepted', grade: 1, comment: null }),
    ).toThrow();
    const next = store.submit(1, 102, null, null, date, undefined, [
      'https://colab.research.google.com/',
    ]);
    expect(next.attempts.at(-1)?.number).toBe(attempt.number + 1);
    expect(() => store.withdraw(1, 102, attempt.id)).toThrow();
  });
  it('не принимает пустую работу и опасные протоколы', () => {
    const store = createLabReviewStore();
    for (const links of [
      [],
      ['javascript:alert(1)'],
      ['file:///report'],
      ['github.com/user/repo'],
    ]) {
      expect(() =>
        store.submit(1, 102, null, null, date, undefined, links),
      ).toThrow();
    }
    expect(store.getLab(1, 102).attempts).toHaveLength(2);
  });
  it('не позволяет отзывать оценённую попытку, баллы учитывает только после принятия', () => {
    const store = createLabReviewStore();
    expect(store.getCourse(1)).toMatchObject({
      earnedScore: 4.2,
      maxScore: 30,
    });
    const sent = store.submit(1, 102, null, null, date, undefined, [
      'https://github.com/user/repo',
    ]);
    expect(store.getCourse(1).earnedScore).toBe(4.2);
    const id = sent.attempts.at(-1)?.id ?? -1;
    store.review(id, { result: 'accepted', grade: 10, comment: null });
    expect(store.getCourse(1)).toMatchObject({
      earnedScore: 14.2,
      maxScore: 30,
    });
    expect(() => store.withdraw(1, 102, id)).toThrow();
  });
});
