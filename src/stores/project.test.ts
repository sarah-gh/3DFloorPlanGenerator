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

  it('shows a preview without recording it, and keeps it as one step on commit', () => {
    const store = useProjectStore()
    const rename = (name: string) => (d: { name: string }) => void (d.name = name)

    store.preview('Paint', rename('A'))
    store.preview('Paint', rename('B'))
    expect(store.project.name).toBe('B')
    expect(store.canUndo).toBe(false)
    store.clearPreview()
    expect(store.project.name).toBe('Untitled House')

    store.preview('Paint', rename('C'))
    store.commitPreview()
    expect(store.project.name).toBe('C')
    expect(store.undoLabel).toBe('Paint')
    store.undo()
    expect(store.project.name).toBe('Untitled House')
  })

  it('drops an open preview before any other change or undo', () => {
    const store = useProjectStore()
    store.change('Rename', (d) => void (d.name = 'Kept'))
    store.preview('Paint', (d) => void (d.name = 'Preview'))
    store.undo()
    expect(store.project.name).toBe('Untitled House')
    store.redo()
    store.preview('Paint', (d) => void (d.name = 'Preview'))
    store.change('Other', (d) => void (d.settings.units = 'imperial'))
    expect(store.project.name).toBe('Kept')
    expect(store.previewing).toBe(false)
  })
})
