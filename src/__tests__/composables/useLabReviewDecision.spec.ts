import { effectScope, ref } from 'vue';
import type { EffectScope } from 'vue';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { useLabReviewDecision } from '@/composables/useLabReviewDecision.ts';
import { saveLabReviewStub } from '@/api/labs/LabsApi.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import { labReviewFixture } from '../fixtures.ts';

vi.mock('@/api/labs/LabsApi.ts', () => ({ saveLabReviewStub: vi.fn() }));
let scope: EffectScope;
beforeEach(() => {
  scope = effectScope();
  vi.mocked(saveLabReviewStub)
    .mockReset()
    .mockResolvedValue(structuredClone(labReviewFixture));
});
afterEach(() => {
  scope.stop();
});

function setup(enabled = true): {
  source: ReturnType<typeof ref<LabReview | null>>;
  form: ReturnType<typeof useLabReviewDecision>;
} {
  const source = ref<LabReview | null>(structuredClone(labReviewFixture));
  const form = scope.run(() => useLabReviewDecision(source, enabled));
  if (form === undefined) {
    throw new Error('Inactive scope');
  }
  return { source, form };
}

describe('решение преподавателя', () => {
  it.each([0, 10])(
    'принимает допустимую оценку %s с комментарием',
    async (grade) => {
      const { form } = setup();
      form.grade.value = grade;
      form.comment.value = ' Проверено ';
      expect(await form.save('accepted')).not.toBeNull();
      expect(saveLabReviewStub).toHaveBeenCalledWith(501, {
        result: 'accepted',
        grade,
        comment: 'Проверено',
      });
      expect(form.isComplete.value).toBe(true);
    },
  );

  it.each(['', Number.NaN, Infinity, -1, 10.1] as const)(
    'не отправляет недопустимую оценку %s',
    async (grade) => {
      const { form } = setup();
      form.grade.value = grade;
      expect(await form.save('accepted')).toBeNull();
      expect(form.gradeError.value).toBe('Введите балл от 0 до 10');
      expect(saveLabReviewStub).not.toHaveBeenCalled();
    },
  );

  it('возвращает с обязательной причиной без требования оценки', async () => {
    const { form } = setup();
    form.comment.value = '  ';
    expect(await form.save('rejected')).toBeNull();
    expect(form.commentError.value).toBe('Укажите причину возврата');
    expect(saveLabReviewStub).not.toHaveBeenCalled();
    form.comment.value = ' Исправить тесты ';
    await form.save('rejected');
    expect(saveLabReviewStub).toHaveBeenCalledWith(501, {
      result: 'rejected',
      comment: 'Исправить тесты',
    });
  });

  it('после ошибки сохраняет поля и допускает повтор', async () => {
    vi.mocked(saveLabReviewStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Ошибка записи'),
    );
    const { form } = setup();
    form.grade.value = 8.5;
    form.comment.value = 'Ответ';
    expect(await form.save('accepted')).toBeNull();
    expect(form.error.value).toBe('Ошибка записи');
    expect(form.grade.value).toBe(8.5);
    expect(form.comment.value).toBe('Ответ');
    expect(form.isSaving.value).toBe(false);
    expect(await form.save('accepted')).not.toBeNull();
    expect(saveLabReviewStub).toHaveBeenCalledTimes(2);
    expect(form.error.value).toBeNull();
  });

  it('блокирует повторную отправку во время запроса', async () => {
    let finish: (value: LabReview) => void = () => undefined;
    vi.mocked(saveLabReviewStub).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { form } = setup();
    form.grade.value = 7;
    const first = form.save('accepted');
    expect(form.isSaving.value).toBe(true);
    expect(await form.save('rejected')).toBeNull();
    expect(saveLabReviewStub).toHaveBeenCalledOnce();
    finish(structuredClone(labReviewFixture));
    await first;
    expect(form.isSaving.value).toBe(false);
  });

  it('при конфликте блокирует повтор до обновления данных', async () => {
    vi.mocked(saveLabReviewStub).mockRejectedValue(
      new ApiRequestError(409, 'Уже проверено'),
    );
    const { form } = setup();
    form.grade.value = 7;
    await form.save('accepted');
    expect(form.hasConflict.value).toBe(true);
    expect(await form.save('accepted')).toBeNull();
    expect(saveLabReviewStub).toHaveBeenCalledOnce();
    expect(form.grade.value).toBe(7);
  });

  it('смена попытки сбрасывает форму и игнорирует ответ старого решения', async () => {
    let finish: (value: LabReview) => void = () => undefined;
    vi.mocked(saveLabReviewStub).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { source, form } = setup();
    form.grade.value = 7;
    const request = form.save('accepted');
    const other = structuredClone(labReviewFixture);
    other.attempt.id = 502;
    source.value = other;
    finish(structuredClone(labReviewFixture));
    expect(await request).toBeNull();
    expect(form.grade.value).toBe('');
    expect(form.isComplete.value).toBe(false);
  });

  it('после размонтирования игнорирует ответ и без роли не отправляет решение', async () => {
    let finish: (value: LabReview) => void = () => undefined;
    vi.mocked(saveLabReviewStub).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { form } = setup();
    form.grade.value = 7;
    const request = form.save('accepted');
    scope.stop();
    finish(structuredClone(labReviewFixture));
    expect(await request).toBeNull();
    scope = effectScope();
    const disabled = setup(false).form;
    disabled.grade.value = 7;
    expect(await disabled.save('accepted')).toBeNull();
    expect(saveLabReviewStub).toHaveBeenCalledOnce();
  });
});

describe('вопросы к защите', () => {
  it.each(['accepted', 'rejected'] as const)(
    'передаёт вопросы при решении %s',
    async (action) => {
      const { form } = setup();
      form.grade.value = 8;
      form.comment.value = 'Комментарий';
      form.questions.value = [
        '  Объясните решение  ',
        ' ',
        'Почему выбран этот подход?',
      ];
      await form.save(action);
      expect(saveLabReviewStub).toHaveBeenCalledWith(
        501,
        expect.objectContaining({
          result: action,
          questions: ['Объясните решение', 'Почему выбран этот подход?'],
        }),
      );
    },
  );
  it('сохраняет вопросы при ошибке, повторяет их отправку и очищает при переходе к другой попытке', async () => {
    vi.mocked(saveLabReviewStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Ошибка'),
    );
    const { form, source } = setup();
    form.grade.value = 5;
    form.questions.value = ['Вопрос'];
    await form.save('accepted');
    expect(form.questions.value).toEqual(['Вопрос']);
    await form.save('accepted');
    expect(saveLabReviewStub).toHaveBeenLastCalledWith(
      501,
      expect.objectContaining({ questions: ['Вопрос'] }),
    );
    source.value = {
      ...structuredClone(labReviewFixture),
      attempt: { ...labReviewFixture.attempt, id: 502 },
    };
    expect(form.questions.value).toEqual(['']);
  });
});
