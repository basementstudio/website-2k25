import type { Options } from "./webgpu/settings"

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
    force: 0.5,
    radius: 0.0525,
    persistence: 7.5,
    ripples: 0.2,
    hoverLight: 0.05,
    glints: 0.95,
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
    warmth: 0.3,
    saturation: 1.15,
    softness: 1
  }
}
