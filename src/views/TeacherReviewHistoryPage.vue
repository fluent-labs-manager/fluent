<script setup lang="ts">
import { computed, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ChevronRight, RotateCw } from '@lucide/vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import { useReviewHistory } from '@/composables/useReviewHistory.ts';
import { useUserStore } from '@/stores/user.ts';
import { UserRole } from '@/types/UserRole.ts';
import { formatDateTime } from '@/utils/DateFormatter.ts';
import { formatGrade } from '@/utils/GradeFormatter.ts';
const userStore = useUserStore();
const enabled = computed(() => userStore.user?.role === UserRole.Teacher);
const { history, filteredHistory, search, isLoading, error, reload } =
  useReviewHistory(enabled);
const route = useRoute();
const router = useRouter();
watch(
  () => route.query.q,
  (value) => {
    search.value = typeof value === 'string' ? value : '';
  },
  { immediate: true },
);
watch(search, (value) => {
  if (value !== (route.query.q ?? '')) {
    void router.replace({ query: { ...route.query, q: value || undefined } });
  }
});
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
  <main class="review-history-page">
    <h1>История проверок</h1>
    <section
      class="review-history"
      aria-label="История проверок"
      :aria-busy="loading"
    >
      <div class="history-toolbar">
        <label class="history-search">
          <span>Поиск по группе, фамилии или лабораторной</span>
          <InputText
            v-model="search"
            type="search"
            placeholder="Например: P3322 Горелова ЛР 2"
          />
        </label>
        <Button
          type="button"
          aria-label="Обновить историю"
          severity="secondary"
          variant="outlined"
          :disabled="loading"
          @click="retry"
          ><RotateCw :size="16"
        /></Button>
      </div>
      <div
        v-if="loading"
        class="history-state"
        role="status"
      >
        <ProgressSpinner
          class="history-spinner"
          aria-hidden="true"
        />
        Загрузка истории…
      </div>
      <Message
        v-else-if="pageError !== null"
        severity="error"
      >
        Не удалось загрузить историю: {{ pageError }}
        <Button
          label="Повторить загрузку"
          type="button"
          severity="secondary"
          @click="retry"
        />
      </Message>
      <p
        v-else-if="filteredHistory.length === 0"
        class="history-state"
        role="status"
      >
        {{
          history.length === 0
            ? 'Проверенных работ пока нет'
            : 'По вашему запросу ничего не найдено'
        }}
      </p>
      <ul
        v-else
        class="history-list"
      >
        <li
          v-for="item in filteredHistory"
          :key="item.id"
        >
          <RouterLink
            class="history-item"
            :to="{
              name: 'grading',
              params: { attemptId: item.id },
              query: { from: 'history', q: search || undefined },
            }"
          >
            <div class="history-info">
              <span class="history-name">{{ item.studentName }}</span>
              <span>{{ item.studentGroup }} · {{ item.courseTitle }}</span>
              <span
                >ЛР {{ item.labNumber }} · {{ item.labTitle }} · Попытка
                {{ item.attemptNumber }}</span
              >
              <time :datetime="item.reviewedAt ?? item.submittedAt"
                >{{ item.reviewedAt === null ? 'Сдано' : 'Проверено' }}
                {{ formatDateTime(item.reviewedAt ?? item.submittedAt) }}</time
              >
              <span
                class="history-result"
                :class="{
                  'history-result--rejected': item.result === 'rejected',
                }"
                >{{
                  item.result === 'accepted'
                    ? 'Принято'
                    : 'Возвращено на доработку'
                }}<template v-if="item.grade !== null">
                  · {{ formatGrade(item.grade, 2) }} /
                  {{ item.maxGrade }}</template
                ></span
              >
            </div>
            <ChevronRight
              :size="20"
              aria-hidden="true"
            />
          </RouterLink>
        </li>
      </ul>
    </section>
  </main>
</template>
<style scoped>
.review-history-page {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: var(--page-offset-top) 2.5rem 2.5rem;
}

.review-history-page h1 {
  margin: 0;
  font-size: var(--font-size-5xl);
  line-height: var(--page-title-line-height);
}

.review-history {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 53.75rem;
}

.history-toolbar {
  display: flex;
  align-items: end;
  gap: 1rem;
}

.history-search {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.history-search input {
  width: 100%;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.history-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border: 1px solid var(--color-border);
  border-radius: 1rem;
  background-color: var(--color-surface);
  color: var(--color-text-secondary);
  text-decoration: none;
  box-shadow: var(--shadow-card);
}

.history-item:hover {
  border-color: var(--color-accent);
}

.history-item:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 0.125rem;
}

.history-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
  font-size: var(--font-size-xs);
  overflow-wrap: anywhere;
}

.history-name {
  color: var(--color-text);
  font-size: var(--font-size-lg);
  font-weight: 700;
}

.history-result {
  align-self: flex-start;
  color: var(--color-success-text);
  font-weight: 700;
}

.history-result--rejected {
  color: var(--color-error);
}

.history-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--color-text-secondary);
}

.history-spinner {
  width: 1.5rem;
  height: 1.5rem;
}

@media (width <= 48rem) {
  .review-history-page {
    padding: var(--page-offset-top) 1.25rem 1.25rem;
  }

  .review-history-page h1 {
    font-size: var(--font-size-4xl);
  }
}
</style>
