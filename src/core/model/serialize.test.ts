import { describe, expect, it } from 'vitest'
import { createProject } from './factory'
import { ProjectFormatError, parseProject, serializeProject } from './serialize'

describe('project files', () => {
  it('round-trips a project', () => {
    const project = createProject('Test')
    expect(parseProject(serializeProject(project))).toEqual(project)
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
