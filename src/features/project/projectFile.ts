import { parseProject, serializeProject } from '@/core/model/serialize'
import type { Project } from '@/core/model/types'

export const FILE_EXTENSION = '.house.json'

const fileName = (project: Project) =>
  `${project.name.replace(/[^\w\- ]+/g, '').trim() || 'house'}${FILE_EXTENSION}`

/** Downloads the project as a file. */
export function downloadProject(project: Project) {
  const blob = new Blob([serializeProject(project)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName(project)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Lets the user pick a project file. Resolves null if they cancel. Throws on a bad file. */
export function pickProjectFile(): Promise<Project | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = `${FILE_EXTENSION},.json,application/json`
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return resolve(null)
      try {
        resolve(parseProject(await file.text()))
      } catch (error) {
        reject(error)
      }
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}
