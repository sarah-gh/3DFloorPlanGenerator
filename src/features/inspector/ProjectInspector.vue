<script setup lang="ts">
/** Shown when nothing is selected: project and level settings. */
import { computed } from 'vue'
import type { UnitSystem } from '@/core/model/types'
import ColorInput from '@/ui/ColorInput.vue'
import FormRow from '@/ui/FormRow.vue'
import LengthInput from '@/ui/LengthInput.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import TextInput from '@/ui/TextInput.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const { project, plan, units, changeLevel } = useInspector()
const settings = computed(() => project.project.settings)

const unitOptions: { value: UnitSystem; label: string }[] = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
]
</script>

<template>
  <InspectorSection title="Project">
    <FormRow label="Name">
      <TextInput
        :value="project.project.name"
        @commit="
          (v) =>
            project.change('Rename project', (d) => void (d.name = v.trim() || 'Untitled House'))
        "
      />
    </FormRow>
    <FormRow label="Units">
      <SegmentedControl
        :value="settings.units"
        :options="unitOptions"
        @change="(v) => project.change('Change units', (d) => void (d.settings.units = v))"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection :title="plan.level.name">
    <FormRow label="Wall height" hint="Height of new walls on this level">
      <LengthInput
        :value="plan.level.wallHeight"
        :units="units"
        :min="50"
        :max="2000"
        @commit="(v) => changeLevel('Change wall height', (lv) => void (lv.wallHeight = v))"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Default wall colors">
    <FormRow label="Inside">
      <ColorInput
        :value="settings.interiorFinish.color"
        label="Inside wall color"
        @commit="
          (c) =>
            project.change(
              'Change inside wall color',
              (d) => void (d.settings.interiorFinish.color = c),
            )
        "
      />
    </FormRow>
    <FormRow label="Outside">
      <ColorInput
        :value="settings.exteriorFinish.color"
        label="Outside wall color"
        @commit="
          (c) =>
            project.change(
              'Change outside wall color',
              (d) => void (d.settings.exteriorFinish.color = c),
            )
        "
      />
    </FormRow>
  </InspectorSection>
  <p class="tip">Select a wall, door, window, room or corner to edit it.</p>
</template>

<style scoped>
.tip {
  margin: 0;
  padding: 14px 16px;
  color: var(--text-faint);
  line-height: 1.5;
}
</style>
