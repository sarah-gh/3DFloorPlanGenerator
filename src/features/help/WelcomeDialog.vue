<script setup lang="ts">
/** First-visit guide: what the app does, in four steps, and two ways to begin. */
import AppDialog from '@/ui/AppDialog.vue'
import AppIcon from '@/ui/AppIcon.vue'
import type { IconName } from '@/ui/icons'

const emit = defineEmits<{ close: []; sample: []; draw: []; shortcuts: [] }>()

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'room',
    title: 'Draw rooms',
    text: 'Press R and drag on the plan. Walls join up on their own; type a length while drawing for an exact size.',
  },
  {
    icon: 'door',
    title: 'Add doors and windows',
    text: 'D for a door, N for a window: click on a wall. Pick a style and size first, or change them later in the panel on the right.',
  },
  {
    icon: 'brush',
    title: 'Paint and furnish',
    text: 'P paints walls, floors and the roof. B opens the furniture catalog; small things go on tables, plants go in the garden.',
  },
  {
    icon: 'walk',
    title: 'Look around',
    text: '3 shows the house in 3D, K lets you walk through it, and the sun button sets the time of day.',
  },
]
</script>

<template>
  <AppDialog title="Welcome to House Designer" :width="620" @close="emit('close')">
    <p class="intro">
      Draw your house as a floor plan and see it in 3D as you go. Everything is saved in this
      browser; Save keeps a copy as a file.
    </p>
    <ol class="steps">
      <li v-for="(s, i) in STEPS" :key="s.title">
        <span class="icon"><AppIcon :name="s.icon" :size="20" /></span>
        <span>
          <strong>{{ i + 1 }}. {{ s.title }}</strong>
          <span class="text">{{ s.text }}</span>
        </span>
      </li>
    </ol>
    <button type="button" class="link" @click="emit('shortcuts')">
      See all keyboard shortcuts (?)
    </button>
    <template #footer>
      <button type="button" class="secondary" @click="emit('sample')">
        Explore the sample house
      </button>
      <button type="button" class="primary" @click="emit('draw')">Start drawing</button>
    </template>
  </AppDialog>
</template>

<style scoped>
.intro {
  margin: 0 0 14px;
  color: var(--text-muted);
}
.steps {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px 18px;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  gap: 10px;
}
.icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--radius);
  background: var(--accent-soft);
  color: var(--accent);
}
strong {
  display: block;
  margin-bottom: 2px;
}
.text {
  color: var(--text-muted);
  font-size: 13px;
}
.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  cursor: pointer;
}
.primary,
.secondary {
  padding: 8px 14px;
  border-radius: var(--radius);
  font: inherit;
  cursor: pointer;
}
.primary {
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-text);
}
.secondary {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
}
</style>
