import {
  clamp01,
  fade,
  type Gray,
  gray,
  hash,
  line,
  noise,
  PROCEDURAL
} from "./textures"

const { length: W, height: H, period: P } = PROCEDURAL
const CENTER = H / 2

function smoothstep(a: number, b: number, v: number) {
  return fade(clamp01((v - a) / (b - a)))
}

export interface PastelShape {
  density: number
  drift: number

  drag: number

  width: number

  edge: number
  ragged: number

  crumb: number

  tilt: number

  tip: number

  crumble: number
  endSpread: number

  seed: number
}

export interface CharcoalShape {
  density: number
  drift: number

  streaks: number

  width: number
  softness: number

  halo: number
  haloRadius: number

  dust: number
  dustSize: number

  fade: number
  endSpread: number
  seed: number
}

export interface PaperShape {
  kind: "cold-press" | "rough" | "laid" | "smooth"

  contrast: number
  level: number
  curve: number
  seed: number
}

export function pastel(o: PastelShape): Gray {
  const out = gray(W, H)
  const s = o.seed * 101
  for (let u = 0; u < W; u++) {
    const top =
      CENTER -
      (o.width +
        6 * line(u, 160, 101 + s) +
        3 * line(u, 40, 102 + s) +
        1.5 * line(u, 10, 103 + s))
    const bottom =
      CENTER +
      (o.width +
        6 * line(u, 160, 104 + s) +
        3 * line(u, 40, 105 + s) +
        1.5 * line(u, 10, 106 + s))
    const press =
      o.density + o.drift * (line(u, 320, 107 + s) + 0.5 * line(u, 80, 108 + s))
    for (let v = 0; v < H; v++) {
      const across = Math.min(1, Math.abs(v - CENTER + 10) / (o.width + 8))
      const start =
        28 +
        o.tip * (1 - Math.sqrt(1 - across * across)) +
        6 * noise(v, 0, 12, 1, 109 + s)
      const dEdge = Math.min(v - top, bottom - v)
      const d = Math.min(dEdge, u - start)
      let c = smoothstep(-1.2, 1.6, d)

      const band = v > CENTER ? o.edge * o.tilt : o.edge
      if (d < band && o.ragged > 0) {
        const grain =
          noise(u, v, o.crumb, o.crumb, 110 + s, P) * 0.7 +
          noise(u, v, o.crumb / 2, o.crumb / 2, 111 + s, P) * 0.3
        c *= smoothstep(
          -0.15,
          0.35,
          grain + 0.9 * (d / band) - 0.35 * o.ragged * 1.1
        )
      }
      const drag = o.drag * noise(u, v, 160, 2, 112 + s, P)
      out.data[v * W + u] = Math.round(clamp01(press + drag) * c * 255)
    }
  }
  return out
}

export function pastelTail(o: PastelShape): Gray {
  const size = 256
  const out = gray(size, size)
  const s = o.seed * 101
  for (let y = 0; y < size; y++) {
    const across = Math.abs((y / (size - 1)) * 2 - 1)
    const end =
      0.3 +
      0.55 * Math.sqrt(Math.max(0, 1 - (across / 0.66) ** 2)) +
      o.endSpread * noise(y, 0, 6, 1, 122 + s)
    for (let x = 0; x < size; x++) {
      const t = x / (size - 1)
      let v = smoothstep(end + 0.02, end - 0.02, t)
      const crumble = smoothstep(end - 0.25, end, t)
      if (hash(x, y, 123 + s) < crumble * o.crumble) v *= 0.15
      out.data[y * size + x] = Math.round(v * 255)
    }
  }
  return out
}

export function charcoal(o: CharcoalShape): Gray {
  const out = gray(W, H)
  const s = o.seed * 101
  for (let u = 0; u < W; u++) {
    const half = o.width + 10 * line(u, 160, 131 + s) + 4 * line(u, 40, 132 + s)
    const middle = CENTER + 6 * line(u, 320, 133 + s)
    const press =
      o.density + o.drift * (line(u, 320, 134 + s) + 0.4 * line(u, 64, 135 + s))
    for (let v = 0; v < H; v++) {
      const across = Math.abs(v - middle)
      const start =
        22 + 30 * (across / half) ** 2 + 6 * noise(v, 0, 16, 1, 136 + s)
      const core =
        smoothstep(half + o.softness, half - o.softness, across) *
        smoothstep(start - 8, start + 30, u)
      const reach = half + o.haloRadius
      const halo =
        o.halo *
        smoothstep(reach, half, across) *
        smoothstep(start - 30, start + 10, u)
      const streak =
        o.streaks *
        (noise(u, v, 240, 2.5, 137 + s, P) +
          0.5 * noise(u, v, 60, 1.2, 138 + s, P))
      let value = Math.max(
        core * (press + streak),
        halo * (0.8 + 0.4 * noise(u, v, 30, 20, 139 + s, P))
      )

      if (o.dust > 0 && across > half - o.softness && across < reach + 12) {
        const cell = Math.max(1, o.dustSize)
        const speck = hash(Math.floor(u / cell), Math.floor(v / cell), 140 + s)
        if (speck < o.dust * 0.08)
          value = Math.max(value, 0.5 + 0.4 * hash(u, v, 141 + s))
      }
      out.data[v * W + u] = Math.round(clamp01(value) * 255)
    }
  }
  return out
}

export function charcoalTail(o: CharcoalShape): Gray {
  const size = 256
  const out = gray(size, size)
  const s = o.seed * 101
  for (let y = 0; y < size; y++) {
    const end = 0.55 + o.endSpread * (noise(y, 0, 24, 1, 141 + s) * 0.5 + 0.5)
    for (let x = 0; x < size; x++) {
      const t = x / (size - 1)
      out.data[y * size + x] = Math.round(
        smoothstep(end + 0.08, end - o.fade, t) * 255
      )
    }
  }
  return out
}

export function tooth(o: PaperShape): Gray {
  const size = 256
  const out = gray(size, size)
  const s = o.seed * 101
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
      let g: number
      if (o.kind === "rough")
        g =
          0.55 * tile(x, y, 8, 171 + s) +
          0.3 * tile(x, y, 4, 172 + s) +
          0.15 * tile(x, y, 32, 173 + s)
      else if (o.kind === "smooth")
        g = 0.7 * tile(x, y, 2, 172 + s) + 0.3 * tile(x, y, 64, 173 + s)
      else if (o.kind === "laid") {
        g =
          0.35 * tile(x, y, 2, 172 + s) +
          0.25 * tile(x, y, 16, 173 + s) +
          0.4 * Math.sin((y / size) * Math.PI * 2 * 48)
      } else
        g =
          0.5 * tile(x, y, 4, 171 + s) +
          0.3 * tile(x, y, 2, 172 + s) +
          0.2 * tile(x, y, 16, 173 + s)
      const v = clamp01(o.level + o.contrast * g)
      out.data[y * size + x] = Math.round(v ** o.curve * 255)
    }
  }
  return out
}
