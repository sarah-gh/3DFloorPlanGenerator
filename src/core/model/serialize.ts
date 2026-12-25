import { SCHEMA_VERSION } from './factory'
import type { Project } from './types'

export class ProjectFormatError extends Error {
  override name = 'ProjectFormatError'
}

export function serializeProject(project: Project): string {
  return JSON.stringify(project, null, 2)
}

/**
 * Reads a project file. Older schema versions are migrated here, one version at a time,
 * when the schema changes.
 */
export function parseProject(text: string): Project {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ProjectFormatError('The file is not valid JSON.')
  }
  if (!isRecord(data) || typeof data.schemaVersion !== 'number') {
    throw new ProjectFormatError('The file is not a house project.')
  }
  if (data.schemaVersion > SCHEMA_VERSION) {
    throw new ProjectFormatError('The project was saved by a newer version of the app.')
  }
  if (!Array.isArray(data.levelOrder) || !isRecord(data.levels) || !isRecord(data.settings)) {
    throw new ProjectFormatError('The project file is incomplete.')
  }
  for (const id of data.levelOrder) {
    if (typeof id !== 'string' || !isRecord(data.levels[id])) {
      throw new ProjectFormatError('The project file references a missing level.')
    }
  }
  return data as unknown as Project
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
