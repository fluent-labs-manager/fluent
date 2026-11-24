<script setup lang="ts">
import { computed } from 'vue';
import { ChevronRight } from '@lucide/vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import SemesterProgress from '@/components/SemesterProgress.vue';
import { useHomeSummary } from '@/composables/useHomeSummary.ts';
import { useUserStore } from '@/stores/user.ts';
import { getDeadlineState } from '@/utils/DeadlineState.ts';
import { formatDateTime } from '@/utils/DateFormatter.ts';
import { AttemptResult } from '@/types/AttemptResult.ts';
import { formatGrade } from '@/utils/GradeFormatter.ts';
import { formatPercent, getPercent } from '@/utils/ProgressPercentage.ts';

const userStore = useUserStore();
void userStore.loadUser();
const {
  now,
  semester,
  courses,
  queue,
  deadlines,
  pending,
  returned,
  dueSoon,
  groups,
  isTeacher,
  isLoading,
  error,
  reload,
} = useHomeSummary();
const completed = computed(
  () =>
    semester.value?.courses.reduce(
      (sum, course) => sum + course.completedLabs,
      0,
    ) ?? 0,
);
const total = computed(
  () =>
    semester.value?.courses.reduce(
      (sum, course) => sum + course.totalLabs,
      0,
    ) ?? 0,
);
const averageGrade = computed(() => semester.value?.averageGrade ?? null);
const stats = computed(() => [
  {
    label: 'Успеваемость',
    value:
      averageGrade.value === null
        ? '—'
        : `${formatGrade(averageGrade.value)} / 5,0`,
    note: 'Средний балл за семестр',
  },
  {
    label: 'Дедлайны (7 дн)',
    value: dueSoon.value,
    note: 'Работ на ближайшую неделю',
    tone: 'urgent',
  },
  {
    label: 'Выполнено лабораторных',
    value: `${String(completed.value)} из ${String(total.value)}`,
    note: `${formatPercent(getPercent(completed.value, total.value))} общего плана`,
    tone: 'success',
  },
  {
    label: 'На проверке',
    value: pending.value.length,
    note: `На доработке: ${String(returned.value.length)}`,
  },
]);

function retry(): void {
  if (userStore.user === null) {
    void userStore.loadUser();
  } else {
    void reload();
  }
}
</script>

<template>
  <main class="home-page">
    <header class="home-page__header">
      <p class="home-page__eyebrow">
        {{ userStore.user?.name }} {{ userStore.user?.group }}
      </p>
      <h1>
        {{
          userStore.user === null
            ? 'Главная'
            : isTeacher
              ? 'Текущий семестр'
              : 'Панель учебы'
        }}
      </h1>
    </header>

    <Message
      v-if="userStore.error !== null || error !== null"
      severity="error"
    >
      {{ userStore.error ?? error }}
      <Button
        label="Повторить"
        severity="secondary"
        size="small"
        @click="retry"
      />
    </Message>
    <div
      v-else-if="userStore.isLoading || isLoading"
      class="home-page__loading"
      role="status"
    >
      <ProgressSpinner
        class="home-page__spinner"
        aria-hidden="true"
      />
      Загрузка главной страницы…
    </div>

    <div
      v-else-if="isTeacher"
      class="home-page__teacher"
    >
      <section
        class="home-page__column"
        aria-label="Обзор семестра"
      >
        <div class="home-page__card">
          <div class="home-page__heading">
            <h2>Ваши дисциплины</h2>
            <span class="home-page__badge">Текущий семестр</span>
          </div>
          <p class="home-page__note">Учебные группы и работы на проверке</p>
          <div class="home-page__counts">
            <article class="home-page__card">
              <h3>Группы</h3>
              <strong>{{ groups }}</strong>
            </article>
            <article class="home-page__card">
              <h3>Дисциплины</h3>
              <strong>{{ courses.length }}</strong>
            </article>
          </div>
        </div>
        <h2 class="home-page__section-title">Ожидают проверки</h2>
        <p
          v-if="queue.length === 0"
          class="home-page__empty"
        >
          Ничего не ждёт — работ на проверке нет.
        </p>
        <div class="home-page__stats home-page__course-stats">
          <article class="home-page__card">
            <h3>Всего работ</h3>
            <strong>{{ queue.length }}</strong>
          </article>
          <RouterLink
            v-for="course in courses"
            :key="course.id"
            class="home-page__card home-page__course"
            :to="{ name: 'score-builder', query: { course: course.id } }"
          >
            <h3>{{ course.title }}</h3>
            <strong class="home-page__success">{{
              queue.filter((item) => item.courseId === course.id).length
            }}</strong>
          </RouterLink>
        </div>
      </section>
      <section
        class="home-page__column"
        aria-label="Работы преподавателя"
      >
        <RouterLink
          class="home-page__row"
          :to="{ name: 'review-queue' }"
        >
          <div>
            <h2>Очередь на защиту</h2>
            <p class="home-page__note">Работ на проверку: {{ queue.length }}</p>
          </div>
          <ChevronRight
            :size="20"
            aria-hidden="true"
          />
        </RouterLink>
        <RouterLink
          class="home-page__row"
          :to="{ name: 'score-builder' }"
        >
          <div>
            <h2>Конструктор баллов</h2>
            <p class="home-page__note">Настроить оценивание дисциплин</p>
          </div>
          <ChevronRight
            :size="20"
            aria-hidden="true"
          />
        </RouterLink>
        <RouterLink
          v-for="item in queue"
          :key="item.id"
          class="home-page__row"
          :to="{ name: 'score-builder', query: { course: item.courseId } }"
        >
          <div>
            <h2>{{ item.studentName }} · ЛР №{{ item.labNumber }}</h2>
            <p class="home-page__note">
              {{ item.courseTitle }} · {{ item.studentGroup }}
            </p>
            <p class="home-page__note">
              {{ item.labTitle }} · {{ item.submittedAt }}
            </p>
          </div>
          <ChevronRight
            :size="20"
            aria-hidden="true"
          />
        </RouterLink>
      </section>
    </div>

    <template v-else>
      <section
        class="home-page__stats"
        aria-label="Учебная статистика"
      >
        <article
          v-for="stat in stats"
          :key="stat.label"
          class="home-page__card"
        >
          <h3>{{ stat.label }}</h3>
          <strong :class="stat.tone ? `home-page__${stat.tone}` : undefined">{{
            stat.value
          }}</strong>
          <p class="home-page__note">{{ stat.note }}</p>
        </article>
      </section>
      <section
        class="home-page__column"
        aria-labelledby="deadlines-title"
      >
        <div class="home-page__heading">
          <h2
            id="deadlines-title"
            class="home-page__section-title"
          >
            Ближайшие дедлайны
          </h2>
          <RouterLink :to="{ name: 'courses' }">Дисциплины</RouterLink>
        </div>
        <p
          v-if="deadlines.length === 0 && pending.length === 0"
          class="home-page__empty"
        >
          Ничего не ждёт — все работы сданы.
        </p>
        <RouterLink
          v-for="{ course, lab, attempts } in deadlines"
          :key="lab.id"
          class="home-page__row"
          :to="{
            name: 'lab-submission',
            params: { courseId: course.id, labId: lab.id },
          }"
        >
          <span
            class="home-page__deadline"
            :class="{
              'home-page__urgent':
                getDeadlineState(lab.deadline, now) !== 'normal',
            }"
          >
            {{
              getDeadlineState(lab.deadline, now) === 'overdue'
                ? 'Срок истёк'
                : 'До'
            }}
            {{ formatDateTime(lab.deadline) }}
          </span>
          <div class="home-page__work">
            <h2>{{ course.title }}</h2>
            <p class="home-page__note">
              ЛР №{{ lab.number }} · {{ lab.title }}
            </p>
          </div>
          <span class="home-page__badge">{{
            attempts[attempts.length - 1]?.result === AttemptResult.Rejected
              ? 'Доработка'
              : 'Лабораторная'
          }}</span>
        </RouterLink>
        <RouterLink
          v-for="{ course, lab } in pending"
          :key="lab.id"
          class="home-page__row"
          :to="{
            name: 'lab-submission',
            params: { courseId: course.id, labId: lab.id },
          }"
        >
          <div class="home-page__work">
            <h2>{{ course.title }}</h2>
            <p class="home-page__note">
              ЛР №{{ lab.number }} · {{ lab.title }}
            </p>
          </div>
          <span class="home-page__badge">На проверке</span>
        </RouterLink>
      </section>
      <SemesterProgress
        v-if="semester && total > 0"
        :semester="semester"
      />
    </template>
  </main>
</template>

<style scoped>
.home-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1.5rem;
  min-height: 100%;
  padding: calc(var(--page-offset-top) + 2.5rem) 3.125rem 2.5rem;
  background: var(--color-page-bg-soft);
}

.home-page__header {
  display: grid;
  gap: 1rem;
  margin-bottom: 0.125rem;
}

.home-page h1 {
  margin: 0;
  font-size: var(--font-size-5xl);
  line-height: var(--page-title-line-height);
}

.home-page__eyebrow {
  margin: 0;
  color: var(--color-accent);
  font-size: var(--font-size-md);
  font-weight: 700;
  text-transform: uppercase;
}

.home-page__stats,
.home-page__counts {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.home-page__counts {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 0.75rem;
}

.home-page__card {
  padding: 1.25rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
}

.home-page h3 {
  margin: 0 0 0.75rem;
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  text-transform: uppercase;
}

.home-page strong {
  display: block;
  font-size: var(--font-size-4xl);
}

.home-page__note {
  margin: 0.25rem 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-md);
}

.home-page__stats .home-page__note {
  margin-top: 0.625rem;
}

.home-page__course {
  color: inherit;
  text-decoration: none;
}

.home-page__course-stats .home-page__card {
  padding: 1rem;
}

.home-page__teacher {
  display: grid;
  gap: 1.5rem;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
}

.home-page__column {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.home-page__heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.home-page h2 {
  margin: 0;
  font-size: var(--font-size-3xl);
}

.home-page .home-page__section-title {
  font-size: var(--font-size-lg);
  text-transform: uppercase;
}

.home-page__heading a {
  color: var(--color-accent);
  font-size: var(--font-size-lg);
  font-weight: 700;
  text-decoration: none;
}

.home-page__row {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  min-height: 4.5rem;
  padding: 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: inherit;
  text-decoration: none;
}

.home-page__row:hover {
  border-color: var(--color-accent);
}

.home-page a:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}

.home-page__teacher .home-page__row {
  flex-wrap: nowrap;
  justify-content: space-between;
}

.home-page__teacher .home-page__row > div {
  flex: 1;
  min-width: 0;
}

.home-page__teacher .home-page__row h2 {
  font-size: var(--font-size-xl);
}

.home-page__badge {
  flex-shrink: 0;
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius-lg);
  background: var(--color-role-selected-bg);
  color: var(--color-accent);
  font-size: var(--font-size-xs);
  font-weight: 700;
  text-transform: uppercase;
}

.home-page__deadline {
  width: 11rem;
  flex-shrink: 0;
  color: var(--color-accent);
  font-size: var(--font-size-md);
  font-weight: 700;
}

.home-page__work {
  flex: 1;
  min-width: 0;
}

.home-page__urgent {
  color: var(--color-error);
}

.home-page__success {
  color: var(--color-success);
}

.home-page__empty {
  margin: 0;
  padding: 1.25rem;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-lg);
  color: var(--color-text-secondary);
}

.home-page__loading {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.home-page__spinner {
  width: 1.5rem;
  height: 1.5rem;
  margin: 0;
}

@media (width <= 1200px) {
  .home-page__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .home-page__teacher {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (width <= 768px) {
  .home-page {
    padding: var(--page-offset-top) 1.25rem;
  }

  .home-page h1 {
    font-size: var(--font-size-4xl);
  }

  .home-page__row,
  .home-page__heading {
    flex-wrap: wrap;
  }

  .home-page__deadline {
    width: 100%;
  }

  .home-page__work {
    flex-basis: 100%;
  }

  .home-page__stats {
    gap: 0.75rem;
  }

  .home-page__card {
    padding: 1rem;
  }

  .home-page strong {
    font-size: var(--font-size-3xl);
  }
}
</style>
