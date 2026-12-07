export type Settings = {
  force: number
  radius: number
  persistence: number
  ripples: number
  hoverLight: number
  glints: number
  sparkles: number
  sparkleSize: number
  ambient: number
  speed: number
  irregularity: number
  detail: number
  rippleSize: number
  perspective: number
  depth: number
  light: number
  fineLight: number
  feather: number
  broadLight: number
  dispersion: number
  warmth: number
  saturation: number
  softness: number
}

export type Solver = "hybrid" | "surface" | "flow"

export const solverId: Record<Solver, number> = {
  hybrid: 0,
  surface: 1,
  flow: 2
}

export type Options = {
  settings: Settings
  solver: Solver
  resolution: number
  seed: number
  brushHeight?: number
}

export type Stroke = {
  from: [number, number]
  to: [number, number]
  velocity: [number, number]
  duration: number
}

export const STEP = 1 / 120
export const MAX_STROKES = 32

export const depthScale = (perspective: number) => 1 + perspective * 1.6

export function toSurface(
  [u, v]: [number, number],
  perspective: number
): [number, number] {
  const k = perspective * 2
  const q = 1 / (1 + k * v)
  return [0.5 + (u - 0.5) * q, v * (1 + k) * q]
}

export function makeStroke(
  from: [number, number],
  to: [number, number],
  seconds: number,
  aspect: number,
  depth = 1
): Stroke | null {
  const dx = (to[0] - from[0]) * aspect
  const dy = (to[1] - from[1]) * depth
  const distance = Math.hypot(dx, dy)
  if (distance < 0.0001 || seconds > 0.15 || seconds <= 0) return null
  const speed = Math.min(distance / Math.max(seconds, 0.004), 4)
  return {
    from,
    to,
    velocity: [(dx / distance) * speed, (dy / distance) * speed],
    duration: Math.min(seconds, 0.05)
  }
}

export function windSpectrum(seed = 1): Float32Array {
  let state = seed >>> 0
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  const waves = new Float32Array(8 * 4)
  for (let i = 0; i < 8; i++) {
    const angle = ((i + random() * 0.85) / 8) * Math.PI * 2
    const frequency = (42 + i * 14) * (0.85 + random() * 0.3)
    waves.set(
      [
        Math.cos(angle) * frequency,
        Math.sin(angle) * frequency,
        random() * Math.PI * 2,
        0.0055 * (0.65 + random() * 0.7)
      ],
      i * 4
    )
  }
  return waves
}
