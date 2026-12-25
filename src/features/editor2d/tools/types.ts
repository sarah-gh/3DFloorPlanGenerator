import type { Ref } from 'vue'
import type { Vec2 } from '@/core/model/types'
import type { SnapKind, SnapGuide } from '@/core/plan/snap'

export interface PlanPointerEvent {
  /** Pointer position in plan coordinates (cm), before snapping. */
  point: Vec2
  button: number
  shift: boolean
  alt: boolean
  ctrl: boolean
}

/** Things a tool draws on top of the plan while it works. All positions in plan units. */
export interface Overlay {
  lines: { from: Vec2; to: Vec2; style: 'preview' | 'guide' | 'measure' }[]
  polygons: { points: Vec2[]; style: 'preview' | 'invalid' | 'marquee' }[]
  labels: { at: Vec2; text: string; style?: 'default' | 'input' }[]
  snap: { point: Vec2; kind: SnapKind } | null
}

export const emptyOverlay = (): Overlay => ({ lines: [], polygons: [], labels: [], snap: null })

export const guideLines = (guides: SnapGuide[]): Overlay['lines'] =>
  guides.map((g) => ({ ...g, style: 'guide' as const }))

export interface PlanTool {
  cursor: string
  overlay: Readonly<Ref<Overlay>>
  /** Short help shown in the status bar. */
  hint: Readonly<Ref<string>>
  onPointerDown(e: PlanPointerEvent): void
  onPointerMove(e: PlanPointerEvent): void
  onPointerUp(e: PlanPointerEvent): void
  onDoubleClick?(e: PlanPointerEvent): void
  /** The pointer left the plan. */
  onPointerLeave?(): void
  /** Returns true when the tool handled the key. */
  onKeyDown?(e: KeyboardEvent): boolean
  /** Abandons whatever the tool is in the middle of. */
  cancel(): void
}
