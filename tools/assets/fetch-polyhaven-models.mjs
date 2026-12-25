/**
 * Downloads the Poly Haven models listed in furniture.json (glTF, 1k textures) into
 * tools/assets/cache/models/<polyhaven id>/, plus each model's info (name, authors).
 * The cache is not committed; tools/blender/build_furniture.py turns it into the catalog.
 *
 * Poly Haven assets are CC0: https://polyhaven.com/license
 *
 * Usage: node tools/assets/fetch-polyhaven-models.mjs
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const cacheDir = path.join(here, 'cache/models')
const { items } = JSON.parse(await fs.readFile(path.join(here, 'furniture.json'), 'utf8'))
const API = 'https://api.polyhaven.com'
const RESOLUTION = '1k'

const get = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'house-designer-asset-script' } })
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return res
}
const exists = (p) =>
  fs.access(p).then(
    () => true,
    () => false,
  )

for (const item of items.filter((i) => i.polyhaven)) {
  const id = item.polyhaven
  const dir = path.join(cacheDir, id)
  if (await exists(path.join(dir, 'info.json'))) continue
  const [info, files] = await Promise.all([
    get(`${API}/info/${id}`).then((r) => r.json()),
    get(`${API}/files/${id}`).then((r) => r.json()),
  ])
  const gltf = files.gltf?.[RESOLUTION]?.gltf
  if (!gltf) throw new Error(`${id}: no glTF at ${RESOLUTION}`)
  await fs.mkdir(dir, { recursive: true })
  const entries = [[path.basename(new URL(gltf.url).pathname), gltf.url]]
  for (const [rel, file] of Object.entries(gltf.include)) entries.push([rel, file.url])
  for (const [rel, url] of entries) {
    const target = path.join(dir, rel)
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, Buffer.from(await (await get(url)).arrayBuffer()))
  }
  await fs.writeFile(
    path.join(dir, 'info.json'),
    JSON.stringify(
      {
        id,
        name: info.name,
        authors: Object.keys(info.authors),
        source: `https://polyhaven.com/a/${id}`,
        license: 'CC0-1.0',
        gltf: entries[0][0],
      },
      null,
      2,
    ),
  )
  console.log(`${id}: ok`)
}
console.log('done')
