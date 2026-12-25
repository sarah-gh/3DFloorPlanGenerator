import { defineStore } from 'pinia'
import { computed } from 'vue'
import { deriveRooms } from '@/core/plan/rooms'
import { computeWallOutlines } from '@/core/plan/wallOutline'
import { wallSideRooms } from '@/core/plan/wallSides'
import type { Level } from '@/core/model/types'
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

  return { level, rooms, outlines, sides }
})
