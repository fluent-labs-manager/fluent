<script setup lang="ts">
import { computed } from 'vue';
import { normalizeSubmissionLinks } from '@/utils/SubmissionLinks.ts';
const props = defineProps<{ links?: string[] }>();
const safeLinks = computed(() =>
  (props.links ?? []).flatMap((link) => {
    try {
      return normalizeSubmissionLinks([link]);
    } catch {
      return [];
    }
  }),
);
</script>
<template>
  <ul
    v-if="safeLinks.length > 0"
    class="submission-links"
    aria-label="Ссылки на работу"
  >
    <li
      v-for="link in safeLinks"
      :key="link"
    >
      <a
        :href="link"
        target="_blank"
        rel="noopener noreferrer"
        >{{ link }}</a
      >
    </li>
  </ul>
</template>
<style scoped>
.submission-links {
  padding-left: 1.25rem;
  overflow-wrap: anywhere;
}

.submission-links a {
  color: var(--color-accent);
}
</style>
