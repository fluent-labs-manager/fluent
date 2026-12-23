<script setup lang="ts">
import { computed } from 'vue';
import Message from 'primevue/message';
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import SubmissionLinks from '@/components/SubmissionLinks.vue';
import LabAttemptCard from '@/components/LabAttemptCard.vue';
import AttemptResultBadge from '@/components/AttemptResultBadge.vue';
import { useLabReviewDecision } from '@/composables/useLabReviewDecision.ts';
import type { ReviewAction } from '@/composables/useLabReviewDecision.ts';
import { useLabReviewFile } from '@/composables/useLabReviewFile.ts';
import { formatGrade } from '@/utils/GradeFormatter.ts';
import { formatDateTime } from '@/utils/DateFormatter.ts';
import { useLabReview } from '@/composables/useLabReview.ts';
import { useUserStore } from '@/stores/user.ts';
import { UserRole } from '@/types/UserRole.ts';
import { LabStatus } from '@/types/LabStatus.ts';
import { AttemptResult } from '@/types/AttemptResult.ts';
import { useRouter } from 'vue-router';
import { ChevronLeft, Code, Download, Trash2 } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    attemptId?: number | null;
    fromHistory?: boolean;
    historySearch?: string;
  }>(),
  {
    attemptId: null,
    historySearch: '',
  },
);

const router = useRouter();

const userStore = useUserStore();
const { review, isLoading, error, reload } = useLabReview(
  () => props.attemptId,
  () => userStore.user?.role === UserRole.Teacher,
);
const loading = computed(
  () =>
    userStore.isLoading ||
    (userStore.user === null && userStore.error === null) ||
    isLoading.value,
);
const pageError = computed(() => userStore.error ?? error.value);
const isReviewed = computed(
  () =>
    review.value?.attempt.result === AttemptResult.Accepted ||
    review.value?.attempt.result === AttemptResult.Rejected,
);
const backToHistory = computed(() => props.fromHistory || isReviewed.value);
const student = computed(() => ({
  name: review.value?.student.name ?? '',
  group: review.value?.student.group ?? '',
  variant:
    review.value !== null && review.value.lab.status !== LabStatus.Locked
      ? review.value.lab.variant
      : null,
  labNumber: review.value?.lab.number ?? null,
  fileName: review.value?.attempt.file?.name ?? '',
}));
function retry(): void {
  if (userStore.user === null) {
    void userStore.loadUser();
  } else {
    void reload();
  }
}

const enabled = computed(() => userStore.user?.role === UserRole.Teacher);
const {
  grade,
  comment: feedbackComment,
  questions,
  gradeError,
  commentError,
  error: saveError,
  isSaving,
  isComplete,
  hasConflict,
  lastAction,
  save,
} = useLabReviewDecision(review, enabled);
const {
  busy: fileBusy,
  error: fileError,
  download,
} = useLabReviewFile(review, enabled);
const formBusy = computed(
  () => isSaving.value || isComplete.value || hasConflict.value,
);
const previousAttempts = computed(() =>
  [...(review.value?.attempts ?? [])]
    .filter(
      (attempt) =>
        attempt.number < (review.value?.attempt.number ?? 0) &&
        attempt.result !== AttemptResult.Withdrawn,
    )
    .sort((a, b) => b.number - a.number),
);

async function handleDecision(action: ReviewAction): Promise<void> {
  const result = await save(action);
  if (result !== null) {
    review.value = result;
    void router.push({ name: 'review-queue' });
  }
}
function retrySave(): void {
  if (lastAction.value !== null) {
    void handleDecision(lastAction.value);
  }
}

const maxGrade = computed(() => review.value?.maxGrade ?? 0);

const handleGoBack = (): void => {
  const target = {
    name: backToHistory.value ? 'grading-history' : 'review-queue',
  };
  void router.push(
    backToHistory.value && props.historySearch !== ''
      ? { ...target, query: { q: props.historySearch } }
      : target,
  );
};

const handleAddQuestion = (): void => {
  questions.value.push('');
};

const handleRemoveQuestion = (index: number): void => {
  questions.value.splice(index, 1);
};
</script>

<template>
  <main class="grading-page">
    <header class="page-header">
      <button
        class="back-btn"
        type="button"
        @click="handleGoBack"
      >
        <ChevronLeft :size="16" />
        {{ backToHistory ? 'Назад в историю' : 'Назад в очередь' }}
      </button>

      <h1 class="page-title">
        {{ backToHistory ? 'История проверок' : 'Проверка работы' }}
      </h1>
    </header>

    <div
      v-if="loading"
      class="grading-state"
      role="status"
    >
      <ProgressSpinner
        class="grading-spinner"
        aria-hidden="true"
      />
      Загрузка работы…
    </div>
    <Message
      v-else-if="pageError !== null"
      severity="error"
    >
      {{ pageError }}
      <Button
        v-if="props.attemptId !== null"
        label="Повторить загрузку"
        type="button"
        @click="retry"
      />
    </Message>
    <Message
      v-else-if="
        review !== null && review.attempt.result === AttemptResult.Withdrawn
      "
      severity="info"
      >Работа отозвана студентом. Выберите актуальную работу в очереди.</Message
    >
    <div
      v-else-if="review !== null"
      class="grading-workspace"
    >
      <section class="column-student">
        <article class="card student-card">
          <div class="student-header">
            <span class="badge">
              {{ student.group }} • ВАРИАНТ {{ student.variant }}
            </span>
            <span class="lab-number"
              >Лабораторная №{{ student.labNumber }}</span
            >
          </div>

          <p class="course-title">
            {{ review.courseTitle }} · {{ review.lab.title }}
          </p>
          <h2 class="student-name">{{ student.name }}</h2>

          <SubmissionLinks :links="review.attempt.links" />
          <div
            v-if="review.attempt.file !== null"
            class="file-chip"
          >
            <Code
              :size="17"
              class="file-icon"
            />
            <span class="file-name">{{ student.fileName }}</span>
          </div>
          <p class="student-submission-date">
            Попытка {{ review.attempt.number }} ·
            {{ formatDateTime(review.attempt.submittedAt) }}
          </p>
          <p
            v-if="review.attempt.comment !== null"
            class="student-comment"
          >
            {{ review.attempt.comment }}
          </p>
        </article>

        <div
          v-if="review.attempt.file !== null"
          class="review-actions"
        >
          <button
            class="action-outline-btn"
            type="button"
            :disabled="fileBusy !== null || isSaving"
            @click="download()"
          >
            <Download :size="16" />
            Скачать файл
          </button>
        </div>
        <p
          v-if="fileBusy === 'download'"
          role="status"
        >
          Загрузка файла для скачивания…
        </p>
        <Message
          v-if="fileError !== null"
          severity="error"
          >{{ fileError }}</Message
        >
        <section
          class="history"
          aria-label="История сдач"
        >
          <h2 class="history-title">История сдач</h2>
          <p v-if="previousAttempts.length === 0">Предыдущих попыток нет</p>
          <div
            v-for="attempt in previousAttempts"
            :key="attempt.id"
            class="history-item"
          >
            <LabAttemptCard
              :attempt="attempt"
              comment-label="Комментарий студента"
            />
            <Button
              v-if="attempt.file !== null"
              label="Скачать файл попытки"
              type="button"
              severity="secondary"
              variant="text"
              :aria-label="'Скачать файл попытки ' + String(attempt.number)"
              :disabled="fileBusy !== null"
              @click="download(attempt)"
            />
          </div>
        </section>
      </section>

      <section class="column-defense">
        <article
          v-if="isReviewed"
          class="card questions-card"
          aria-label="Вопросы к защите"
        >
          <h2 class="grade-title">Вопросы к защите</h2>
          <ol
            v-if="(review.attempt.questions ?? []).length > 0"
            class="saved-questions"
          >
            <li
              v-for="(question, index) in review.attempt.questions"
              :key="index"
            >
              {{ question }}
            </li>
          </ol>
          <p
            v-else
            class="questions-empty"
          >
            Вопросы не сохранены
          </p>
        </article>
        <article
          v-if="isReviewed"
          class="card saved-feedback"
          aria-label="Сохранённый комментарий преподавателя"
        >
          <h2 class="grade-title">Комментарий преподавателя</h2>
          <p>
            {{ review.attempt.teacherComment ?? 'Комментарий не оставлен' }}
          </p>
        </article>
        <template v-else>
          <article class="card questions-card">
            <div
              v-for="(question, index) in questions"
              :key="index"
              class="question-block"
            >
              <div class="question-header">
                <span class="question-label">ВОПРОС {{ index + 1 }}</span>
                <button
                  v-if="questions.length > 1"
                  class="remove-question-btn"
                  type="button"
                  title="Удалить вопрос"
                  :disabled="formBusy"
                  @click="handleRemoveQuestion(index)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>

              <textarea
                v-model="questions[index]"
                :disabled="formBusy"
                class="question-input"
                placeholder="Введите вопрос к защите..."
                rows="2"
              ></textarea>

              <div
                v-if="index < questions.length - 1"
                class="divider"
              ></div>
            </div>

            <button
              class="add-question-btn"
              type="button"
              :disabled="formBusy"
              @click="handleAddQuestion"
            >
              + Добавить вопрос...
            </button>
          </article>

          <div class="comment-field">
            <label for="review-feedback">Комментарий преподавателя</label>
            <textarea
              id="review-feedback"
              v-model="feedbackComment"
              :disabled="formBusy"
              :aria-invalid="commentError !== null"
              :aria-describedby="
                commentError !== null ? 'comment-error' : undefined
              "
              class="comment-textarea"
              placeholder="Добавьте обратную связь по работе (замечания, комментарии)..."
            ></textarea>
            <p
              v-if="commentError !== null"
              id="comment-error"
              class="field-error"
              role="alert"
            >
              {{ commentError }}
            </p>
          </div>
        </template>
      </section>

      <section class="column-grade">
        <article class="card grade-card">
          <template v-if="isReviewed">
            <h2 class="grade-title">Сохранённая проверка</h2>
            <AttemptResultBadge
              class="saved-result"
              :result="review.attempt.result"
              :label="
                review.attempt.result === AttemptResult.Accepted
                  ? 'Принято'
                  : 'Возвращено на доработку'
              "
            />
            <p
              v-if="review.attempt.grade !== undefined"
              class="saved-grade"
            >
              Итоговый балл: {{ formatGrade(review.attempt.grade, 2) }} /
              {{ maxGrade }}
            </p>
            <p
              v-if="review.attempt.reviewedAt"
              class="saved-date"
            >
              Проверено {{ formatDateTime(review.attempt.reviewedAt) }}
            </p>
          </template>
          <template v-else>
            <h2 class="grade-title">Ввод оценки</h2>
            <label
              for="review-grade"
              class="grade-subtitle"
              >Итоговый балл</label
            >

            <div class="grade-input-wrapper">
              <input
                id="review-grade"
                v-model.number="grade"
                :disabled="formBusy"
                :aria-invalid="gradeError !== null"
                :aria-describedby="
                  gradeError !== null ? 'grade-error' : undefined
                "
                class="grade-input"
                type="number"
                min="0"
                step="any"
                :max="maxGrade"
                placeholder="0"
              />
              <span class="grade-unit">/{{ maxGrade }}</span>
            </div>

            <p
              v-if="gradeError !== null"
              id="grade-error"
              class="field-error"
              role="alert"
            >
              {{ gradeError }}
            </p>
            <button
              class="save-grade-btn"
              type="button"
              :disabled="formBusy"
              @click="handleDecision('accepted')"
            >
              {{
                isSaving && lastAction === 'accepted'
                  ? 'Сохранение…'
                  : 'Принять с оценкой'
              }}
            </button>
            <button
              class="action-outline-btn return-btn"
              type="button"
              :disabled="formBusy"
              @click="handleDecision('rejected')"
            >
              {{
                isSaving && lastAction === 'rejected'
                  ? 'Сохранение…'
                  : 'Вернуть на доработку'
              }}
            </button>
            <p
              v-if="isSaving"
              role="status"
            >
              Сохранение решения…
            </p>
            <Message
              v-if="saveError !== null"
              severity="error"
            >
              {{ saveError }}
              <Button
                v-if="hasConflict"
                label="Обновить работу"
                type="button"
                severity="secondary"
                @click="reload"
              />
              <Button
                v-else
                label="Повторить сохранение"
                type="button"
                severity="secondary"
                :disabled="formBusy"
                @click="retrySave"
              />
            </Message>
          </template>
        </article>
      </section>
    </div>
  </main>
</template>

<style scoped>
.saved-feedback {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.25rem;
}

.saved-feedback p {
  margin: 0;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.saved-questions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding-left: 1.25rem;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.questions-empty {
  margin: 0;
  color: var(--color-text-secondary);
}

.saved-grade {
  font-weight: 700;
}

.saved-grade,
.saved-date {
  margin: 0;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.history {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.history-title {
  margin: 0.5rem 0;
  font-size: var(--font-size-2xl);
}

.history-item {
  min-width: 0;
}

.student-comment,
.student-submission-date {
  margin: 0;
  overflow-wrap: anywhere;
}

.student-submission-date {
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
}

.grading-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.grading-spinner {
  width: 1.5rem;
  height: 1.5rem;
}

.grading-page {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: var(--page-offset-top) 2.5rem 2.5rem;
}

.page-header {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0;
  border: none;
  background-color: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-md);
  cursor: pointer;
}

.back-btn:hover {
  color: var(--color-text);
}

.page-title {
  margin: 0;
  color: var(--color-text);
  font-size: var(--font-size-5xl);
  font-weight: 700;
  line-height: var(--page-title-line-height);
}

.grading-workspace {
  display: flex;
  align-items: flex-start;
  gap: 1.25rem;
  max-width: 68.25rem;
}

.card {
  border: 1px solid var(--color-border);
  border-radius: 1rem;
  background-color: var(--color-surface);
  box-shadow: var(--shadow-card);
}

.column-student {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.student-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.25rem;
}

.student-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 0.375rem 0.625rem;
  border-radius: 62.4375rem;
  background-color: var(--color-accent-surface);
  color: var(--color-text);
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.lab-number {
  color: var(--color-text-secondary);
  font-size: 0.6875rem;
}

.student-name {
  margin: 0;
  color: var(--color-text);
  font-size: 1.4375rem;
  font-weight: 700;
}

.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.5625rem;
  align-self: flex-start;
  padding: 0.625rem 0.75rem;
  border-radius: 0.625rem;
  background-color: var(--color-accent-surface);
}

.file-icon {
  color: var(--color-accent);
}

.file-name {
  color: var(--color-accent);
  font-size: 0.8125rem;
  font-weight: 700;
  text-decoration: underline;
}

.review-actions {
  display: flex;
  gap: 0.625rem;
}

.action-outline-btn {
  display: inline-flex;
  flex: 1;
  justify-content: center;
  align-items: center;
  gap: 0.375rem;
  height: 2.875rem;
  border: 1px solid var(--color-accent);
  border-radius: 0.75rem;
  background-color: var(--color-surface);
  color: var(--color-accent);
  font-size: var(--font-size-md);
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}

.action-outline-btn:hover {
  background-color: var(--color-accent-surface);
}

.column-defense {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.questions-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.25rem;
}

.question-block {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.question-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.question-label {
  color: var(--color-accent);
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.remove-question-btn {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.remove-question-btn:hover {
  color: var(--color-error);
}

.question-input {
  width: 100%;
  padding: 0.5rem;
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  outline: none;
  background-color: var(--color-surface);
  color: var(--color-text);
  font-size: 0.875rem;
  line-height: 1.5;
  resize: vertical;
}

.question-input:focus {
  border-color: var(--color-accent);
}

.divider {
  height: 1px;
  background-color: var(--color-border);
}

.add-question-btn {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-text);
  font-size: var(--font-size-md);
  cursor: pointer;
}

.add-question-btn:hover {
  color: var(--color-accent);
}

.comment-field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: 100%;
}

.comment-textarea {
  width: 100%;
  height: 4.5rem;
  padding: 0.875rem 1rem;
  border: 1px solid var(--color-border);
  border-radius: 0.75rem;
  outline: none;
  background-color: var(--color-surface);
  color: var(--color-text);
  font-size: 0.75rem;
  resize: none;
}

.comment-textarea:focus {
  border-color: var(--color-accent);
}

/* 3. Колонка ввода оценки */
.column-grade {
  flex: 1;
  min-width: 0;
}

.grade-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
}

.grade-title {
  margin: 0;
  color: var(--color-text);
  font-size: var(--font-size-2xl);
  font-weight: 700;
}

.grade-subtitle {
  color: var(--color-text);
  font-size: 0.875rem;
  font-weight: 700;
}

.grade-input-wrapper {
  display: inline-flex;
  align-items: center;
  width: 7.5rem;
  height: 2.875rem;
  padding: 0 1rem;
  border: 1px solid var(--color-border);
  border-radius: 0.75rem;
  background-color: var(--color-surface);
}

.grade-input {
  width: 2.5rem;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-size: var(--font-size-md);
  font-weight: 700;
}

.grade-unit {
  color: var(--color-text-secondary);
  font-size: 0.75rem;
  font-weight: 700;
}

.field-error {
  margin: 0;
  color: var(--color-error);
  font-size: var(--font-size-xs);
}

.save-grade-btn {
  width: 100%;
  height: 2.875rem;
  border: none;
  border-radius: 0.75rem;
  background-color: var(--color-btn-primary);
  color: #fff;
  font-size: 0.875rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.save-grade-btn:hover {
  background-color: var(--color-btn-primary-hover);
}

.return-btn {
  flex: none;
  width: 100%;
  min-height: 2.875rem;
}

.action-outline-btn:disabled,
.save-grade-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

@media (width <= 64rem) {
  .grading-workspace {
    flex-direction: column;
    align-items: stretch;
  }

  .grading-page {
    padding: var(--page-offset-top) 1.25rem 1.25rem;
  }
}
</style>
