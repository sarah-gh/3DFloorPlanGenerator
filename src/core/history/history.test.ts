import { describe, expect, it } from 'vitest'
import { History } from './history'

interface Doc {
  count: number
  items: string[]
}

const make = () => new History<Doc>({ count: 0, items: [] })

describe('History', () => {
  it('undoes and redoes changes', () => {
    const h = make()
    h.apply('inc', (d) => void (d.count += 1))
    h.apply('add', (d) => void d.items.push('a'))
    expect(h.state).toEqual({ count: 1, items: ['a'] })

    h.undo()
    expect(h.state).toEqual({ count: 1, items: [] })
    h.undo()
    expect(h.state).toEqual({ count: 0, items: [] })
    expect(h.canUndo).toBe(false)

    h.redo()
    h.redo()
    expect(h.state).toEqual({ count: 1, items: ['a'] })
  })

  it('does not record changes that change nothing', () => {
    const h = make()
    expect(h.apply('noop', () => {})).toBe(false)
    expect(h.canUndo).toBe(false)
  })

  it('clears redo after a new change', () => {
    const h = make()
    h.apply('inc', (d) => void (d.count += 1))
    h.undo()
    h.apply('inc2', (d) => void (d.count += 2))
    expect(h.canRedo).toBe(false)
  })

  it('keeps old states unchanged (immutable)', () => {
    const h = make()
    const before = h.state
    h.apply('add', (d) => void d.items.push('a'))
    expect(before.items).toEqual([])
    expect(Object.isFrozen(h.state)).toBe(true)
  })

  it('groups a transaction into one undo step', () => {
    const h = make()
    h.begin('drag')
    for (let i = 0; i < 5; i++) h.apply('move', (d) => void (d.count += 1))
    h.commit()
    expect(h.state.count).toBe(5)
    expect(h.undoLabel).toBe('drag')
    h.undo()
    expect(h.state.count).toBe(0)
  })

  it('reverts a cancelled transaction', () => {
    const h = make()
    h.apply('first', (d) => void d.items.push('keep'))
    h.begin('drag')
    h.apply('move', (d) => void (d.count += 3))
    h.apply('move', (d) => void d.items.push('drop'))
    h.cancel()
    expect(h.state).toEqual({ count: 0, items: ['keep'] })
    expect(h.undoLabel).toBe('first')
  })

  it('respects the undo limit', () => {
    const h = new History<Doc>({ count: 0, items: [] }, { limit: 3 })
    for (let i = 0; i < 5; i++) h.apply('inc', (d) => void (d.count += 1))
    let steps = 0
    while (h.undo()) steps++
    expect(steps).toBe(3)
    expect(h.state.count).toBe(2)
  })
})
