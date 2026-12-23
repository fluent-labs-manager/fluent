<script setup lang="ts">
import { AttemptResult } from '@/types/AttemptResult.ts';
defineProps<{ result: AttemptResult; label?: string }>();
const labels: Record<AttemptResult, string> = {
  [AttemptResult.Rejected]: 'Отклонено',
  [AttemptResult.Pending]: 'На проверке',
  [AttemptResult.Accepted]: 'Принято',
  [AttemptResult.Withdrawn]: 'Отозвано',
};
</script>
<template>
  <span
    class="attempt-result"
    :class="'attempt-result--' + result"
    >{{ label ?? labels[result] }}</span
  >
</template>
<style scoped>
.attempt-result {
  flex-shrink: 0;
  align-self: flex-start;
  max-width: 100%;
  margin: 0;
  padding: 0.25em 0.75em;
  border-radius: 1em;
  font-size: var(--font-size-xs);
  font-weight: 700;
  line-height: 1.2;
  text-transform: uppercase;
  white-space: nowrap;
}

.attempt-result--rejected {
  background-color: var(--color-error-surface);
  color: var(--color-error);
}

.attempt-result--withdrawn {
  background-color: var(--color-muted-surface);
  color: var(--color-text-secondary);
}

.attempt-result--pending {
  background-color: var(--color-review-surface);
  color: var(--color-review);
}

.attempt-result--accepted {
  background-color: var(--color-success-surface);
  color: var(--color-success-text);
}
</style>
