import { ASSETS } from "./assets"
import { type ArtLayers, type ArtSources, buildLayers } from "./build"
import {
  BRUSH_IDS,
  generateBrush,
  type TextureRequest,
  type Textures,
  type TextureSets,
  toCanvas,
  toCanvases
} from "./generate"
import type { Gray } from "./textures"

const WIDTHS = [1440, 2160, 2880] as const

export const ART_ASPECT = 4096 / 1422

const urls = (name: string, width: number) => [
  `${ASSETS}/aspen-${name}-${width}.avif`,
  `${ASSETS}/aspen-${name}-${width}.webp`
]

export function pickWidth(cssWidth: number) {
  const needed = cssWidth * Math.min(window.devicePixelRatio || 1, 2)
  return (
    WIDTHS.find((width) => width >= needed * 0.95) ?? WIDTHS[WIDTHS.length - 1]
  )
}

export function artSources(width: number): ArtSources {
  return { multi: urls("multi", width) }
}

export function loadLayers(
  sources: ArtSources,
  signal: AbortSignal
): Promise<ArtLayers> {
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    return new Promise<ArtLayers>((resolve, reject) => {
      const worker = new Worker(
        new URL("./layers.worker.ts", import.meta.url),
        { type: "module" }
      )
      const done = () => worker.terminate()
      signal.addEventListener("abort", done, { once: true })
      worker.onmessage = (
        event: MessageEvent<{ layers?: ArtLayers; error?: string }>
      ) => {
        done()
        if (event.data.layers) resolve(event.data.layers)
        else reject(new Error(event.data.error))
      }
      worker.onerror = (event) => {
        done()
        event.preventDefault()
        reject(new Error(event.message))
      }
      worker.postMessage(sources)
    }).catch(() =>
      signal.aborted ? Promise.reject(signal.reason) : loadOnMainThread(sources)
    )
  }
  return loadOnMainThread(sources)
}

function loadOnMainThread(sources: ArtSources) {
  return buildLayers(sources, {
    canvas: (width, height) =>
      Object.assign(document.createElement("canvas"), { width, height }),
    finish: (canvas) => canvas,
    yield: () =>
      new Promise((resolve) => {
        if ("requestIdleCallback" in window)
          requestIdleCallback(() => resolve(), { timeout: 200 })
        else setTimeout(resolve, 16)
      })
  })
}

const WORKER_TIMEOUT = 5000

export function loadTextures(request: TextureRequest, signal: AbortSignal) {
  return new Promise<Textures | null>((resolve) => {
    let settled = false
    let worker: Worker | null = null
    const finish = (textures: Textures | null) => {
      if (settled) return
      settled = true
      worker?.terminate()
      window.clearTimeout(timer)
      resolve(textures)
    }
    const fallback = (reason: string) => {
      if (settled) return
      worker?.terminate()
      worker = null
      console.warn(
        `Footer brushes: generating textures on the main thread (${reason}).`
      )
      void generateOnMainThread(request, signal).then(finish)
    }
    const timer = window.setTimeout(
      () => fallback("the worker timed out"),
      WORKER_TIMEOUT
    )
    signal.addEventListener("abort", () => finish(null), { once: true })
    if (
      typeof Worker === "undefined" ||
      typeof OffscreenCanvas === "undefined"
    ) {
      fallback("no worker canvas support")
      return
    }
    try {
      worker = new Worker(new URL("./textures.worker.ts", import.meta.url), {
        type: "module"
      })
    } catch (error) {
      fallback(`the worker could not start: ${String(error)}`)
      return
    }
    worker.onmessage = (
      event: MessageEvent<{ textures?: TextureSets<Gray>; error?: string }>
    ) => {
      if (event.data.textures) finish(toCanvases(event.data.textures))
      else fallback(`the worker failed: ${event.data.error ?? "no textures"}`)
    }
    worker.onerror = (event) => {
      event.preventDefault()
      fallback(`the worker failed: ${event.message || "error"}`)
    }
    worker.postMessage(request)
  })
}

async function generateOnMainThread(
  request: TextureRequest,
  signal: AbortSignal
) {
  const textures: Textures = {}
  for (const id of BRUSH_IDS) {
    await new Promise<void>((resolve) => {
      if ("requestIdleCallback" in window)
        requestIdleCallback(() => resolve(), { timeout: 500 })
      else setTimeout(resolve, 16)
    })
    if (signal.aborted) return null
    const set = generateBrush(request, id, toCanvas)
    if (set) Object.assign(textures, { [id]: set })
  }
  return textures
}
