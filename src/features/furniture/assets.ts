/** URLs of a catalog item's files, built by tools/blender/build_furniture.py. */
const base = (id: string) => `${import.meta.env.BASE_URL}assets/furniture/${id}`

export const modelUrl = (id: string) => `${base(id)}/model.glb`
/** A 3/4 picture for the catalog. */
export const thumbUrl = (id: string) => `${base(id)}/thumb.png`
/** A top view for the plan, with the item's back at the top of the picture. */
export const planUrl = (id: string) => `${base(id)}/plan.png`
