<script setup lang="ts">
/** The furniture catalog, shown while the Furniture tool is active: pick an item to place. */
import { computed, ref } from 'vue'
import { CATALOG, FURNITURE_CATEGORIES, type FurnitureCategory } from '@/core/furniture/catalog'
import { formatLength } from '@/core/units/length'
import { useEditorStore } from '@/stores/editor'
import { useFurnitureStore } from '@/stores/furniture'
import { useProjectStore } from '@/stores/project'
import AppButton from '@/ui/AppButton.vue'
import AppIcon from '@/ui/AppIcon.vue'
import IconButton from '@/ui/IconButton.vue'
import NumberInput from '@/ui/NumberInput.vue'
import { hideTooltip, showTooltip } from '@/ui/tooltip'
import { thumbUrl } from './assets'

const hand = useFurnitureStore()
const editor = useEditorStore()
const project = useProjectStore()

const category = computed({
  get: () => hand.category,
  set: (c: FurnitureCategory | 'all') => (hand.category = c),
})
const query = ref('')

const categories = computed(() => [
  { id: 'all' as const, label: 'All', count: CATALOG.length },
  ...FURNITURE_CATEGORIES.map((c) => ({
    ...c,
    count: CATALOG.filter((d) => d.category === c.id).length,
  })).filter((c) => c.count > 0),
])

const items = computed(() => {
  const q = query.value.trim().toLowerCase()
  return CATALOG.filter(
    (d) =>
      (category.value === 'all' || d.category === category.value) &&
      (!q || d.name.toLowerCase().includes(q) || d.category.includes(q)),
  )
})

const size = (cm: number) => formatLength(cm, project.project.settings.units)
const dims = (s: readonly number[]) => `${size(s[0]!)} × ${size(s[1]!)} × ${size(s[2]!)}`
</script>

<template>
  <div class="panel">
    <section class="head">
      <div class="title">
        <strong>Furniture</strong>
        <span class="muted">{{
          hand.def ? `In hand: ${hand.def.name}` : 'Pick an item to place'
        }}</span>
      </div>
      <AppButton label="Done" @click="editor.tool = 'select'" />
    </section>

    <section v-if="hand.def" class="block hand" aria-label="Item in hand">
      <img :src="thumbUrl(hand.def.id)" alt="" width="56" height="56" />
      <div class="hand-facts">
        <strong>{{ hand.def.name }}</strong>
        <span class="muted">{{ dims(hand.def.size) }}</span>
        <div class="turn">
          <IconButton
            icon="rotateLeft"
            label="Turn left"
            shortcut="Shift+R: 15°"
            @click="hand.rotateHand(-90)"
          />
          <NumberInput
            class="angle"
            :value="hand.ghost?.rotation ?? hand.rotation"
            suffix="°"
            :min="-360"
            :max="720"
            :digits="0"
            aria-label="Angle"
            @commit="(v) => hand.setHandRotation(v)"
          />
          <IconButton icon="rotate" label="Turn right" shortcut="R" @click="hand.rotateHand(90)" />
          <IconButton icon="close" label="Put it back" shortcut="Esc" @click="hand.drop()" />
        </div>
      </div>
    </section>

    <section class="block keep">
      <label>
        <input v-model="hand.keepPlacing" type="checkbox" />
        <span>Keep placing</span>
      </label>
      <span class="muted">{{
        hand.keepPlacing
          ? 'The item stays in hand after each click'
          : 'After placing, its details open · B comes back here'
      }}</span>
    </section>

    <section class="block">
      <label class="search">
        <AppIcon name="search" :size="16" />
        <input
          v-model="query"
          type="search"
          placeholder="Search furniture"
          aria-label="Search furniture"
        />
      </label>
      <div class="chips" role="tablist" aria-label="Categories">
        <button
          v-for="c in categories"
          :key="c.id"
          type="button"
          role="tab"
          class="chip"
          :aria-selected="category === c.id"
          @click="category = c.id"
        >
          {{ c.label }} <span class="count">{{ c.count }}</span>
        </button>
      </div>
    </section>

    <section class="block">
      <p v-if="items.length === 0" class="muted">Nothing matches “{{ query }}”.</p>
      <div class="items">
        <button
          v-for="d in items"
          :key="d.id"
          type="button"
          class="item"
          :class="{ active: hand.catalogId === d.id && editor.tool === 'furniture' }"
          :aria-label="d.name"
          @click="hand.choose(d.id)"
          @mouseenter="
            showTooltip($event.currentTarget as Element, {
              label: d.name,
              detail: d.stackable ? `${dims(d.size)} · goes on tables and cabinets` : dims(d.size),
              side: 'left',
            })
          "
          @mouseleave="hideTooltip"
        >
          <img :src="thumbUrl(d.id)" :alt="''" loading="lazy" width="128" height="128" />
          <span class="name">{{ d.name }}</span>
        </button>
      </div>
    </section>

    <section class="block tips">
      <ul>
        <li><kbd>Click</kbd> places the item; it backs onto a wall when near one</li>
        <li>Small things (vases, books, lamps) stand on the table or cabinet under them</li>
        <li><kbd>Shift</kbd> + click places one and keeps another in hand</li>
        <li>
          <kbd>R</kbd> turns it a quarter, <kbd>Shift</kbd>+<kbd>R</kbd> by 15°, before or while
          placing; near a wall it turns to face away from it
        </li>
        <li><kbd>B</kbd> opens this catalog from anywhere</li>
        <li><kbd>Alt</kbd> places it freely, without snapping</li>
        <li><kbd>Esc</kbd> puts the item back; again to close the catalog</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.hand {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  background: var(--accent-soft);
}
.hand img {
  flex: none;
  border-radius: var(--radius);
  background: #f5f6f4;
}
.hand-facts {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.turn {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 4px;
}
.turn .angle {
  width: 64px;
}
.keep {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.keep label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
  cursor: pointer;
}
.head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
}
.title {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.muted {
  color: var(--text-muted);
  font-size: 12px;
}
.block {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}
.search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--text-muted);
}
.search:focus-within {
  border-color: var(--accent);
}
.search input {
  flex: 1;
  min-width: 0;
  height: 30px;
  border: none;
  outline: none;
  background: none;
  color: var(--text);
  font: inherit;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 10px;
}
.chip {
  padding: 3px 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.chip:hover {
  background: var(--hover-soft);
}
.chip[aria-selected='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.count {
  color: var(--text-faint);
}
.items {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 4px 6px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  background: #f5f6f4;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
.item:hover {
  border-color: var(--border);
  background: var(--hover-soft);
}
.item.active {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.item img {
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  object-fit: contain;
}
.name {
  width: 100%;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.25;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tips ul {
  margin: 8px 0 0;
  padding-left: 16px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.7;
}
.tips p {
  margin: 0;
}
kbd {
  padding: 0 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--canvas);
  font: inherit;
  font-size: 11px;
}
</style>
