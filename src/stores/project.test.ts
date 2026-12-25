import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { FINISHES } from '@/core/model/defaults'
import { addWall } from '@/core/operations/walls'
import { vec } from '@/core/geometry/vec2'
import { useProjectStore } from './project'

describe('project store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('applies level changes with undo and redo', () => {
    const store = useProjectStore()
    const levelId = store.project.levelOrder[0]!
    const draw = () =>
      store.changeLevel('Draw wall', levelId, (level) => {
        addWall(level, vec(0, 0), vec(300, 0), {
          left: FINISHES.interiorWall,
          right: FINISHES.exteriorWall,
        })
      })

    draw()
    expect(Object.keys(store.project.levels[levelId]!.walls)).toHaveLength(1)
    expect(store.canUndo).toBe(true)
    expect(store.undoLabel).toBe('Draw wall')

    store.undo()
    expect(Object.keys(store.project.levels[levelId]!.walls)).toHaveLength(0)
    expect(store.canRedo).toBe(true)

    store.redo()
    expect(Object.keys(store.project.levels[levelId]!.walls)).toHaveLength(1)
  })
})
