<script setup lang="ts">
import { computed } from 'vue'
import { area as polygonArea } from '@/core/geometry/polygon'
import { updateArea } from '@/core/operations/areas'
import type { Id } from '@/core/model/types'
import FinishPicker from '@/features/materials/FinishPicker.vue'
import FormRow from '@/ui/FormRow.vue'
import TextInput from '@/ui/TextInput.vue'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ areaId: Id }>()
const { plan, units, changeLevel, deleteSelection } = useInspector()

const area = computed(() => plan.level.areas[props.areaId]!)
const size = computed(() => {
  const cm2 = polygonArea(area.value.points)
  return units.value === 'metric'
    ? `${(cm2 / 10000).toFixed(1)} m²`
    : `${Math.round(cm2 / 929.0304)} sq ft`
})
</script>

<template>
  <InspectorSection title="Outdoor area">
    <FormRow label="Name">
      <TextInput
        :value="area.name"
        @commit="
          (v) =>
            changeLevel('Rename area', (lv) => updateArea(lv, areaId, { name: v.trim() || 'Area' }))
        "
      />
    </FormRow>
    <FormRow label="Size">
      <span>{{ size }}</span>
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Surface">
    <FinishPicker
      :finish="area.finish"
      surface="ground"
      label="Surface"
      @change="
        (f) => changeLevel('Change surface', (lv) => updateArea(lv, areaId, { finish: { ...f } }))
      "
    />
  </InspectorSection>
  <InspectorSection title="Actions">
    <DeleteButton label="Delete area" @click="deleteSelection" />
  </InspectorSection>
</template>
