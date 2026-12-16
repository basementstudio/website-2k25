import {
  charcoal,
  type CharcoalShape,
  charcoalTail,
  type PaperShape,
  pastel,
  type PastelShape,
  pastelTail,
  tooth
} from "./mediums"
import { type Gray, paper, watercolor, watercolorTail } from "./textures"

export interface TextureRequest {
  water?: boolean
  pastel?: { shape: PastelShape; paper: PaperShape }
  charcoal?: { shape: CharcoalShape; paper: PaperShape }
}

export type TextureImage = HTMLCanvasElement

export interface TextureSets<T> {
  water?: { coverage: T; cap: T; rim: T; paper: T }
  pastel?: { coverage: T; tail: T; tooth: T }
  charcoal?: { coverage: T; tail: T; tooth: T }
}

export type Textures = TextureSets<TextureImage>

export function fill(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  { width, height, data }: Gray
) {
  const image = ctx.createImageData(width, height)
  for (let i = 0; i < data.length; i++) {
    const o = i * 4
    image.data[o] = data[i]
    image.data[o + 1] = data[i]
    image.data[o + 2] = data[i]
    image.data[o + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
}

export function generateBrush<T>(
  request: TextureRequest,
  id: keyof TextureSets<T>,
  image: (gray: Gray) => T
): TextureSets<T>[keyof TextureSets<T>] | undefined {
  if (id === "water" && request.water) {
    const { cap, rim } = watercolorTail()
    return {
      coverage: image(watercolor()),
      cap: image(cap),
      rim: image(rim),
      paper: image(paper())
    }
  }
  if (id === "pastel" && request.pastel) {
    const { shape, paper: grain } = request.pastel
    return {
      coverage: image(pastel(shape)),
      tail: image(pastelTail(shape)),
      tooth: image(tooth(grain))
    }
  }
  if (id === "charcoal" && request.charcoal) {
    const { shape, paper: grain } = request.charcoal
    return {
      coverage: image(charcoal(shape)),
      tail: image(charcoalTail(shape)),
      tooth: image(tooth(grain))
    }
  }
  return undefined
}

export const BRUSH_IDS = ["water", "pastel", "charcoal"] as const

export function toCanvas(gray: Gray) {
  const canvas = Object.assign(document.createElement("canvas"), {
    width: gray.width,
    height: gray.height
  })
  const ctx = canvas.getContext("2d")
  if (ctx) fill(ctx, gray)
  return canvas
}

export function toCanvases(sets: TextureSets<Gray>): Textures {
  const out: Textures = {}
  for (const [id, set] of Object.entries(sets)) {
    if (!set) continue
    Object.assign(out, {
      [id]: Object.fromEntries(
        Object.entries(set as Record<string, Gray>).map(([key, gray]) => [
          key,
          toCanvas(gray)
        ])
      )
    })
  }
  return out
}
