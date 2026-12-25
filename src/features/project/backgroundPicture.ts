/** Longest side, in pixels, a background picture is shrunk to before it is stored. */
const MAX_SIDE = 2000
const JPEG_QUALITY = 0.85

export interface Picture {
  dataUrl: string
  width: number
  height: number
}

/**
 * Lets the user pick an image and returns it shrunk to at most MAX_SIDE pixels, as JPEG,
 * so it fits in the project file and the browser autosave. Resolves null if they cancel.
 */
export function pickBackgroundPicture(): Promise<Picture | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return resolve(null)
      try {
        resolve(await shrink(file))
      } catch (error) {
        reject(error)
      }
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}

async function shrink(file: Blob): Promise<Picture> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This file could not be read as an image.')
  })
  const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * ratio)
  const height = Math.round(bitmap.height * ratio)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  // JPEG has no transparency: put transparent parts on white, like paper.
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, width, height)
  g.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return { dataUrl: canvas.toDataURL('image/jpeg', JPEG_QUALITY), width, height }
}
