const prefix = 'data:image/jpeg;base64,'

// Some browsers attach an ICC profile even to a fresh sRGB canvas. Keep the
// JPEG image segments and JFIF header. Never parse compressed data as metadata.
// The server still validates the full portrait independently.
export function canvasPortrait(url: string) {
  if (!url.startsWith(prefix)) return ''
  const bytes = atob(url.slice(prefix.length))
  if (!bytes.startsWith('\xff\xd8')) return ''
  let clean = bytes.slice(0, 2)
  for (let at = 2; at + 4 <= bytes.length; ) {
    if (bytes.charCodeAt(at) !== 0xff) return ''
    const marker = bytes.charCodeAt(at + 1)
    const size = (bytes.charCodeAt(at + 2) << 8) | bytes.charCodeAt(at + 3)
    const end = at + 2 + size
    if (size < 2 || end > bytes.length) return ''
    if (marker === 0xda) return prefix + btoa(clean + bytes.slice(at))
    const metadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe
    if (!metadata) clean += bytes.slice(at, end)
    at = end
  }
  return ''
}

export const origin = { zoom: 1, x: 50, y: 50 }

export function crop(image: ImageBitmap, pos: typeof origin) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 640
  const ctx = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' })!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 640, 640)
  const size = Math.min(image.width, image.height) / pos.zoom
  ctx.drawImage(
    image,
    ((image.width - size) * pos.x) / 100,
    ((image.height - size) * pos.y) / 100,
    size,
    size,
    0,
    0,
    640,
    640,
  )
  for (const q of [0.9, 0.82, 0.7, 0.5, 0.32, 0.2]) {
    const data = canvas.toDataURL('image/jpeg', q)
    if (data.length <= 138000) return canvasPortrait(data)
  }
  return ''
}
