<script setup lang="ts">
/**
 * The build tools, in groups. Tools that need the plan switch a 3D-only layout to plan and
 * 3D side by side.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import IconButton from '@/ui/IconButton.vue'
import { useEditorStore } from '@/stores/editor'
import { useCompactLayout } from '@/ui/useMediaQuery'
import { BUILD_TOOLS, type ToolEntry } from './buildTools'

const editor = useEditorStore()
/** On a phone the rail runs along the bottom of the screen and scrolls sideways. */
const compact = useCompactLayout()
const rail = ref<HTMLElement | null>(null)
/** Tools hidden past either end, shown by a fade on that side. */
const more = ref({ before: false, after: false })
function measure() {
  const el = rail.value
  if (!el || !compact.value) return
  more.value = {
    before: el.scrollLeft > 2,
    after: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
  }
}
/** A mouse wheel scrolls the bottom bar sideways. */
function onWheel(e: WheelEvent) {
  const el = rail.value
  if (!compact.value || !el || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
  e.preventDefault()
  el.scrollLeft += e.deltaY
}
let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(measure)
  if (rail.value) observer.observe(rail.value)
  measure()
})
onBeforeUnmount(() => observer?.disconnect())

const groups = computed(() => {
  const out: ToolEntry[][] = []
  for (const t of BUILD_TOOLS) {
    const last = out[out.length - 1]
    if (last && last[0]!.group === t.group) last.push(t)
    else out.push([t])
  }
  return out
})

function pick(t: ToolEntry) {
  if (!t.in3d && editor.layout === '3d') editor.layout = 'split'
  editor.tool = t.id
}
</script>

<template>
  <nav
    ref="rail"
    class="rail"
    :class="{ compact, 'more-before': compact && more.before, 'more-after': compact && more.after }"
    aria-label="Build tools"
    @scroll="measure"
    @wheel="onWheel"
  >
    <template v-for="(group, i) in groups" :key="group[0]!.group">
      <span v-if="i > 0" class="divider" />
      <IconButton
        v-for="t in group"
        :key="t.id"
        :icon="t.icon"
        :label="t.label"
        :shortcut="t.key"
        :hint="!t.in3d && editor.layout === '3d' ? `${t.hint}. Opens the plan.` : t.hint"
        :tooltip="compact ? 'top' : 'right'"
        :active="editor.tool === t.id"
        @click="pick(t)"
      />
    </template>
  </nav>
</template>

<style scoped>
.rail.compact {
  flex-direction: row;
  flex: none;
  padding: 4px 6px calc(4px + env(safe-area-inset-bottom));
  border-right: 0;
  border-top: 1px solid var(--border);
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.rail.compact .divider {
  width: 1px;
  height: auto;
  margin: 6px 4px;
}
.rail.compact :deep(.icon-button) {
  width: 42px;
  height: 42px;
}
/* A fade over the edge where more tools wait: the bar scrolls. */
.rail.compact.more-after {
  mask-image: linear-gradient(to right, #000 calc(100% - 36px), transparent);
}
.rail.compact.more-before {
  mask-image: linear-gradient(to left, #000 calc(100% - 36px), transparent);
}
.rail.compact.more-before.more-after {
  mask-image: linear-gradient(
    to right,
    transparent,
    #000 36px,
    #000 calc(100% - 36px),
    transparent
  );
}
.rail {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 6px;
  background: var(--surface);
  border-right: 1px solid var(--border);
  overflow-y: auto;
}
.rail :deep(.icon-button) {
  width: 40px;
  height: 38px;
  flex-shrink: 0;
}
.divider {
  height: 1px;
  margin: 4px 6px;
  background: var(--border);
  flex-shrink: 0;
}
</style>
