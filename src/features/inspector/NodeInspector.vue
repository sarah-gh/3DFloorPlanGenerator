<script setup lang="ts">
import { computed } from 'vue'
import { getWallsAtNode } from '@/core/model/queries'
import { moveNode } from '@/core/operations/walls'
import type { Id } from '@/core/model/types'
import FormRow from '@/ui/FormRow.vue'
import LengthInput from '@/ui/LengthInput.vue'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ nodeId: Id }>()
const { plan, units, changeLevel, deleteSelection } = useInspector()

const node = computed(() => plan.level.nodes[props.nodeId]!)
const wallCount = computed(() => getWallsAtNode(plan.level, props.nodeId).length)

const move = (axis: 'x' | 'y', v: number) =>
  changeLevel('Move corner', (lv) =>
    moveNode(lv, props.nodeId, { ...node.value.position, [axis]: v }),
  )
</script>

<template>
  <InspectorSection title="Corner">
    <FormRow label="X">
      <LengthInput
        :value="node.position.x"
        :units="units"
        :min="-100000"
        @commit="(v) => move('x', v)"
      />
    </FormRow>
    <FormRow label="Y">
      <LengthInput
        :value="node.position.y"
        :units="units"
        :min="-100000"
        @commit="(v) => move('y', v)"
      />
    </FormRow>
    <FormRow label="Walls">
      <span>{{ wallCount }}</span>
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Actions">
    <DeleteButton label="Delete corner and its walls" @click="deleteSelection" />
  </InspectorSection>
</template>
