<script setup lang="ts">
import { computed } from 'vue'
import { updateRoom, defaultRoom, type RoomPatch } from '@/core/operations/rooms'
import { formatArea, formatLength } from '@/core/units/length'
import { distance } from '@/core/geometry/vec2'
import type { Id } from '@/core/model/types'
import FinishPicker from '@/features/materials/FinishPicker.vue'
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
    <div class="sub">Floor</div>
    <FinishPicker
      :finish="room.floor"
      surface="floor"
      label="Floor"
      @change="(f) => patch('Change floor', { floor: f })"
    />
    <label class="sub check">
      <input
        type="checkbox"
        :checked="room.ceiling.enabled"
        @change="
          patch('Toggle ceiling', {
            ceiling: { ...room.ceiling, enabled: ($event.target as HTMLInputElement).checked },
          })
        "
      />
      Ceiling
    </label>
    <FinishPicker
      v-if="room.ceiling.enabled"
      :finish="room.ceiling.finish"
      surface="ceiling"
      label="Ceiling"
      @change="(f) => patch('Change ceiling', { ceiling: { ...room.ceiling, finish: f } })"
    />
  </InspectorSection>
  <InspectorSection title="Actions">
    <DeleteButton label="Delete room and its walls" @click="deleteSelection" />
  </InspectorSection>
</template>

<style scoped>
.sub {
  display: block;
  margin: 10px 0 4px;
  color: var(--text-muted);
  font-size: 12px;
}
.sub:first-child {
  margin-top: 0;
}
.check {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.value {
  font-variant-numeric: tabular-nums;
}
</style>
