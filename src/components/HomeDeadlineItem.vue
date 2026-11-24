<script setup lang="ts">
import type { LabSubmission } from '@/api/labs/LabSubmission.dto.ts';

// submission содержит course, lab и attempts. now обновляет родитель.
defineProps<{
  submission: LabSubmission;
  now: Date;
}>();
</script>

<template>
  <!-- TODO: сверстать RouterLink на lab-submission с courseId и labId.
       Показать дисциплину, номер и название работы, срок и бейдж.
       Использовать getDeadlineState, formatDateTime и AttemptResult.Rejected.
       Возврат определяется только по последней попытке. -->
  <p>Практика: срок для «{{ submission.lab.title }}»</p>
</template>
