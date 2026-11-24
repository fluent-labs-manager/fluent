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
  <!-- TODO: вместо подсказки сверстать карточку: подпись, значение, пояснение.
       tone управляет цветом значения. Стили написать в <style scoped> ниже. -->
  <p>Практика: карточка «{{ label }}»</p>
</template>
