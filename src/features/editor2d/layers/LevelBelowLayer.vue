<script setup lang="ts">
/** The walls of the floor below, drawn faintly so walls upstairs can line up with them. */
import { usePlanStore } from '@/stores/plan'
import { pointsAttr } from '../svg'

const plan = usePlanStore()
</script>

<template>
  <g v-if="plan.belowOutlines" class="below" aria-hidden="true">
    <polygon
      v-for="o in plan.belowOutlines.values()"
      :key="o.wallId"
      :points="pointsAttr(o.polygon)"
    />
  </g>
</template>

<style scoped>
.below {
  pointer-events: none;
}
polygon {
  fill: rgb(46 50 56 / 14%);
  stroke: rgb(46 50 56 / 30%);
  stroke-width: 1;
  stroke-dasharray: 4 3;
  vector-effect: non-scaling-stroke;
}
</style>
