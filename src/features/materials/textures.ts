import type { MaterialDef } from '@/core/materials/catalog'

export type TextureMap = 'color' | 'normal' | 'arm'

/** URL of one map of a material's texture, or null for untextured materials. */
export function textureUrl(material: MaterialDef, map: TextureMap): string | null {
  if (!material.texture) return null
  return `${import.meta.env.BASE_URL}assets/textures/${material.texture.path}/${map}.jpg`
}
