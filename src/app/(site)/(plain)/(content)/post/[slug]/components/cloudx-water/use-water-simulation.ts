import { type RefObject, useEffect, useState } from "react"

import { heroArtwork } from "./hero"
import { hasWebGPU } from "./webgpu/gpu"
import type { Options } from "./webgpu/settings"
import type { WaterSimulation } from "./webgpu/simulation"

const START_MARGIN = "300px 0px"

type Props = {
  track: RefObject<HTMLElement | null>
  canvas: RefObject<HTMLCanvasElement | null>
  /**
   * Owned by the caller and read by the simulation on every frame, so
   * mutating `options.settings` retunes it live. Keep the object stable:
   * a new reference restarts the simulation.
   */
  options: Options
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => setReduced(query.matches)
    sync()
    query.addEventListener("change", sync)
    return () => query.removeEventListener("change", sync)
  }, [])
  return reduced
}

function useNearViewport(target: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = target.current
    if (!element || near) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        setNear(true)
      },
      { rootMargin: START_MARGIN }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [target, near])
  return near
}

export function useWaterSimulation({ track, canvas, options }: Props) {
  const reducedMotion = useReducedMotion()
  const near = useNearViewport(track)
  const [supported, setSupported] = useState(false)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => setSupported(hasWebGPU()), [])

  const shouldRun = near && supported && !reducedMotion && !failed

  useEffect(() => {
    const canvasElement = canvas.current
    const trackElement = track.current
    if (!shouldRun || !canvasElement || !trackElement) return

    let cancelled = false
    let instance: WaterSimulation | undefined
    const fail = () => {
      instance?.dispose()
      if (cancelled) return
      setReady(false)
      setFailed(true)
    }

    const start = async () => {
      try {
        const runtime = await import("./webgpu/simulation")
        const image = runtime.decodeImage(heroArtwork)
        image.catch(() => {})
        instance = await runtime.createWaterSimulation(
          canvasElement,
          trackElement,
          options,
          fail
        )
        if (cancelled) {
          instance.dispose()
          return
        }
        await instance.loadImage(image)
        if (!cancelled) setReady(true)
      } catch {
        fail()
      }
    }
    void start()

    return () => {
      cancelled = true
      instance?.dispose()
      setReady(false)
    }
  }, [shouldRun, canvas, track, options])

  return { ready, mountCanvas: shouldRun }
}
