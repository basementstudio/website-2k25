import {
  alphaCanvas,
  BAND,
  cloudAlpha,
  cloudBoxes,
  type CloudSprite,
  crop,
  removeClouds
} from "./clouds"
import { BASE_OPACITY, DERIVED, derivePixels } from "./derive"

export interface ArtLayers {
  width: number
  height: number
  base: CanvasImageSource

  colors: CanvasImageSource[]

  clouds?: CloudSprite[]
}

export interface ArtSources {
  multi: string[]

  real?: { gray: string[]; clay: string[]; moss: string[]; dusk: string[] }
}

type Canvas = OffscreenCanvas | HTMLCanvasElement
type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

export interface BuildHost {
  canvas(width: number, height: number): Canvas

  finish(canvas: Canvas): CanvasImageSource

  yield(): Promise<void>
}

const ROWS = 48

export async function decode(urls: string[]) {
  let failure: unknown
  for (const url of urls) {
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`${response.status} ${url}`)
      return await createImageBitmap(await response.blob())
    } catch (error) {
      failure = error
    }
  }
  throw failure
}

function context(canvas: Canvas) {
  const ctx = canvas.getContext("2d", {
    willReadFrequently: true
  }) as Context | null
  if (!ctx) throw new Error("2D canvas unavailable")
  return ctx
}

export async function buildLayers(
  sources: ArtSources,
  host: BuildHost
): Promise<ArtLayers> {
  const multi = await decode(sources.multi)
  const { width, height } = multi

  if (sources.real) {
    const { gray, clay, moss, dusk } = sources.real
    const [grayImage, ...monos] = await Promise.all(
      [gray, clay, moss, dusk].map(decode)
    )
    const base = host.canvas(width, height)
    const ctx = context(base)
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, width, height)
    ctx.globalAlpha = BASE_OPACITY
    ctx.drawImage(grayImage, 0, 0, width, height)
    return {
      width,
      height,
      base: host.finish(base),
      colors: [
        multi,
        ...monos.map((image) => resample(host, image, width, height))
      ]
    }
  }

  const source = host.canvas(width, height)
  const sourceCtx = context(source)
  sourceCtx.drawImage(multi, 0, 0)

  const outputs = DERIVED.map(() => {
    const canvas = host.canvas(width, height)
    const ctx = context(canvas)
    return { canvas, ctx }
  })

  for (let y = 0; y < height; y += ROWS) {
    const rows = Math.min(ROWS, height - y)
    const src = sourceCtx.getImageData(0, y, width, rows)
    const images = outputs.map(({ ctx }) => ctx.createImageData(width, rows))
    derivePixels(
      src.data,
      images.map((image) => image.data),
      0,
      width * rows
    )
    outputs.forEach(({ ctx }, index) => {
      ctx.putImageData(images[index], 0, y)
    })
    await host.yield()
  }

  const band = Math.round(height * BAND)
  const { alpha } = cloudAlpha(
    sourceCtx.getImageData(0, 0, width, band).data,
    width,
    height
  )
  const boxes = cloudBoxes(alpha, width, band)
  const make = (w: number, h: number) => host.canvas(w, h)
  const clouds: CloudSprite[] = boxes.map((box) => ({
    ...box,
    base: host.finish(crop(make, outputs[0].canvas, box)),
    colors: [source, ...outputs.slice(1).map(({ canvas }) => canvas)].map(
      (layer) => host.finish(crop(make, layer, box))
    ),
    alpha: host.finish(alphaCanvas(make, alpha, width, box))
  }))
  await host.yield()
  for (const ctx of [sourceCtx, ...outputs.map(({ ctx }) => ctx)]) {
    removeClouds(ctx, alpha, width, band)
    await host.yield()
  }

  const [base, ...monos] = outputs.map(({ canvas }) => host.finish(canvas))
  return {
    width,
    height,
    base,
    colors: [host.finish(source), ...monos],
    clouds
  }
}

function resample(
  host: BuildHost,
  image: ImageBitmap,
  width: number,
  height: number
) {
  if (image.width === width && image.height === height) return image
  const canvas = host.canvas(width, height)
  context(canvas).drawImage(image, 0, 0, width, height)
  return host.finish(canvas)
}
