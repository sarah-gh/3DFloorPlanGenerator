<script setup lang="ts">
import { computed } from 'vue'
import { levelAbove } from '@/core/operations/levels'
import { stairSteps, updateStair, type StairPatch } from '@/core/operations/stairs'
import type { Id } from '@/core/model/types'
import { formatLength } from '@/core/units/length'
import FinishPicker from '@/features/materials/FinishPicker.vue'
import { useFurnitureStore } from '@/stores/furniture'
import FormRow from '@/ui/FormRow.vue'
import IconButton from '@/ui/IconButton.vue'
import LengthInput from '@/ui/LengthInput.vue'
import NumberInput from '@/ui/NumberInput.vue'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ stairId: Id }>()
const { project, editor, plan, units, changeLevel, deleteSelection } = useInspector()
const hand = useFurnitureStore()

const stair = computed(() => plan.level.stairs[props.stairId]!)
const steps = computed(() => stairSteps(plan.rise))
/** Depth of each step. Under about 25 cm a flight gets steep. */
const tread = computed(() => stair.value.length / steps.value.count)
const leadsUp = computed(() => !!levelAbove(project.project, editor.activeLevelId))

const patch = (label: string, p: StairPatch) =>
  changeLevel(label, (lv) => updateStair(lv, props.stairId, p))
</script>

<template>
  <InspectorSection title="Stairs">
    <FormRow label="Width">
      <LengthInput
        :value="stair.width"
        :units="units"
        :min="50"
        :max="400"
        @commit="(v) => patch('Change stair width', { width: v })"
      />
    </FormRow>
    <FormRow label="Length" hint="Along the climb">
      <LengthInput
        :value="stair.length"
        :units="units"
        :min="60"
        :max="1500"
        @commit="(v) => patch('Change stair length', { length: v })"
      />
    </FormRow>
    <FormRow label="Steps">
      <span>
        {{ steps.count }} × {{ formatLength(steps.riser, units) }} high,
        {{ formatLength(tread, units) }} deep
      </span>
    </FormRow>
    <p v-if="tread < 24" class="warn">These steps are steep: make the flight longer.</p>
    <p v-if="!leadsUp" class="warn">
      There is no floor above yet. Add one with the floor switcher.
    </p>
    <FormRow label="Rotation">
      <NumberInput
        :value="stair.rotation"
        suffix="°"
        :min="-360"
        :max="720"
        :digits="0"
        @commit="(v) => patch('Rotate stairs', { rotation: v })"
      />
      <IconButton icon="rotate" label="Turn a quarter" @click="hand.rotateSelected(90)" />
    </FormRow>
    <FormRow label="Railing">
      <input
        type="checkbox"
        :checked="stair.railing"
        aria-label="Railing"
        @change="patch('Change stair railing', { railing: !stair.railing })"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Steps finish">
    <FinishPicker
      :finish="stair.finish"
      surface="floor"
      label="Steps finish"
      @change="(f) => patch('Paint stairs', { finish: { ...f } })"
    />
  </InspectorSection>
  <InspectorSection title="Actions">
    <DeleteButton label="Delete stairs" @click="deleteSelection" />
  </InspectorSection>
</template>

<style scoped>
.warn {
  margin: 0;
  color: var(--measure);
  font-size: 12px;
}
</style>
