type Canvas = OffscreenCanvas | HTMLCanvasElement
type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

export interface CloudSprite<Image = CanvasImageSource> {
  x: number
  y: number
  width: number
  height: number

  base: Image
  colors: Image[]

  alpha: Image
}

export const BAND = 0.42

const EDGE = 7

const CLOUD_FLOOR = 0.36

const RAMP: [number, number] = [6, 54]

export const DRIFT = 0.01

const EDGE_FADE = 0.035

export function cloudAlpha(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
) {
  const band = Math.round(height * BAND)
  const sky = [
    pixels[(10 * width + (width >> 1)) * 4],
    pixels[(10 * width + (width >> 1)) * 4 + 1],
    pixels[(10 * width + (width >> 1)) * 4 + 2]
  ]
  const distance = new Float32Array(width * band)
  for (let i = 0; i < width * band; i++) {
    const o = i * 4
    distance[i] =
      Math.abs(pixels[o] - sky[0]) +
      Math.abs(pixels[o + 1] - sky[1]) +
      Math.abs(pixels[o + 2] - sky[2])
  }

  const terrain = new Uint8Array(width * band)
  const stack: number[] = []
  for (let x = 0; x < width; x++) {
    const i = (band - 1) * width + x
    if (distance[i] > EDGE) {
      terrain[i] = 1
      stack.push(i)
    }
  }
  while (stack.length > 0) {
    const i = stack.pop() as number
    const x = i % width
    for (const j of [
      i - width,
      i + width,
      x > 0 ? i - 1 : -1,
      x < width - 1 ? i + 1 : -1
    ]) {
      if (j < 0 || j >= width * band || terrain[j] || distance[j] <= EDGE)
        continue
      terrain[j] = 1
      stack.push(j)
    }
  }

  const alpha = new Float32Array(width * band)
  for (let y = 0; y < band; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (terrain[i]) continue
      let nearTerrain = false
      for (let dy = -2; dy <= 2 && !nearTerrain; dy++)
        for (let dx = -2; dx <= 2 && !nearTerrain; dx++) {
          const yy = y + dy
          const xx = x + dx
          if (
            yy >= 0 &&
            yy < band &&
            xx >= 0 &&
            xx < width &&
            terrain[yy * width + xx]
          )
            nearTerrain = true
        }
      if (nearTerrain) continue
      alpha[i] = Math.min(
        1,
        Math.max(0, (distance[i] - RAMP[0]) / (RAMP[1] - RAMP[0]))
      )
    }
  }

  const floor = Math.round(height * CLOUD_FLOOR)
  const seen = new Uint8Array(width * band)
  for (let start = 0; start < width * band; start++) {
    if (seen[start] || alpha[start] <= 0) continue
    const piece: number[] = [start]
    seen[start] = 1
    let deepest = 0
    for (let k = 0; k < piece.length; k++) {
      const i = piece[k]
      const x = i % width
      deepest = Math.max(deepest, (i / width) | 0)
      for (const j of [
        i - width,
        i + width,
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1
      ]) {
        if (j < 0 || j >= width * band || seen[j] || alpha[j] <= 0) continue
        seen[j] = 1
        piece.push(j)
      }
    }
    if (deepest >= floor) for (const i of piece) alpha[i] = 0
  }
  return { alpha, band, sky }
}

export function cloudBoxes(alpha: Float32Array, width: number, band: number) {
  const pad = Math.ceil(width * DRIFT) + 2
  const boxes: { x: number; y: number; width: number; height: number }[] = []
  for (const [from, to] of [
    [0, width >> 1],
    [width >> 1, width]
  ]) {
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -1
    let y1 = -1
    for (let y = 0; y < band; y++)
      for (let x = from; x < to; x++)
        if (alpha[y * width + x] > 0.02) {
          x0 = Math.min(x0, x)
          x1 = Math.max(x1, x)
          y0 = Math.min(y0, y)
          y1 = Math.max(y1, y)
        }
    if (x1 < 0) continue
    const bx = Math.max(0, x0 - pad)
    const by = Math.max(0, y0 - 2)
    boxes.push({
      x: bx,
      y: by,
      width: Math.min(width, x1 + pad + 1) - bx,
      height: Math.min(band, y1 + 3) - by
    })
  }
  return boxes
}

export function crop(
  make: (w: number, h: number) => Canvas,
  source: CanvasImageSource,
  box: { x: number; y: number; width: number; height: number }
) {
  const canvas = make(box.width, box.height)
  const ctx = canvas.getContext("2d") as Context | null
  ctx?.drawImage(
    source,
    box.x,
    box.y,
    box.width,
    box.height,
    0,
    0,
    box.width,
    box.height
  )
  return canvas
}

export function alphaCanvas(
  make: (w: number, h: number) => Canvas,
  alpha: Float32Array,
  width: number,
  box: { x: number; y: number; width: number; height: number }
) {
  const canvas = make(box.width, box.height)
  const ctx = canvas.getContext("2d") as Context | null
  if (!ctx) return canvas
  const image = ctx.createImageData(box.width, box.height)
  const fade = width * EDGE_FADE
  for (let y = 0; y < box.height; y++)
    for (let x = 0; x < box.width; x++) {
      const o = (y * box.width + x) * 4
      const ax = box.x + x
      const edge = Math.min(1, Math.min(ax, width - 1 - ax) / fade)
      image.data[o] = 255
      image.data[o + 1] = 255
      image.data[o + 2] = 255
      image.data[o + 3] = Math.round(
        alpha[(box.y + y) * width + ax] * edge * 255
      )
    }
  ctx.putImageData(image, 0, 0)
  return canvas
}

export function removeClouds(
  ctx: Context,
  alpha: Float32Array,
  width: number,
  band: number
) {
  const image = ctx.getImageData(0, 0, width, band)
  const d = image.data
  const s = (10 * width + (width >> 1)) * 4
  const sky = [d[s], d[s + 1], d[s + 2]]
  for (let i = 0; i < width * band; i++) {
    const a = alpha[i]
    if (a <= 0) continue
    const o = i * 4
    d[o] = d[o] + (sky[0] - d[o]) * a
    d[o + 1] = d[o + 1] + (sky[1] - d[o + 1]) * a
    d[o + 2] = d[o + 2] + (sky[2] - d[o + 2]) * a
  }
  ctx.putImageData(image, 0, 0)
}
