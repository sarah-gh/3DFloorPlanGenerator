import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer'

enablePatches()

export interface HistoryEntry {
  label: string
  patches: Patch[]
  inversePatches: Patch[]
}

export interface HistoryOptions {
  /** Maximum number of undo steps kept. */
  limit?: number
}

/**
 * Undo/redo for an immutable document.
 *
 * Every change is an Immer recipe. The document is never mutated in place: each change
 * produces a new frozen state, and the patches between states are kept for undo and redo.
 *
 * A transaction groups many changes into one undo step, for gestures such as dragging,
 * where the document changes on every mouse move but the user expects one undo.
 */
export class History<T extends object> {
  private current: T
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []
  private pending: HistoryEntry | null = null
  private readonly limit: number

  constructor(initial: T, options: HistoryOptions = {}) {
    this.current = initial
    this.limit = options.limit ?? 200
  }

  get state(): T {
    return this.current
  }

  get canUndo(): boolean {
    return this.pending === null && this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.pending === null && this.redoStack.length > 0
  }

  get inTransaction(): boolean {
    return this.pending !== null
  }

  get undoLabel(): string | null {
    return this.undoStack.at(-1)?.label ?? null
  }

  get redoLabel(): string | null {
    return this.redoStack.at(-1)?.label ?? null
  }

  /** Applies a change. Returns false when the recipe changed nothing. */
  apply(label: string, recipe: (draft: Draft<T>) => void): boolean {
    const [next, patches, inversePatches] = produceWithPatches(this.current, recipe)
    if (patches.length === 0) return false
    this.current = next as T

    if (this.pending) {
      this.pending.patches.push(...patches)
      this.pending.inversePatches.unshift(...inversePatches)
    } else {
      this.push({ label, patches, inversePatches })
    }
    return true
  }

  /** Starts grouping changes into one undo step. */
  begin(label: string): void {
    if (this.pending) throw new Error(`Transaction "${this.pending.label}" is already open`)
    this.pending = { label, patches: [], inversePatches: [] }
  }

  /** Ends the transaction and records it as one undo step (if anything changed). */
  commit(): void {
    const entry = this.pending
    if (!entry) return
    this.pending = null
    if (entry.patches.length > 0) this.push(entry)
  }

  /** Ends the transaction and reverts every change made in it. */
  cancel(): void {
    const entry = this.pending
    if (!entry) return
    this.pending = null
    if (entry.inversePatches.length > 0) {
      this.current = applyPatches(this.current, entry.inversePatches)
    }
  }

  undo(): boolean {
    if (!this.canUndo) return false
    const entry = this.undoStack.pop()!
    this.current = applyPatches(this.current, entry.inversePatches)
    this.redoStack.push(entry)
    return true
  }

  redo(): boolean {
    if (!this.canRedo) return false
    const entry = this.redoStack.pop()!
    this.current = applyPatches(this.current, entry.patches)
    this.undoStack.push(entry)
    return true
  }

  /** Replaces the document (e.g. when opening a project) and clears all history. */
  reset(state: T): void {
    this.current = state
    this.undoStack = []
    this.redoStack = []
    this.pending = null
  }

  private push(entry: HistoryEntry): void {
    this.undoStack.push(entry)
    if (this.undoStack.length > this.limit) this.undoStack.shift()
    this.redoStack = []
  }
}
