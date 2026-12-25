import type { BuildTool } from '@/stores/editor'
import type { ToolContext } from './context'
import { createCalibrateTool } from './calibrateTool'
import { createFurnitureTool } from './furnitureTool'
import { createStairTool } from './stairTool'
import { createAreaTool } from './areaTool'
import { createMeasureTool } from './measureTool'
import { createOpeningTool } from './openingTool'
import { createPaintTool } from './paintTool'
import { createRoomTool } from './roomTool'
import { createSelectTool } from './selectTool'
import type { PlanTool } from './types'
import { createWallTool } from './wallTool'

export function createTools(ctx: ToolContext): Record<BuildTool, PlanTool> {
  return {
    select: createSelectTool(ctx),
    wall: createWallTool(ctx),
    room: createRoomTool(ctx),
    door: createOpeningTool(ctx, 'door'),
    window: createOpeningTool(ctx, 'window'),
    arch: createOpeningTool(ctx, 'arch'),
    measure: createMeasureTool(ctx),
    calibrate: createCalibrateTool(ctx),
    paint: createPaintTool(ctx),
    furniture: createFurnitureTool(ctx),
    fence: createWallTool(ctx, 'fence'),
    stairs: createStairTool(ctx),
    area: createAreaTool(ctx),
  }
}
