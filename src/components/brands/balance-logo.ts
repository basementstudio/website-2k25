import { type LogoBounds, REFERENCE_INK_COVERAGE } from "./logo-bounds"

export interface LogoFrame {
  width: number
  height: number
  imageWidth: number
  offsetX: number
  offsetY: number
}

const TARGET_INK_AREA = 280
const ASPECT_RATIO_WEIGHT = 0.8
const INK_COVERAGE_WEIGHT = 0.2
const MAX_INK_WIDTH = 62
const MAX_INK_HEIGHT = 23

export function balanceLogo(bounds: LogoBounds, scale = 1): LogoFrame {
  const inkWidthShare = bounds.right - bounds.left
  const inkHeightShare = bounds.bottom - bounds.top
  const inkAspectRatio = (inkWidthShare * bounds.aspectRatio) / inkHeightShare

  const area =
    TARGET_INK_AREA *
    Math.pow(bounds.inkCoverage / REFERENCE_INK_COVERAGE, -INK_COVERAGE_WEIGHT)

  let width = Math.sqrt(area) * Math.pow(inkAspectRatio, ASPECT_RATIO_WEIGHT)
  width =
    Math.min(width, MAX_INK_WIDTH, MAX_INK_HEIGHT * inkAspectRatio) * scale

  const imageWidth = width / inkWidthShare

  return {
    width,
    height: width / inkAspectRatio,
    imageWidth,
    offsetX: -bounds.left * imageWidth,
    offsetY: (-bounds.top * imageWidth) / bounds.aspectRatio
  }
}
