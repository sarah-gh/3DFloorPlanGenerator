// Legacy model registry used by the old editor until the new catalog (src/features/catalog) replaces it.
// Models are served as static files from public/assets/models/<category>/.

const modelUrl = (relativePath) => `/assets/models/${relativePath}`

const entry = (name, path) => ({ name, file: path ? modelUrl(path) : '', scale: 1, yOffset: 0 })
const boxEntry = entry('Default (Box)')

export const doorModelsFallback = [
  boxEntry,
  entry('Door', 'doors/door.glb'),
  entry('Door With Frame', 'doors/door_with_frame.glb')
]

export const windowModelsFallback = [
  boxEntry,
  entry('Glass Window', 'windows/glass_window.glb'),
  entry('Window', 'windows/window.glb'),
  entry('Window (Alt)', 'windows/window_alt.glb')
]

export const bedModelsFallback = [
  boxEntry,
  entry('Bed 1', 'beds/bed1.glb'),
  entry('Bed 2', 'beds/bed2.glb'),
  entry('Bed 3', 'beds/bed3.glb')
]

export const tableModelsFallback = [
  boxEntry,
  entry('Table 1', 'tables/table1.glb'),
  entry('Table 2', 'tables/table2.glb'),
  entry('Table 3', 'tables/table3.glb')
]

export const chairModelsFallback = [
  boxEntry,
  entry('Chair 1', 'chairs/chair1.glb'),
  entry('Chair 2', 'chairs/chair2.glb'),
  entry('Chair 3', 'chairs/chair3.glb')
]

export const sofaModelsFallback = [
  boxEntry,
  entry('Sofa 1', 'sofas/sofa1.glb'),
  entry('Sofa 2', 'sofas/sofa2.glb')
]

export const wardrobeModelsFallback = [
  boxEntry,
  entry('Wardrobe 1', 'wardrobes/wardrobe1.glb'),
  entry('Wardrobe 2', 'wardrobes/wardrobe2.glb'),
  entry('Wardrobe 3', 'wardrobes/wardrobe3.glb')
]

export async function loadModelsIndex(path, fallback) {
  try {
    const res = await fetch(path, { cache: 'no-cache' })
    if (!res.ok) return fallback
    const data = await res.json()
    return Array.isArray(data) ? data : fallback
  } catch {
    return fallback
  }
}
