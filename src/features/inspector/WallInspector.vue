<script setup lang="ts">
import { computed } from 'vue'
import { getWallLength } from '@/core/model/queries'
import { setWallLength, updateWall } from '@/core/operations/walls'
import { resolveWallFinish, type WallSide } from '@/core/plan/wallSides'
import type { Id, WallKind } from '@/core/model/types'
import ColorInput from '@/ui/ColorInput.vue'
import FormRow from '@/ui/FormRow.vue'
import LengthInput from '@/ui/LengthInput.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ wallId: Id }>()
const { project, plan, units, changeLevel, deleteSelection } = useInspector()

const wall = computed(() => plan.level.walls[props.wallId]!)
const length = computed(() => getWallLength(plan.level, wall.value))
const sides = computed(() => plan.sides.get(props.wallId))

const roomName = (roomId: Id | null | undefined) => {
  if (!roomId) return 'Outside'
  return plan.rooms.find((r) => r.id === roomId)?.room?.name ?? 'Room'
}

const faces = computed(() =>
  (['left', 'right'] as WallSide[]).map((side) => ({
    side,
    facing: roomName(sides.value?.[side]),
    finish: resolveWallFinish(wall.value, side, sides.value, project.project.settings),
    custom: wall.value[side] !== null,
  })),
)

const kinds: { value: WallKind; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'half', label: 'Half' },
  { value: 'railing', label: 'Railing' },
]

const setFaceColor = (side: WallSide, color: string) => {
  const current = faces.value.find((f) => f.side === side)!.finish
  changeLevel('Paint wall', (lv) =>
    updateWall(lv, props.wallId, { [side]: { materialId: current.materialId, color } }),
  )
}
const resetFace = (side: WallSide) =>
  changeLevel('Reset wall finish', (lv) => updateWall(lv, props.wallId, { [side]: null }))
</script>

<template>
  <InspectorSection title="Wall">
    <FormRow label="Length">
      <LengthInput
        :value="length"
        :units="units"
        :min="1"
        @commit="(v) => changeLevel('Change wall length', (lv) => setWallLength(lv, wallId, v))"
      />
    </FormRow>
    <FormRow label="Thickness">
      <LengthInput
        :value="wall.thickness"
        :units="units"
        :min="2"
        :max="100"
        @commit="
          (v) =>
            changeLevel('Change wall thickness', (lv) => updateWall(lv, wallId, { thickness: v }))
        "
      />
    </FormRow>
    <FormRow label="Height">
      <LengthInput
        :value="wall.height"
        :units="units"
        :min="20"
        :max="2000"
        @commit="
          (v) => changeLevel('Change wall height', (lv) => updateWall(lv, wallId, { height: v }))
        "
      />
    </FormRow>
    <FormRow label="Type">
      <SegmentedControl
        :value="wall.kind"
        :options="kinds"
        @change="
          (v) => changeLevel('Change wall type', (lv) => updateWall(lv, wallId, { kind: v }))
        "
      />
    </FormRow>
  </InspectorSection>

  <InspectorSection title="Faces">
    <div v-for="face in faces" :key="face.side" class="face">
      <FormRow :label="face.facing" :hint="`The ${face.side} face of the wall`">
        <ColorInput
          :value="face.finish.color"
          :label="`${face.facing} face color`"
          @commit="(c) => setFaceColor(face.side, c)"
        />
        <button v-if="face.custom" type="button" class="link" @click="resetFace(face.side)">
          Use default
        </button>
      </FormRow>
    </div>
    <p class="note">Faces without their own color use the project's inside or outside color.</p>
  </InspectorSection>

  <InspectorSection title="Actions">
    <DeleteButton label="Delete wall" @click="deleteSelection" />
  </InspectorSection>
</template>

<style scoped>
.link {
  border: 0;
  background: none;
  color: var(--accent);
  cursor: pointer;
  padding: 0;
}
.note {
  margin: 6px 0 0;
  color: var(--text-faint);
  font-size: 12px;
  line-height: 1.4;
}
</style>
