export interface Gray {
  width: number
  height: number
  data: Uint8ClampedArray
}

export const PROCEDURAL = {
  length: 1024,
  height: 400,
  loopStart: 240,
  period: 640
} as const

const { length: W, height: H, period: P } = PROCEDURAL
const CENTER = H / 2

export function hash(x: number, y: number, seed: number) {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function fade(t: number) {
  return t * t * (3 - 2 * t)
}

export function noise(
  x: number,
  y: number,
  cx: number,
  cy: number,
  seed: number,
  period = 0
) {
  const fx = x / cx
  const fy = y / cy
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = fade(fx - ix)
  const ty = fade(fy - iy)
  const cells = period ? period / cx : 0
  const wrap = (i: number) => (cells ? ((i % cells) + cells) % cells : i)
  const a = hash(wrap(ix), iy, seed)
  const b = hash(wrap(ix + 1), iy, seed)
  const c = hash(wrap(ix), iy + 1, seed)
  const d = hash(wrap(ix + 1), iy + 1, seed)
  return ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty) * 2 - 1
}

export function line(u: number, cell: number, seed: number) {
  return noise(u, 0, cell, 1, seed, P)
}

export function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function gray(width: number, height: number) {
  return { width, height, data: new Uint8ClampedArray(width * height) }
}

export function watercolor(): Gray {
  const out = gray(W, H)
  for (let u = 0; u < W; u++) {
    const top =
      CENTER -
      (150 +
        24 * line(u, 160, 41) +
        9 * line(u, 40, 42) +
        2.5 * line(u, 10, 43))
    const bottom =
      CENTER +
      (150 +
        24 * line(u, 160, 44) +
        9 * line(u, 40, 45) +
        2.5 * line(u, 10, 46))
    const pooling = 0.6 + 0.4 * line(u, 80, 48)
    for (let v = 0; v < H; v++) {
      const across = Math.min(1, Math.abs(v - CENTER) / 170)
      const start =
        30 +
        130 * (1 - Math.sqrt(1 - across * across)) +
        12 * noise(v, 0, 40, 1, 47) +
        3 * noise(v, 0, 8, 1, 49)
      const d = Math.min(v - top, bottom - v, u - start)
      const cover = clamp01(d / 1.3 + 0.5)
      let density =
        0.64 +
        0.16 * noise(u, v, 160, 120, 51, P) +
        0.08 * noise(u, v, 64, 40, 52, P) +
        0.04 * noise(u, v, 16, 16, 56, P)
      const bloom =
        noise(u, v, 40, 40, 53, P) + 0.3 * noise(u, v, 160, 100, 57, P)
      const edge =
        0.78 + 0.07 * noise(u, v, 8, 8, 54, P) + 0.04 * noise(u, v, 4, 4, 58, P)
      if (bloom > edge) density *= 0.8 + 0.6 * (bloom - edge)
      density += 0.18 * Math.exp(-(((bloom - edge) / 0.014) ** 2))
      density += 0.012 * noise(u, v, 160, 4, 55, P)
      density += 0.38 * pooling * Math.exp(-Math.max(0, d) / 5)
      out.data[v * W + u] = Math.round(clamp01(density) * cover * 255)
    }
  }
  return out
}

export function watercolorTail(): { cap: Gray; rim: Gray } {
  const size = 256
  const cap = gray(size, size)
  const rim = gray(size, size)
  for (let y = 0; y < size; y++) {
    const s = (y / (size - 1)) * 2 - 1
    const round = Math.sqrt(Math.max(0, 1 - (s / 0.84) ** 2))
    const end =
      0.22 +
      0.72 * round +
      0.05 * noise(y, 0, 24, 1, 61) +
      0.02 * noise(y, 0, 6, 1, 62)
    for (let x = 0; x < size; x++) {
      const t = x / (size - 1)
      const i = y * size + x
      const inside = clamp01((end - t) / 0.008 + 0.5)
      cap.data[i] = Math.round(inside * 255)
      rim.data[i] = Math.round(
        Math.exp(-(((end - t) / 0.03) ** 2)) * inside * 0.45 * 255
      )
    }
  }
  return { cap, rim }
}

export function paper(): Gray {
  const size = 256
  const out = gray(size, size)
  const tile = (x: number, y: number, cell: number, seed: number) => {
    const cells = size / cell
    const fx = x / cell
    const fy = y / cell
    const ix = Math.floor(fx)
    const iy = Math.floor(fy)
    const tx = fade(fx - ix)
    const ty = fade(fy - iy)
    const w = (i: number) => ((i % cells) + cells) % cells
    const a = hash(w(ix), w(iy), seed)
    const b = hash(w(ix + 1), w(iy), seed)
    const c = hash(w(ix), w(iy + 1), seed)
    const e = hash(w(ix + 1), w(iy + 1), seed)
    return ((a + (b - a) * tx) * (1 - ty) + (c + (e - c) * tx) * ty) * 2 - 1
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const g =
        0.45 * tile(x, y, 2, 71) +
        0.3 * tile(x, y, 4, 72) +
        0.17 * tile(x, y, 8, 73) +
        0.08 * tile(x, y, 32, 74)
      out.data[y * size + x] = Math.round(clamp01(0.8 + 0.26 * g) * 255)
    }
  }
  return out
}
