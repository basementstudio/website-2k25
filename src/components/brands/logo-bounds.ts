import { cacheLife } from "next/cache"

export interface LogoBounds {
  aspectRatio: number
  left: number
  top: number
  right: number
  bottom: number
  inkCoverage: number
}

const RASTER_WIDTH = 800
const VISIBLE_ALPHA = 20
const SVG_BASE_DENSITY = 72

export const REFERENCE_INK_COVERAGE = 0.36

export const fullFrameBounds = (aspectRatio: number): LogoBounds => ({
  aspectRatio,
  left: 0,
  top: 0,
  right: 1,
  bottom: 1,
  inkCoverage: REFERENCE_INK_COVERAGE
})

export async function measureLogoBounds(
  src: string
): Promise<LogoBounds | null> {
  "use cache"
  try {
    const response = await fetch(src)
    if (!response.ok) throw new Error(`${response.status} fetching ${src}`)
    return await findInkBounds(Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    cacheLife("minutes")
    console.error("Could not measure logo bounds", error)
    return null
  }
}

async function findInkBounds(source: Buffer): Promise<LogoBounds | null> {
  const { default: sharp } = await import("sharp")
  const { width: sourceWidth } = await sharp(source).metadata()
  const density = sourceWidth
    ? (SVG_BASE_DENSITY * RASTER_WIDTH) / sourceWidth
    : SVG_BASE_DENSITY

  const { data, info } = await sharp(source, { density })
    .resize({ width: RASTER_WIDTH })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  let left = info.width
  let top = info.height
  let right = -1
  let bottom = -1
  let ink = 0

  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const alpha = data[(y * info.width + x) * info.channels + 3]
      if (alpha <= VISIBLE_ALPHA) continue
      ink += alpha / 255
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }

  if (right < 0) return null

  const inkBoxPixels = (right - left + 1) * (bottom - top + 1)

  return {
    aspectRatio: info.width / info.height,
    left: left / info.width,
    top: top / info.height,
    right: (right + 1) / info.width,
    bottom: (bottom + 1) / info.height,
    inkCoverage: ink / inkBoxPixels
  }
}
