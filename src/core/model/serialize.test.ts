import { describe, expect, it } from 'vitest'
import { createProject } from './factory'
import { ProjectFormatError, parseProject, serializeProject } from './serialize'

describe('project files', () => {
  it('starts a new house with a gable roof that follows the walls', () => {
    const project = createProject()
    const roofs = Object.values(project.levels[project.levelOrder[0]!]!.roofs)
    expect(roofs.map((r) => [r.kind, r.outline.length])).toEqual([['gable', 0]])
  })

  it('round-trips a project', () => {
    const project = createProject('Test')
    expect(parseProject(serializeProject(project))).toEqual(project)
  })

  it('adds stairs and outdoor areas to version 1 files', () => {
    const project = createProject('Old')
    const old = JSON.parse(serializeProject(project))
    old.schemaVersion = 1
    for (const level of Object.values(old.levels) as Record<string, unknown>[]) {
      delete level.stairs
      delete level.areas
    }
    expect(parseProject(JSON.stringify(old))).toEqual(project)
  })

  it.each([
    ['not json', '{'],
    ['not a project', '{"hello": 1}'],
    ['newer version', '{"schemaVersion": 999}'],
    ['missing level', '{"schemaVersion":1,"levelOrder":["x"],"levels":{},"settings":{}}'],
  ])('rejects %s', (_, text) => {
    expect(() => parseProject(text)).toThrow(ProjectFormatError)
  })
})
