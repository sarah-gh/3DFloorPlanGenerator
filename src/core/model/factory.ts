import { DEFAULTS, FINISHES } from './defaults'
import type { Id, Level, Project, SurfaceFinish } from './types'

export const SCHEMA_VERSION = 2

export function createId(prefix: string): Id {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
}

export const copyFinish = (finish: SurfaceFinish): SurfaceFinish => ({ ...finish })

export function createLevel(name: string, elevation = 0): Level {
  return {
    id: createId('level'),
    name,
    elevation,
    wallHeight: DEFAULTS.wallHeight,
    nodes: {},
    walls: {},
    openings: {},
    rooms: {},
    furniture: {},
    roofs: {},
    stairs: {},
    areas: {},
  }
}

export function createProject(name = 'Untitled House'): Project {
  const ground = createLevel('Ground Floor')
  // A new house starts with a gable roof that follows its walls, so drawing rooms gives a
  // finished-looking house in 3D. The Roof section of the inspector can change or remove it.
  const roofId = createId('roof')
  ground.roofs[roofId] = {
    id: roofId,
    kind: 'gable',
    outline: [],
    pitch: DEFAULTS.roof.pitch,
    overhang: DEFAULTS.roof.overhang,
    thickness: DEFAULTS.roof.thickness,
    direction: 0,
    finish: copyFinish(FINISHES.roof),
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    id: createId('project'),
    name,
    settings: {
      units: 'metric',
      defaultWallThickness: DEFAULTS.exteriorWallThickness,
      exteriorFinish: copyFinish(FINISHES.exteriorWall),
      interiorFinish: copyFinish(FINISHES.interiorWall),
    },
    levelOrder: [ground.id],
    levels: { [ground.id]: ground },
    background: null,
  }
}
