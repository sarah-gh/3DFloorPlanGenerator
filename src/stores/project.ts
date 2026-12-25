import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import type { Draft } from 'immer'
import { History } from '@/core/history/history'
import { createProject } from '@/core/model/factory'
import type { Id, Level, Project } from '@/core/model/types'

/**
 * The open project and its undo history.
 *
 * The project is immutable: read it from `project`, and change it only through `change`
 * (or `begin` / `commit` for gestures). Components never mutate it directly.
 */
export const useProjectStore = defineStore('project', () => {
  const history = new History<Project>(createProject())
  const project = shallowRef<Project>(history.state)
  /** Bumped after every change so that history flags (canUndo, labels) recompute. */
  const revision = shallowRef(0)

  const sync = () => {
    project.value = history.state
    revision.value++
  }

  const levels = computed<Level[]>(() =>
    project.value.levelOrder.map((id) => project.value.levels[id]!),
  )

  /** A computed value read from `history`, recomputed after every change. */
  const fromHistory = <T>(read: () => T) =>
    computed(() => {
      void revision.value
      return read()
    })

  const canUndo = fromHistory(() => history.canUndo)
  const canRedo = fromHistory(() => history.canRedo)
  const undoLabel = fromHistory(() => history.undoLabel)
  const redoLabel = fromHistory(() => history.redoLabel)

  /**
   * A preview is a change shown only while the pointer hovers (painting shows the paint
   * before the click). It is an open transaction that `commitPreview` keeps as one undo
   * step; any other change, undo or redo drops it first, so it never leaks into history.
   */
  const previewing = shallowRef(false)

  function preview(label: string, recipe: (draft: Draft<Project>) => void) {
    clearPreview()
    history.begin(label)
    previewing.value = true
    history.apply(label, recipe)
    sync()
  }

  function clearPreview() {
    if (!previewing.value) return
    previewing.value = false
    history.cancel()
    sync()
  }

  function commitPreview() {
    if (!previewing.value) return
    previewing.value = false
    history.commit()
    sync()
  }

  /** Changes the project as one undo step (or as part of the open transaction). */
  function change(label: string, recipe: (draft: Draft<Project>) => void): boolean {
    clearPreview()
    const changed = history.apply(label, recipe)
    if (changed) sync()
    return changed
  }

  /** Changes one level of the project. */
  function changeLevel(label: string, levelId: Id, recipe: (level: Draft<Level>) => void): boolean {
    return change(label, (draft) => {
      const level = draft.levels[levelId]
      if (!level) throw new Error(`Level ${levelId} not found`)
      recipe(level)
    })
  }

  function begin(label: string) {
    clearPreview()
    history.begin(label)
  }

  function commit() {
    history.commit()
    sync()
  }

  function cancel() {
    history.cancel()
    sync()
  }

  function undo() {
    clearPreview()
    if (history.undo()) sync()
  }

  function redo() {
    clearPreview()
    if (history.redo()) sync()
  }

  /** Opens a project, replacing the current one and clearing undo history. */
  function open(next: Project) {
    previewing.value = false
    history.reset(next)
    sync()
  }

  return {
    project,
    levels,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    change,
    changeLevel,
    begin,
    commit,
    cancel,
    undo,
    redo,
    open,
    previewing,
    preview,
    clearPreview,
    commitPreview,
  }
})
