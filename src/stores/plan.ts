import { defineStore } from 'pinia'
import { computed } from 'vue'
import { deriveRooms } from '@/core/plan/rooms'
import { computeWallOutlines } from '@/core/plan/wallOutline'
import { wallSideRooms } from '@/core/plan/wallSides'
import type { Level } from '@/core/model/types'
import { levelBelow, storeyHeight } from '@/core/operations/levels'
import { useEditorStore } from './editor'
import { useProjectStore } from './project'

/** Geometry derived from the active level: rooms, wall outlines, which room is on each face. */
export const usePlanStore = defineStore('plan', () => {
  const project = useProjectStore()
  const editor = useEditorStore()

  const level = computed<Level>(() => project.project.levels[editor.activeLevelId]!)
  const rooms = computed(() => deriveRooms(level.value))
  const outlines = computed(() => computeWallOutlines(level.value))
  const sides = computed(() => wallSideRooms(level.value, rooms.value))
  /** The level under the active one, shown faintly in the plan for reference. */
  const below = computed(() => levelBelow(project.project, editor.activeLevelId))
  const belowOutlines = computed(() => (below.value ? computeWallOutlines(below.value) : null))
  /** Height the active level's stairs climb. */
  const rise = computed(() => storeyHeight(project.project, editor.activeLevelId))

  return { level, rooms, outlines, sides, below, belowOutlines, rise }
})
