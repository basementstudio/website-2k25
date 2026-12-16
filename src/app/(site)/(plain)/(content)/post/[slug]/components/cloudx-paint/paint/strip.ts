import { ASSETS } from "./assets"

let strip: Promise<ImageBitmap> | null = null

export function loadBrushStrip() {
  strip ??= fetch(`${ASSETS}/brush-strip.webp`)
    .then((response) => {
      if (!response.ok) throw new Error(`${response.status} brush strip`)
      return response.blob()
    })
    .then((blob) => createImageBitmap(blob))
  strip.catch(() => {
    strip = null
  })
  return strip
}
