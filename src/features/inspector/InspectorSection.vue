<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <section class="section">
    <h3>{{ title }}</h3>
    <div class="rows"><slot /></div>
  </section>
</template>

<style scoped>
.section {
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
}
h3 {
  margin: 0 0 10px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-faint);
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>
