<script setup lang="ts">
import { computed } from 'vue'
import { getFurniture } from '@/core/furniture/catalog'
import { ridersOf, surfaceUnder } from '@/core/furniture/stacking'
import { updateFurniture, type FurniturePatch } from '@/core/operations/furniture'
import type { Id } from '@/core/model/types'
import { formatLength } from '@/core/units/length'
import { thumbUrl } from '@/features/furniture/assets'
import { useFurnitureStore } from '@/stores/furniture'
import AppButton from '@/ui/AppButton.vue'
import FormRow from '@/ui/FormRow.vue'
import IconButton from '@/ui/IconButton.vue'
import LengthInput from '@/ui/LengthInput.vue'
import NumberInput from '@/ui/NumberInput.vue'
import ColorChoice from '@/ui/ColorChoice.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import SelectInput from '@/ui/SelectInput.vue'
import { FURNITURE_COLORS } from '@/core/furniture/colors'
import { RUG_LIMITS, RUG_PATTERNS, rugStyle } from '@/core/furniture/rugs'
import { footprintSize } from '@/core/furniture/catalog'
import type { RugPattern } from '@/core/model/types'
import { hideTooltip, showTooltip } from '@/ui/tooltip'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ itemId: Id }>()
const { plan, units, changeLevel, deleteSelection } = useInspector()
const hand = useFurnitureStore()

const item = computed(() => plan.level.furniture[props.itemId]!)
const def = computed(() => getFurniture(item.value.catalogId))
const name = computed(() => def.value?.name ?? 'Unknown item')
const dims = computed(() => {
  if (!def.value) return ''
  const { width, depth, height } = footprintSize(item.value.catalogId, item.value.size)
  return [width, depth, height].map((v) => formatLength(v, units.value)).join(' × ')
})
const author = computed(() => {
  const c = def.value?.credit
  if (!c) return ''
  return c.authors.length ? `${c.authors.join(', ')} · ${c.license}` : c.license
})

/** The furniture this item stands on, if it does. */
const standsOn = computed(() => {
  const top = surfaceUnder(plan.level, item.value.position, new Set([props.itemId]))
  if (!top || Math.abs(top.height - item.value.elevation) > 2) return null
  return getFurniture(plan.level.furniture[top.itemId]!.catalogId)?.name ?? null
})
/** How many things stand on this item. */
const carrying = computed(() => ridersOf(plan.level, props.itemId).length)

const patch = (label: string, p: FurniturePatch) =>
  changeLevel(label, (lv) => updateFurniture(lv, props.itemId, p))
const move = (axis: 'x' | 'y', v: number) =>
  patch('Move item', { position: { ...item.value.position, [axis]: v } })

/** A rug's look, with its own changes; null for other items. */
const rug = computed(() => rugStyle(item.value))
const rugSize = computed(() => footprintSize(item.value.catalogId, item.value.size))
const patternOptions = RUG_PATTERNS.map((p) => ({ value: p.id, label: p.name }))
const shapeOptions = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'round', label: 'Round' },
]
const resize = (axis: 'width' | 'depth', v: number) => {
  const size = { width: rugSize.value.width, depth: rugSize.value.depth, [axis]: v }
  patch('Resize rug', { size })
}
const backTip = (e: MouseEvent) =>
  showTooltip(e.currentTarget as Element, {
    label: 'Back to the furniture catalog',
    shortcut: 'B',
    side: 'left',
  })
</script>

<template>
  <div class="back">
    <AppButton
      icon="back"
      label="Back to furniture"
      @click="hand.openCatalog()"
      @mouseenter="backTip"
      @mouseleave="hideTooltip"
    />
    <kbd>B</kbd>
  </div>
  <InspectorSection :title="name">
    <div class="card">
      <img :src="thumbUrl(item.catalogId)" alt="" width="72" height="72" />
      <div class="facts">
        <span>{{ dims }}</span>
        <span class="muted">W × D × H</span>
        <a
          v-if="def?.credit.source.startsWith('http')"
          class="muted credit"
          :href="def.credit.source"
          target="_blank"
          rel="noopener"
        >
          {{ author }}
        </a>
        <span v-else-if="def" class="muted">Modeled for this app</span>
      </div>
    </div>
  </InspectorSection>
  <InspectorSection v-if="rug" title="Rug">
    <FormRow label="Width">
      <LengthInput
        :value="rugSize.width"
        :units="units"
        :min="RUG_LIMITS.min"
        :max="RUG_LIMITS.max"
        @commit="(v) => resize('width', v)"
      />
    </FormRow>
    <FormRow label="Length">
      <LengthInput
        :value="rugSize.depth"
        :units="units"
        :min="RUG_LIMITS.min"
        :max="RUG_LIMITS.max"
        @commit="(v) => resize('depth', v)"
      />
    </FormRow>
    <FormRow label="Shape">
      <SegmentedControl
        :value="rug.round ? 'round' : 'rect'"
        :options="shapeOptions"
        @change="(v) => patch('Change rug shape', { round: v === 'round' })"
      />
    </FormRow>
    <FormRow label="Pattern">
      <SelectInput
        label="Pattern"
        :value="rug.pattern"
        :options="patternOptions"
        @change="(v) => patch('Change rug pattern', { pattern: v as RugPattern })"
      />
    </FormRow>
    <FormRow label="Main color">
      <ColorChoice
        label="Main color"
        :value="rug.color"
        :presets="FURNITURE_COLORS"
        @commit="(c) => c && patch('Change rug color', { color: c })"
      />
    </FormRow>
    <FormRow v-if="rug.pattern !== 'plain'" label="Pattern color">
      <ColorChoice
        label="Pattern color"
        :value="rug.accent"
        :presets="FURNITURE_COLORS"
        @commit="(c) => c && patch('Change rug pattern color', { accent: c })"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection v-else title="Color">
    <ColorChoice
      label="Color"
      :value="item.color ?? null"
      :presets="FURNITURE_COLORS"
      fallback="#cccccc"
      resettable
      @commit="(c) => patch('Change item color', { color: c ?? undefined })"
    />
    <p class="muted note">Colors the main part (a sofa's fabric, a table's wood).</p>
  </InspectorSection>
  <InspectorSection title="Placement">
    <FormRow label="X">
      <LengthInput
        :value="item.position.x"
        :units="units"
        :min="-100000"
        @commit="(v) => move('x', v)"
      />
    </FormRow>
    <FormRow label="Y">
      <LengthInput
        :value="item.position.y"
        :units="units"
        :min="-100000"
        @commit="(v) => move('y', v)"
      />
    </FormRow>
    <FormRow label="Rotation" hint="Clockwise, in degrees. 0 faces down the plan.">
      <NumberInput
        :value="item.rotation"
        suffix="°"
        :min="-360"
        :max="720"
        :digits="0"
        @commit="(v) => patch('Rotate item', { rotation: v })"
      />
      <IconButton icon="rotate" label="Turn a quarter" @click="hand.rotateSelected(90)" />
    </FormRow>
    <FormRow v-if="standsOn" label="Stands on">
      <span>{{ standsOn }}</span>
    </FormRow>
    <FormRow v-if="def?.light" label="Light" hint="Lamps light up the room, most visibly at night">
      <IconButton
        icon="bulb"
        :label="item.lightOn === false ? 'Off: turn on' : 'On: turn off'"
        show-label
        :active="item.lightOn !== false"
        @click="
          patch(item.lightOn === false ? 'Turn lamp on' : 'Turn lamp off', {
            lightOn: item.lightOn === false,
          })
        "
      />
    </FormRow>
    <FormRow v-if="carrying" label="Carries">
      <span>{{ carrying === 1 ? '1 thing' : `${carrying} things` }} that move with it</span>
    </FormRow>
    <FormRow
      label="Height above floor"
      :hint="
        def?.stackable
          ? 'Set by what it stands on when you move it'
          : def?.placement === 'floor'
            ? 'Raise it to put it on something'
            : undefined
      "
    >
      <LengthInput
        :value="item.elevation"
        :units="units"
        :min="0"
        :max="1000"
        @commit="(v) => patch('Change item height', { elevation: v })"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Actions">
    <AppButton icon="copy" label="Duplicate (Ctrl+D)" @click="hand.duplicateSelected()" />
    <DeleteButton :label="`Delete ${name.toLowerCase()}`" @click="deleteSelection" />
  </InspectorSection>
</template>

<style scoped>
.back {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
}
.back kbd {
  padding: 0 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--canvas);
  color: var(--text-muted);
  font: inherit;
  font-size: 11px;
}
.note {
  margin: 8px 0 0;
}
.card {
  display: flex;
  gap: 12px;
  align-items: center;
}
.card img {
  flex: none;
  border-radius: var(--radius);
  background: #f5f6f4;
}
.facts {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.muted {
  color: var(--text-muted);
  font-size: 12px;
}
.credit {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
