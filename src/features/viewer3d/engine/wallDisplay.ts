/**
 * Which walls are shown cut down, as in life-simulation build modes:
 * - up: every wall at full height (the roof can show)
 * - cutaway: walls between the camera and the rooms are cut down, the rest stay up
 * - down: every wall cut down
 */
import type { Vec2 } from '@/core/model/types'
import type { WallDisplay } from '@/stores/editor'
import type { HouseModel, WallEntry } from '../build/buildHouse'

/** Whether a wall blocks the view of the building's inside from the camera. */
export function blocksView(wall: WallEntry, camera: Vec2, center: Vec2): boolean {
  const toCamera = { x: camera.x - wall.center.x, y: camera.y - wall.center.y }
  const len = Math.hypot(toCamera.x, toCamera.y) || 1
  const view = { x: toCamera.x / len, y: toCamera.y / len }
  if (wall.outward) {
    // An outside wall blocks the view when its outside faces the camera.
    return wall.outward.x * view.x + wall.outward.y * view.y > 0.15
  }
  // An inside wall blocks the view when it stands between the camera and the middle of the
  // building and faces the camera more than sideways.
  const fromCenter = { x: wall.center.x - center.x, y: wall.center.y - center.y }
  const camDir = { x: camera.x - center.x, y: camera.y - center.y }
  const camLen = Math.hypot(camDir.x, camDir.y) || 1
  const ahead = (fromCenter.x * camDir.x + fromCenter.y * camDir.y) / camLen
  const facing = Math.abs(wall.normal.x * view.x + wall.normal.y * view.y)
  return ahead > 0 && facing > 0.35
}

export interface DisplayState {
  mode: WallDisplay
  showRoof: boolean
  /** Camera position in plan coordinates (cm). */
  camera: Vec2
}

export function applyWallDisplay(model: HouseModel, state: DisplayState): void {
  for (const wall of model.walls) {
    const cut =
      state.mode === 'down' ||
      (state.mode === 'cutaway' && blocksView(wall, state.camera, model.center))
    wall.full.visible = !cut
    wall.cut.visible = cut
    for (const o of wall.openings) o.visible = !cut
  }
  const roofVisible = state.mode === 'up' && state.showRoof
  for (const r of model.roofs) r.visible = roofVisible
  for (const c of model.ceilings) c.visible = state.mode === 'up'
}
