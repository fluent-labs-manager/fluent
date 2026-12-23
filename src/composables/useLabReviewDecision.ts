import { getCurrentScope, onScopeDispose, ref, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, Ref } from 'vue';
import { saveLabReviewStub } from '@/api/labs/LabsApi.ts';
import type { LabReview, LabReviewDecision } from '@/api/labs/LabReview.dto.ts';
import { AttemptResult } from '@/types/AttemptResult.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

export type ReviewAction = LabReviewDecision['result'];
interface UseLabReviewDecisionResult {
  grade: Ref<number | ''>;
  comment: Ref<string>;
  questions: Ref<string[]>;
  gradeError: Ref<string | null>;
  commentError: Ref<string | null>;
  error: Ref<string | null>;
  isSaving: Ref<boolean>;
  isComplete: Ref<boolean>;
  hasConflict: Ref<boolean>;
  lastAction: Ref<ReviewAction | null>;
  save: (action: ReviewAction) => Promise<LabReview | null>;
}

export function useLabReviewDecision(
  source: MaybeRefOrGetter<LabReview | null>,
  enabled: MaybeRefOrGetter<boolean> = true,
): UseLabReviewDecisionResult {
  const grade = ref<number | ''>('');
  const comment = ref('');
  const questions = ref<string[]>(['']);
  const gradeError = ref<string | null>(null);
  const commentError = ref<string | null>(null);
  const error = ref<string | null>(null);
  const isSaving = ref(false);
  const isComplete = ref(false);
  const hasConflict = ref(false);
  const lastAction = ref<ReviewAction | null>(null);
  let generation = 0;

  function reset(): void {
    generation += 1;
    grade.value = '';
    comment.value = '';
    questions.value = [''];
    gradeError.value = null;
    commentError.value = null;
    error.value = null;
    isSaving.value = false;
    isComplete.value = false;
    hasConflict.value = false;
    lastAction.value = null;
  }
  watch(() => [toValue(source)?.attempt.id, toValue(enabled)] as const, reset, {
    flush: 'sync',
  });
  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      generation += 1;
    });
  }

  async function save(action: ReviewAction): Promise<LabReview | null> {
    const review = toValue(source);
    if (
      !toValue(enabled) ||
      review?.attempt.result !== AttemptResult.Pending ||
      isSaving.value ||
      isComplete.value ||
      hasConflict.value
    ) {
      return null;
    }
    gradeError.value = null;
    commentError.value = null;
    error.value = null;
    const text = comment.value.trim();
    let decision: LabReviewDecision;
    if (action === AttemptResult.Accepted) {
      if (
        grade.value === '' ||
        !Number.isFinite(grade.value) ||
        grade.value < 0 ||
        grade.value > review.maxGrade
      ) {
        gradeError.value = `Введите балл от 0 до ${String(review.maxGrade)}`;
        return null;
      }
      decision = {
        result: action,
        grade: grade.value,
        comment: text === '' ? null : text,
      };
    } else {
      if (text === '') {
        commentError.value = 'Укажите причину возврата';
        return null;
      }
      decision = { result: action, comment: text };
    }
    const savedQuestions = questions.value
      .map((question) => question.trim())
      .filter(Boolean);
    if (savedQuestions.length > 0) {
      decision.questions = savedQuestions;
    }
    const requestGeneration = generation;
    lastAction.value = action;
    isSaving.value = true;
    try {
      const result = await saveLabReviewStub(review.attempt.id, decision);
      if (requestGeneration !== generation) {
        return null;
      }
      isComplete.value = true;
      return result;
    } catch (saveError: unknown) {
      if (requestGeneration === generation) {
        error.value =
          saveError instanceof ApiRequestError
            ? saveError.message
            : 'Не удалось сохранить решение';
        hasConflict.value =
          saveError instanceof ApiRequestError &&
          (saveError.status === 409 || saveError.status === 404);
      }
      return null;
    } finally {
      if (requestGeneration === generation) {
        isSaving.value = false;
      }
    }
  }
  return {
    grade,
    comment,
    questions,
    gradeError,
    commentError,
    error,
    isSaving,
    isComplete,
    hasConflict,
    lastAction,
    save,
  };
}
