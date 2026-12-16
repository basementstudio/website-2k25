import type { CharcoalShape, PaperShape, PastelShape } from "./mediums"

export interface StrokeSettings {
  size: number

  endMin: number
  endMax: number

  entrySpeed: number

  coverage: number

  skip: number

  grainScale: number
  grainShift: number

  saturation: number

  pale: number

  speedThin: number
  thinFrom: number
  thinTo: number

  widthJitter: number

  seed: number
}

export interface MediumSettings<Shape> {
  stroke: StrokeSettings
  shape: Shape
  paper: PaperShape
}

export const PASTEL_DEFAULTS: MediumSettings<PastelShape> = {
  stroke: {
    size: 0.36,
    endMin: 40,
    endMax: 100,
    entrySpeed: 1.6,
    coverage: 1,
    skip: 1,
    grainScale: 0.45,
    grainShift: 3,
    saturation: 1,
    pale: 0.4,
    speedThin: 0.24,
    thinFrom: 250,
    thinTo: 2600,
    widthJitter: 0.08,
    seed: 0
  },
  shape: {
    density: 0.72,
    drift: 0.2,
    drag: 0.155,
    width: 120,
    edge: 10,
    ragged: 1,
    crumb: 1.25,
    tilt: 1.6,
    tip: 90,
    crumble: 0.55,
    endSpread: 0.06,
    seed: 0
  },
  paper: {
    kind: "cold-press",
    contrast: 0.48,
    level: 0.56,
    curve: 0.4,
    seed: 0
  }
}

export const CHARCOAL_DEFAULTS: MediumSettings<CharcoalShape> = {
  stroke: {
    size: 0.4,
    endMin: 60,
    endMax: 130,
    entrySpeed: 1.6,
    coverage: 1,
    skip: 1,
    grainScale: 2.55,
    grainShift: 4,
    saturation: 1,
    pale: 0,
    speedThin: 0.24,
    thinFrom: 250,
    thinTo: 2600,
    widthJitter: 0.54,
    seed: 69
  },
  shape: {
    density: 1,
    drift: 0.12,
    streaks: 0.1,
    width: 112,
    softness: 24,
    halo: 0.16,
    haloRadius: 60,
    dust: 0,
    dustSize: 1.5,
    fade: 0.3,
    endSpread: 0.35,
    seed: 69
  },
  paper: { kind: "cold-press", contrast: 1.2, level: 0.65, curve: 2, seed: 69 }
}

export type MediumId = "pastel" | "charcoal"
