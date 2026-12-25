/**
 * Downloads the Poly Haven textures listed in polyhaven-textures.json into
 * public/assets/textures/polyhaven/<id>/ as color.jpg, normal.jpg (OpenGL) and arm.jpg
 * (ambient occlusion, roughness, metalness), and writes a credits file next to them.
 *
 * Poly Haven assets are CC0: https://polyhaven.com/license
 *
 * Usage: node tools/assets/fetch-polyhaven.mjs [--force]
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const outDir = path.join(root, 'public/assets/textures/polyhaven')
const config = JSON.parse(await fs.readFile(path.join(here, 'polyhaven-textures.json'), 'utf8'))
const force = process.argv.includes('--force')
const API = 'https://api.polyhaven.com'
const MAPS = { Diffuse: 'color.jpg', nor_gl: 'normal.jpg', arm: 'arm.jpg' }

const getJson = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'house-designer-asset-script' } })
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return res.json()
}

const exists = (p) =>
  fs.access(p).then(
    () => true,
    () => false,
  )

const credits = []
for (const id of config.textures) {
  const [info, files] = await Promise.all([
    getJson(`${API}/info/${id}`),
    getJson(`${API}/files/${id}`),
  ])
  const dir = path.join(outDir, id)
  await fs.mkdir(dir, { recursive: true })
  for (const [map, name] of Object.entries(MAPS)) {
    const target = path.join(dir, name)
    if (!force && (await exists(target))) continue
    const file = files[map]?.[config.resolution]?.jpg
    if (!file) throw new Error(`${id}: no ${map} map at ${config.resolution}`)
    const res = await fetch(file.url)
    if (!res.ok) throw new Error(`${file.url}: ${res.status}`)
    await fs.writeFile(target, Buffer.from(await res.arrayBuffer()))
  }
  credits.push({
    id,
    name: info.name,
    authors: Object.keys(info.authors),
    /** Real-world size of one texture tile, in centimeters. */
    sizeCm: info.dimensions ? info.dimensions.map((mm) => Math.round(mm / 10)) : null,
    source: `https://polyhaven.com/a/${id}`,
    license: 'CC0-1.0',
  })
  console.log(`${id}: ok`)
}
await fs.writeFile(path.join(outDir, 'credits.json'), JSON.stringify(credits, null, 2) + '\n')
console.log(`Wrote ${credits.length} textures to ${path.relative(root, outDir)}`)
