<script setup lang="ts">
// Данные уже рассчитаны в HomePage. Здесь нужно только показать их.
defineProps<{
  label: string;
  value: string | number;
  note: string;
  tone?: 'urgent' | 'success';
}>();
</script>

<template>
  <article class="home-stat-card">
    <h3 class="home-stat-card__label">{{ label }}</h3>
    <strong
      class="home-stat-card__value"
      :class="{
        'home-stat-card__value--urgent': tone === 'urgent',
        'home-stat-card__value--success': tone === 'success',
      }"
      >{{ value }}</strong
    >
    <p class="home-stat-card__note">{{ note }}</p>
  </article>
</template>

<style scoped>
.home-stat-card {
  padding: 1.25rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background-color: var(--color-surface);
  box-shadow: var(--shadow-card);
}

.home-stat-card__value {
  font-size: var(--font-size-4xl);
  font-weight: 700;
}

.home-stat-card__label {
  margin: 0 0 0.75rem;
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  text-transform: uppercase;
}

.home-stat-card__note {
  margin: 0.625rem 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-md);
}

.home-stat-card__value--urgent {
  color: var(--color-error);
}

.home-stat-card__value--success {
  color: var(--color-success);
}
</style>
