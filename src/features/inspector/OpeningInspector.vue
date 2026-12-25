<script setup lang="ts">
import { computed } from 'vue'
import { updateOpening } from '@/core/operations/openings'
import type { Id } from '@/core/model/types'
import FormRow from '@/ui/FormRow.vue'
import IconButton from '@/ui/IconButton.vue'
import LengthInput from '@/ui/LengthInput.vue'
import SelectInput from '@/ui/SelectInput.vue'
import { getOpeningStyle, stylesFor } from '@/core/openings/styles'
import { getWallLength } from '@/core/model/queries'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ openingId: Id }>()
const { plan, units, changeLevel, deleteSelection } = useInspector()

const opening = computed(() => plan.level.openings[props.openingId]!)
const wall = computed(() => plan.level.walls[opening.value.wallId])
const title = computed(() => ({ door: 'Door', window: 'Window', arch: 'Arch' })[opening.value.kind])

/** Distance from the wall's start corner to the opening's near edge. */
const fromStart = computed(() => opening.value.offset - opening.value.width / 2)

const patch = (label: string, p: Parameters<typeof updateOpening>[2]) =>
  changeLevel(label, (lv) => updateOpening(lv, props.openingId, p))

const style = computed(() => getOpeningStyle(opening.value.catalogId, opening.value.kind))
const styleOptions = computed(() =>
  stylesFor(opening.value.kind).map((s) => ({ value: s.id, label: s.name })),
)
/** Changes the style, widening the opening when the style needs it and the wall allows. */
function setStyle(id: string) {
  const next = getOpeningStyle(id, opening.value.kind)
  const room = wall.value ? getWallLength(plan.level, wall.value) : Infinity
  const width =
    opening.value.width < next.minWidth ? Math.min(next.defaultWidth, room) : opening.value.width
  patch(`Change ${title.value.toLowerCase()} style`, { catalogId: next.id, width })
}
</script>

<template>
  <InspectorSection :title="title">
    <FormRow v-if="styleOptions.length > 1" label="Style">
      <SelectInput label="Style" :value="style.id" :options="styleOptions" @change="setStyle" />
    </FormRow>
    <FormRow label="Width">
      <LengthInput
        :value="opening.width"
        :units="units"
        :min="30"
        :max="1000"
        @commit="(v) => patch(`Change ${title.toLowerCase()} width`, { width: v })"
      />
    </FormRow>
    <FormRow label="Height">
      <LengthInput
        :value="opening.height"
        :units="units"
        :min="20"
        :max="wall?.height ?? 1000"
        @commit="(v) => patch(`Change ${title.toLowerCase()} height`, { height: v })"
      />
    </FormRow>
    <FormRow
      v-if="opening.kind === 'window'"
      label="Sill height"
      hint="Height of the bottom edge above the floor"
    >
      <LengthInput
        :value="opening.sillHeight"
        :units="units"
        :min="0"
        :max="(wall?.height ?? 1000) - opening.height"
        @commit="(v) => patch('Change sill height', { sillHeight: v })"
      />
    </FormRow>
    <FormRow label="From corner" hint="Distance from the wall's start corner to the near edge">
      <LengthInput
        :value="fromStart"
        :units="units"
        @commit="(v) => patch(`Move ${title.toLowerCase()}`, { offset: v + opening.width / 2 })"
      />
    </FormRow>
    <FormRow v-if="opening.kind === 'door'" label="Swing">
      <IconButton
        icon="swap"
        label="Hinge side"
        show-label
        @click="
          patch('Flip door hinge', { hingeSide: opening.hingeSide === 'start' ? 'end' : 'start' })
        "
      />
      <IconButton
        icon="flip"
        label="Opens to"
        show-label
        @click="patch('Flip door swing', { flipped: !opening.flipped })"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Actions">
    <DeleteButton :label="`Delete ${title.toLowerCase()}`" @click="deleteSelection" />
  </InspectorSection>
</template>
