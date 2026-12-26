<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
import AppIcon from '@/ui/AppIcon.vue'
import { useCompactLayout } from '@/ui/useMediaQuery'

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

/**
 * On a phone the inspector is a sheet along the bottom. It opens by itself when there is
 * something to show (a selection, the paint or furniture panel) and folds away when not,
 * so the plan keeps most of the screen.
 */
const compact = useCompactLayout()
const open = ref(false)
const KIND_NAMES: Record<string, string> = {
  wall: 'Wall',
  opening: 'Door or window',
  node: 'Corner',
  furniture: 'Furniture',
  stair: 'Stairs',
  area: 'Outdoor area',
  room: 'Room',
}
const title = computed(() => {
  if (editor.tool === 'paint') return 'Paint'
  if (editor.tool === 'furniture') return 'Furniture'
  if (item.value) return KIND_NAMES[item.value.kind] ?? 'Details'
  if (selection.items.length > 1) return `${selection.items.length} items selected`
  return 'Project and house'
})
watch(
  () => [editor.tool, item.value?.kind, item.value?.id, selection.items.length] as const,
  ([tool, , id, count]) => {
    // While drawing, the sheet folds away to leave the plan free.
    open.value =
      tool === 'paint' || tool === 'furniture' || (tool === 'select' && (!!id || count > 1))
  },
)
</script>

<template>
  <aside
    class="inspector"
    :class="{ sheet: compact, open: !compact || open }"
    aria-label="Inspector"
  >
    <button v-if="compact" type="button" class="handle" :aria-expanded="open" @click="open = !open">
      <span class="grip" />
      <span class="title">{{ title }}</span>
      <AppIcon :name="open ? 'down' : 'up'" :size="16" />
    </button>
    <div v-show="!compact || open" class="content">
      <PaintPanel v-if="editor.tool === 'paint'" />
      <FurniturePanel v-else-if="editor.tool === 'furniture'" />
      <FurnitureInspector
        v-else-if="item?.kind === 'furniture'"
        :key="item.id"
        :item-id="item.id"
      />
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
    </div>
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
.inspector.sheet {
  /* Only the title bar takes room: the open sheet floats up over the views, so they keep
     their size and the plan does not jump. */
  position: relative;
  display: flex;
  flex-direction: column;
  width: auto;
  overflow: visible;
  border-left: 0;
  border-top: 1px solid var(--border);
  z-index: 30;
}
.sheet .content {
  position: absolute;
  bottom: 100%;
  left: 0;
  right: 0;
  max-height: min(55vh, calc(100dvh - 160px));
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--surface);
  border-top: 1px solid var(--border);
  border-radius: 12px 12px 0 0;
  box-shadow: 0 -8px 24px rgb(0 0 0 / 12%);
}
.handle {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  height: 44px;
  padding: 6px 14px 0;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.handle .title {
  flex: 1;
  text-align: left;
}
.grip {
  position: absolute;
  top: 5px;
  left: 50%;
  width: 36px;
  height: 4px;
  margin-left: -18px;
  border-radius: 2px;
  background: var(--border);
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
