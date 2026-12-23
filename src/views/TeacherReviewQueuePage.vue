<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { ChevronRight, RotateCw } from '@lucide/vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Select from 'primevue/select';
import { useReviewQueue } from '@/composables/useReviewQueue.ts';
import { useUserStore } from '@/stores/user.ts';
import { UserRole } from '@/types/UserRole.ts';
import { formatDateTime } from '@/utils/DateFormatter.ts';

const userStore = useUserStore();
const enabled = computed(() => userStore.user?.role === UserRole.Teacher);
const {
  queue,
  filteredQueue,
  courses,
  selectedCourseId,
  isLoading,
  error,
  reload,
} = useReviewQueue(enabled);
const pageError = computed(() => userStore.error ?? error.value);
const loading = computed(
  () =>
    userStore.isLoading ||
    (userStore.user === null && userStore.error === null) ||
    isLoading.value,
);
function retry(): void {
  if (userStore.user === null) {
    void userStore.loadUser();
  } else {
    void reload();
  }
}
</script>

<template>
  <main class="queue-page">
    <h1 class="queue-title">Очередь проверок</h1>
    <section
      class="queue-section"
      aria-label="Работы на проверке"
      :aria-busy="loading"
    >
      <div class="queue-toolbar">
        <div class="queue-filter">
          <label for="queue-course">Дисциплина</label>
          <Select
            v-model="selectedCourseId"
            aria-label="Дисциплина"
            input-id="queue-course"
            :options="courses"
            option-label="title"
            option-value="id"
            :disabled="loading || pageError !== null"
          />
        </div>
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          aria-label="Обновить очередь"
          :disabled="loading"
          @click="retry"
          ><RotateCw :size="16"
        /></Button>
      </div>
      <div
        v-if="loading"
        class="queue-state"
        role="status"
      >
        <ProgressSpinner
          class="queue-spinner"
          aria-hidden="true"
        />
        Загрузка очереди…
      </div>
      <Message
        v-else-if="pageError !== null"
        severity="error"
      >
        Не удалось загрузить очередь: {{ pageError }}
        <Button
          label="Повторить загрузку"
          type="button"
          severity="secondary"
          @click="retry"
        />
      </Message>
      <p
        v-else-if="filteredQueue.length === 0"
        class="queue-state"
        role="status"
      >
        {{
          queue.length === 0
            ? 'Нет работ на проверке'
            : 'По выбранной дисциплине нет работ на проверке'
        }}
      </p>
      <ul
        v-else
        class="students-list"
      >
        <li
          v-for="item in filteredQueue"
          :key="item.id"
        >
          <RouterLink
            class="student-item"
            :to="{ name: 'grading', params: { attemptId: item.id } }"
          >
            <div class="student-info">
              <span class="student-name">{{ item.studentName }}</span>
              <span class="student-meta"
                >{{ item.studentGroup }} · {{ item.courseTitle }}</span
              >
              <span class="student-meta"
                >ЛР {{ item.labNumber }} · {{ item.labTitle }}</span
              >
              <time
                class="student-meta"
                :datetime="item.submittedAt"
                >Сдано {{ formatDateTime(item.submittedAt) }}</time
              >
            </div>
            <ChevronRight
              :size="20"
              class="arrow-icon"
              aria-hidden="true"
            />
          </RouterLink>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.queue-page {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: var(--page-offset-top) 2.5rem 2.5rem;
}

.queue-title {
  margin: 0;
  color: var(--color-text);
  font-size: var(--font-size-5xl);
  font-weight: 700;
  line-height: var(--page-title-line-height);
}

.queue-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 53.75rem;
}

.students-list {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.student-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.25rem;
  border: 1px solid var(--color-border);
  border-radius: 1rem;
  background-color: var(--color-surface);
  text-decoration: none;
  cursor: pointer;
  transition: border-color 0.15s ease;
  box-shadow: var(--shadow-card);
}

.student-item:hover {
  border-color: var(--color-accent);
}

.student-item:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 0.125rem;
}

.queue-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: end;
  gap: 1rem;
}

.queue-filter {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.queue-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--color-text-secondary);
}

.queue-spinner {
  width: 1.5rem;
  height: 1.5rem;
}

.student-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
  overflow-wrap: anywhere;
}

.student-name {
  color: var(--color-text);
  font-size: var(--font-size-lg);
  font-weight: 700;
}

.student-meta {
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
}

.arrow-icon {
  color: var(--color-text-secondary);
}

@media (width <= 48rem) {
  .queue-page {
    padding: var(--page-offset-top) 1.25rem 1.25rem;
  }

  .queue-title {
    font-size: var(--font-size-4xl);
  }
}
</style>
