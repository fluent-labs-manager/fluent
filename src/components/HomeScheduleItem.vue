<script lang="ts" setup>
const props = defineProps<{
  time: string;
  title: string;
  room: string;
  type: string;
}>();
</script>

<template>
  <article class="home-schedule-item">
    <span class="home-schedule-item__time">
      <span class="home-schedule-item__dot"></span>
      {{ props.time }}
    </span>
    <div class="home-schedule-item__info">
      <h3 class="home-schedule-item__title">
        {{ props.title }}
      </h3>
      <p class="home-schedule-item__room">
        {{ props.room }}
      </p>
    </div>
    <span class="home-schedule-item__type">
      {{ props.type }}
    </span>
  </article>
</template>

<style scoped>
.home-schedule-item {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding: 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
}

.home-schedule-item__info {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.home-schedule-item__title {
  margin: 0;
  font-size: var(--font-size-3xl);
}

.home-schedule-item__room {
  margin: 0.25rem 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.home-schedule-item__time {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--color-accent);
  font-size: var(--font-size-md);
  font-weight: 700;
  white-space: nowrap;
}

.home-schedule-item__type {
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius-lg);
  background-color: var(--color-role-selected-bg);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  font-weight: 700;
  text-transform: uppercase;
  white-space: nowrap;
}

.home-schedule-item__dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background-color: var(--color-accent);
  flex-shrink: 0;
}

@media (width <= 600px) {
  .home-schedule-item {
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  .home-schedule-item__time {
    flex-basis: 100%;
  }

  .home-schedule-item__info {
    flex-basis: 100%;
  }

  .home-schedule-item__type {
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
