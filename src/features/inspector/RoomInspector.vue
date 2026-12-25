<script setup lang="ts">
import { computed } from 'vue'
import { updateRoom, defaultRoom, type RoomPatch } from '@/core/operations/rooms'
import { formatArea, formatLength } from '@/core/units/length'
import { distance } from '@/core/geometry/vec2'
import type { Id } from '@/core/model/types'
import ColorInput from '@/ui/ColorInput.vue'
import FormRow from '@/ui/FormRow.vue'
import TextInput from '@/ui/TextInput.vue'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ roomId: Id }>()
const { plan, selection, units, changeLevel, deleteSelection } = useInspector()

const derived = computed(() => plan.rooms.find((r) => r.id === props.roomId)!)
/** The room's data, or the defaults a new record would get. */
const room = computed(() => derived.value.room ?? defaultRoom('preview', derived.value))
const perimeter = computed(() => {
  const p = derived.value.face.polygon
  return p.reduce((sum, a, i) => sum + distance(a, p[(i + 1) % p.length]!), 0)
})

function patch(label: string, p: RoomPatch) {
  const target = derived.value
  let recordId: Id | null = null
  changeLevel(label, (lv) => {
    recordId = updateRoom(lv, target, p)
  })
  // A room edited for the first time gets a record, and with it a new id.
  if (recordId && recordId !== props.roomId) selection.select({ kind: 'room', id: recordId })
}
</script>

<template>
  <InspectorSection title="Room">
    <FormRow label="Name">
      <TextInput
        :value="room.name"
        @commit="(v) => patch('Rename room', { name: v.trim() || 'Room' })"
      />
    </FormRow>
    <FormRow label="Area">
      <span class="value">{{ formatArea(derived.face.area, units) }}</span>
    </FormRow>
    <FormRow label="Perimeter">
      <span class="value">{{ formatLength(perimeter, units) }}</span>
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Floor and ceiling">
    <FormRow label="Floor">
      <ColorInput
        :value="room.floor.color"
        label="Floor color"
        @commit="(c) => patch('Change floor color', { floor: { ...room.floor, color: c } })"
      />
    </FormRow>
    <FormRow label="Ceiling">
      <input
        type="checkbox"
        :checked="room.ceiling.enabled"
        aria-label="Ceiling"
        @change="
          patch('Toggle ceiling', {
            ceiling: { ...room.ceiling, enabled: ($event.target as HTMLInputElement).checked },
          })
        "
      />
      <ColorInput
        v-if="room.ceiling.enabled"
        :value="room.ceiling.finish.color"
        label="Ceiling color"
        @commit="
          (c) =>
            patch('Change ceiling color', {
              ceiling: { ...room.ceiling, finish: { ...room.ceiling.finish, color: c } },
            })
        "
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Actions">
    <DeleteButton label="Delete room and its walls" @click="deleteSelection" />
  </InspectorSection>
</template>

<style scoped>
.value {
  font-variant-numeric: tabular-nums;
}
</style>
