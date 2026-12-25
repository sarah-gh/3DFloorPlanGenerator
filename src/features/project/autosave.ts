import { watch } from 'vue'
import { parseProject, serializeProject } from '@/core/model/serialize'
import type { Project } from '@/core/model/types'
import { useProjectStore } from '@/stores/project'
import { showToast } from '@/ui/toast'

const STORAGE_KEY = 'house-designer:autosave'
const DELAY_MS = 600

/** The project saved in this browser, if any and if it is readable. */
export function loadAutosave(): Project | null {
  const text = localStorage.getItem(STORAGE_KEY)
  if (!text) return null
  try {
    return parseProject(text)
  } catch {
    return null
  }
}

/** Saves the open project in this browser a moment after each change. */
export function startAutosave() {
  const store = useProjectStore()
  let timer: ReturnType<typeof setTimeout> | undefined
  let warned = false
  // Also watch `previewing`: committing a preview keeps the same document object, so only
  // the end of the preview says there is something new to save.
  watch(
    () => [store.project, store.previewing] as const,
    ([project]) => {
      clearTimeout(timer)
      // A hover preview is not the user's work yet: save only what is real.
      if (store.previewing) return
      timer = setTimeout(() => {
        try {
          localStorage.setItem(STORAGE_KEY, serializeProject(project))
          warned = false
        } catch {
          // Storage full or unavailable: the project stays open, only the autosave is skipped.
          if (!warned) {
            warned = true
            showToast('Autosave is full. Use Save to keep your work in a file.', 'error', 6000)
          }
        }
      }, DELAY_MS)
    },
  )
}
