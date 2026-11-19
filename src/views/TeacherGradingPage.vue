<script setup lang="ts">
import { computed, ref } from 'vue';
import Message from 'primevue/message';
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import { useLabReview } from '@/composables/useLabReview.ts';
import { useUserStore } from '@/stores/user.ts';
import { UserRole } from '@/types/UserRole.ts';
import { LabStatus } from '@/types/LabStatus.ts';
import { AttemptResult } from '@/types/AttemptResult.ts';
import { useRouter } from 'vue-router';
import { ChevronLeft, Code, FileText, Trash2 } from '@lucide/vue';

const props = withDefaults(defineProps<{ attemptId?: number | null }>(), {
  attemptId: null,
});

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
const student = computed(() => ({
  name: review.value?.student.name ?? '',
  group: review.value?.student.group ?? '',
  variant:
    review.value !== null && review.value.lab.status !== LabStatus.Locked
      ? review.value.lab.variant
      : null,
  labNumber: review.value?.lab.number ?? null,
  fileName: review.value?.attempt.file.name ?? '',
}));
function retry(): void {
  if (userStore.user === null) {
    void userStore.loadUser();
  } else {
    void reload();
  }
}

const questions = ref<string[]>(['']);

const feedbackComment = ref('');

const grade = ref<number | ''>(0);
const maxGrade = computed(() => review.value?.maxGrade ?? 0);

const handleGoBack = (): void => {
  void router.push({ name: 'review-queue' });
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
        Назад в очередь
      </button>

      <h1 class="page-title">Оценивание</h1>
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
        review !== null && review.attempt.result !== AttemptResult.Pending
      "
      severity="info"
      >Эта попытка уже проверена. Выберите актуальную работу в очереди.</Message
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

          <div class="file-chip">
            <Code
              :size="17"
              class="file-icon"
            />
            <span class="file-name">{{ student.fileName }}</span>
          </div>
        </article>

        <div class="review-actions">
          <button
            class="action-outline-btn"
            type="button"
            disabled
            title="Просмотр файла пока недоступен"
          >
            <FileText :size="16" />
            Открыть отчет
          </button>

          <button
            class="action-outline-btn"
            type="button"
            disabled
            title="Просмотр файла пока недоступен"
          >
            <Code :size="16" />
            Открыть код
          </button>
        </div>
      </section>

      <section class="column-defense">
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
                @click="handleRemoveQuestion(index)"
              >
                <Trash2 :size="14" />
              </button>
            </div>

            <textarea
              v-model="questions[index]"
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
            @click="handleAddQuestion"
          >
            + Добавить вопрос...
          </button>
        </article>

        <div class="comment-field">
          <textarea
            v-model="feedbackComment"
            class="comment-textarea"
            placeholder="Добавьте обратную связь по работе (замечания, комментарии)..."
          ></textarea>
        </div>
      </section>

      <section class="column-grade">
        <article class="card grade-card">
          <h2 class="grade-title">Ввод оценки</h2>
          <span class="grade-subtitle">Итоговый балл</span>

          <div class="grade-input-wrapper">
            <input
              v-model.number="grade"
              class="grade-input"
              type="number"
              min="0"
              :max="maxGrade"
              placeholder="0"
            />
            <span class="grade-unit">/{{ maxGrade }}</span>
          </div>

          <button
            class="save-grade-btn"
            type="button"
            disabled
            title="Сохранение оценки пока недоступно"
          >
            Сохранить оценку
          </button>
        </article>
      </section>
    </div>
  </main>
</template>

<style scoped>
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
  gap: 0.25em;
  padding: 0;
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
  flex-direction: column;
  gap: 0.75rem;
  width: 22.5rem;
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
  flex-direction: column;
  gap: 0.75rem;
  width: 21.625rem;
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
  width: 21.625rem;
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

.action-outline-btn:disabled,
.save-grade-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
