<script setup lang="ts">
import { computed } from 'vue'
import { getWallLength } from '@/core/model/queries'
import { setWallLength, updateWall } from '@/core/operations/walls'
import { resolveWallFinish, type WallSide } from '@/core/plan/wallSides'
import type { Id, SurfaceFinish, WallKind } from '@/core/model/types'
import FinishPicker from '@/features/materials/FinishPicker.vue'
import { FINISHES } from '@/core/model/defaults'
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
  { value: 'fence', label: 'Fence' },
]
const isFence = computed(() => wall.value.kind === 'fence')
const fenceFinish = computed(() => wall.value.left ?? wall.value.right ?? FINISHES.fence)
const setFence = (finish: SurfaceFinish) =>
  changeLevel('Paint fence', (lv) =>
    updateWall(lv, props.wallId, { left: { ...finish }, right: { ...finish } }),
  )

const setFace = (side: WallSide, finish: SurfaceFinish) =>
  changeLevel('Paint wall', (lv) => updateWall(lv, props.wallId, { [side]: { ...finish } }))
const resetFace = (side: WallSide) =>
  changeLevel('Reset wall finish', (lv) => updateWall(lv, props.wallId, { [side]: null }))
</script>

<template>
  <InspectorSection :title="isFence ? 'Fence' : 'Wall'">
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

  <InspectorSection v-if="isFence" title="Look">
    <FinishPicker :finish="fenceFinish" surface="wall" label="Fence finish" @change="setFence" />
  </InspectorSection>
  <InspectorSection v-else title="Faces">
    <div v-for="face in faces" :key="face.side" class="face">
      <div class="face-head">
        <span>Facing {{ face.facing }}</span>
        <button v-if="face.custom" type="button" class="link" @click="resetFace(face.side)">
          Use default
        </button>
      </div>
      <FinishPicker
        :finish="face.finish"
        surface="wall"
        :label="`${face.facing} face`"
        @change="(f) => setFace(face.side, f)"
      />
    </div>
    <p class="note">
      Faces without their own finish use the project's inside or outside default. Tip: the Paint
      tool (P) paints faces with a click.
    </p>
  </InspectorSection>

  <InspectorSection title="Actions">
    <DeleteButton :label="isFence ? 'Delete fence' : 'Delete wall'" @click="deleteSelection" />
  </InspectorSection>
</template>

<style scoped>
.face + .face {
  margin-top: 10px;
}
.face-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
  color: var(--text-muted);
  font-size: 12px;
}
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
