<script setup lang="ts">
import AppDialog from '@/ui/AppDialog.vue'
import { SHORTCUT_GROUPS } from './shortcuts'

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <AppDialog title="Keyboard shortcuts" :width="760" @close="emit('close')">
    <div class="groups">
      <section v-for="g in SHORTCUT_GROUPS" :key="g.title">
        <h3>{{ g.title }}</h3>
        <dl>
          <template v-for="row in g.rows" :key="row.action">
            <dt>
              <kbd v-for="k in row.keys" :key="k">{{ k }}</kbd>
            </dt>
            <dd>{{ row.action }}</dd>
          </template>
        </dl>
      </section>
    </div>
  </AppDialog>
</template>

<style scoped>
.groups {
  columns: 2 320px;
  column-gap: 32px;
}
section {
  break-inside: avoid;
  margin-bottom: 16px;
}
h3 {
  margin: 0 0 6px;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
dl {
  display: grid;
  grid-template-columns: 112px 1fr;
  gap: 5px 12px;
  margin: 0;
}
dt {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  align-self: start;
}
dd {
  margin: 0;
  color: var(--text);
}
kbd {
  min-width: 20px;
  padding: 1px 6px;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--surface-2);
  font: inherit;
  font-size: 12px;
  text-align: center;
}
</style>
