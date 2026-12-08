import type { Options, Settings } from "./webgpu/settings"

const ASSETS = "/images/blog/cloudx-water"
const BRUSH_HEIGHT = 940 * 1.5

export const heroArtwork = `${ASSETS}/hero.avif`
export const heroPoster = `${ASSETS}/hero-poster.webp`

export const heroOptions: Options = {
  solver: "hybrid",
  resolution: 192,
  seed: 1,
  brushHeight: BRUSH_HEIGHT,
  settings: {
    force: 1.36,
    radius: 0.0325,
    persistence: 1.8,
    ripples: 0.2,
    hoverLight: 0.05,
    glints: 1.05,
    sparkles: 0.4,
    sparkleSize: 1.25,
    ambient: 0.2,
    speed: 0.2,
    irregularity: 0.15,
    detail: 0.15,
    rippleSize: 1.6,
    perspective: 0.15,
    depth: 0.22,
    light: 0.05,
    fineLight: 0.1,
    feather: 0.15,
    broadLight: 0.25,
    dispersion: 0.35,
    warmth: 0.1,
    saturation: 1.15,
    softness: 1
  }
}

export type HeroControl = {
  key: keyof Settings
  label: string
  min: number
  max: number
  step: number
}

/**
 * The settings readers can tune from the inline panel under the canvas.
 * Every one of these is read by the simulation on each frame, so changing
 * them never restarts it. Settings consumed only at setup (`softness`,
 * `perspective`, `solver`, `resolution`, `seed`) stay out on purpose.
 */
export const heroControls: HeroControl[] = [
  { key: "radius", label: "Brush size", min: 0.01, max: 0.15, step: 0.0025 },
  { key: "force", label: "Force", min: 0.1, max: 2.5, step: 0.01 },
  { key: "persistence", label: "Persistence", min: 1, max: 15, step: 0.1 },
  { key: "glints", label: "Glints", min: 0, max: 2, step: 0.01 },
  { key: "warmth", label: "Warmth", min: 0, max: 1, step: 0.01 }
]
