/** URLs of a catalog item's files, built by tools/blender/build_furniture.py. Rugs are drawn
 * by the app (see rugPicture.ts) and have no files. */
import { footprintSize } from '@/core/furniture/catalog'
import { getRugPreset, rugStyle } from '@/core/furniture/rugs'
import type { FurnitureItem } from '@/core/model/types'
import { rugPlanUrl, rugThumbUrl } from './rugPicture'

const base = (id: string) => `${import.meta.env.BASE_URL}assets/furniture/${id}`

export const modelUrl = (id: string) => `${base(id)}/model.glb`
/** A 3/4 picture for the catalog. */
export const thumbUrl = (id: string) =>
  getRugPreset(id) ? rugThumbUrl(id) : `${base(id)}/thumb.png`
/** A top view for the plan, with the item's back at the top of the picture. */
export const planUrl = (id: string) => `${base(id)}/plan.png`

/** The top view of one placed item: a rug's own picture, or its catalog item's. */
export function itemPlanUrl(
  item: Pick<FurnitureItem, 'catalogId' | 'size' | 'pattern' | 'color' | 'accent' | 'round'>,
): string {
  const style = rugStyle(item)
  if (!style) return planUrl(item.catalogId)
  const { width, depth } = footprintSize(item.catalogId, item.size)
  return rugPlanUrl(style, width, depth)
}
