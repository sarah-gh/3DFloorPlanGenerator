<script setup lang="ts">
import { computed } from 'vue'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import NodeInspector from './NodeInspector.vue'
import FurnitureInspector from './FurnitureInspector.vue'
import StairInspector from './StairInspector.vue'
import AreaInspector from './AreaInspector.vue'
import FurniturePanel from '@/features/furniture/FurniturePanel.vue'
import OpeningInspector from './OpeningInspector.vue'
import ProjectInspector from './ProjectInspector.vue'
import RoomInspector from './RoomInspector.vue'
import WallInspector from './WallInspector.vue'
import { useInspector } from './useInspector'
import PaintPanel from '@/features/materials/PaintPanel.vue'
import { useEditorStore } from '@/stores/editor'
import { useFurnitureStore } from '@/stores/furniture'
import AppButton from '@/ui/AppButton.vue'

const { plan, selection, deleteSelection } = useInspector()
const editor = useEditorStore()
const hand = useFurnitureStore()
const hasFurniture = computed(() => selection.items.some((i) => i.kind === 'furniture'))

/** The single selected item, if it still exists. */
const item = computed(() => {
  const s = selection.single
  if (!s) return null
  const lv = plan.level
  const exists =
    (s.kind === 'wall' && s.id in lv.walls) ||
    (s.kind === 'opening' && s.id in lv.openings) ||
    (s.kind === 'node' && s.id in lv.nodes) ||
    (s.kind === 'furniture' && s.id in lv.furniture) ||
    (s.kind === 'stair' && s.id in lv.stairs) ||
    (s.kind === 'area' && s.id in lv.areas) ||
    (s.kind === 'room' && plan.rooms.some((r) => r.id === s.id))
  return exists ? s : null
})
</script>

<template>
  <aside class="inspector" aria-label="Inspector">
    <PaintPanel v-if="editor.tool === 'paint'" />
    <FurniturePanel v-else-if="editor.tool === 'furniture'" />
    <FurnitureInspector v-else-if="item?.kind === 'furniture'" :key="item.id" :item-id="item.id" />
    <StairInspector v-else-if="item?.kind === 'stair'" :key="item.id" :stair-id="item.id" />
    <AreaInspector v-else-if="item?.kind === 'area'" :key="item.id" :area-id="item.id" />
    <WallInspector v-else-if="item?.kind === 'wall'" :key="item.id" :wall-id="item.id" />
    <OpeningInspector v-else-if="item?.kind === 'opening'" :key="item.id" :opening-id="item.id" />
    <RoomInspector v-else-if="item?.kind === 'room'" :key="item.id" :room-id="item.id" />
    <NodeInspector v-else-if="item?.kind === 'node'" :key="item.id" :node-id="item.id" />
    <InspectorSection v-else-if="selection.items.length > 1" title="Selection">
      <p class="count">{{ selection.items.length }} items selected</p>
      <div v-if="hasFurniture" class="row">
        <AppButton icon="rotate" label="Rotate" @click="hand.rotateSelected(90)" />
        <AppButton icon="copy" label="Duplicate" @click="hand.duplicateSelected()" />
      </div>
      <DeleteButton label="Delete selected" @click="deleteSelection" />
    </InspectorSection>
    <ProjectInspector v-else />
  </aside>
</template>

<style scoped>
.inspector {
  width: 300px;
  flex: none;
  overflow-y: auto;
  background: var(--surface);
  border-left: 1px solid var(--border);
}
.count {
  margin: 0 0 8px;
}
.row {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}
</style>
