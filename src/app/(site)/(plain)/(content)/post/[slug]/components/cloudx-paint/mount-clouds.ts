import { DRIFT } from "./paint/clouds"
import type { PaintEngine } from "./paint/engine"

const CLOUD_PERIODS = [22000, 26000]
const DRIFT_STEPS = 24
const PHASE_OFFSET = 0.37

const periodOf = (index: number) => CLOUD_PERIODS[index % CLOUD_PERIODS.length]

export function mountClouds(
  engine: PaintEngine,
  layer: HTMLElement,
  still: boolean
) {
  const animations: Animation[] = []
  engine.clouds.forEach((cloud, index) => {
    const element = cloud.element
    const mask = document.createElement("canvas")
    mask.width = cloud.width
    mask.height = cloud.height
    mask.getContext("2d")?.drawImage(cloud.alpha, 0, 0)
    const url = `url(${mask.toDataURL("image/png")})`
    Object.assign(element.style, {
      position: "absolute",
      top: "0",
      left: "0",
      maskImage: url,
      webkitMaskImage: url,
      maskSize: "100% 100%",
      webkitMaskSize: "100% 100%",
      willChange: "transform"
    })
    layer.append(element)
    if (still) return
    const amplitude = ((DRIFT * engine.width) / cloud.width) * 100
    const keyframes = Array.from({ length: DRIFT_STEPS + 1 }, (_, step) => ({
      transform: `translateX(${(amplitude * Math.sin((step / DRIFT_STEPS) * Math.PI * 2)).toFixed(3)}%)`
    }))
    const period = periodOf(index)
    const animation = element.animate(keyframes, {
      duration: period,
      iterations: Number.POSITIVE_INFINITY
    })
    animation.currentTime = period * (index * PHASE_OFFSET)
    animations[index] = animation
  })
  engine.cloudDrift = (index) => {
    const animation = animations[index]
    if (!animation) return 0
    const period = periodOf(index)
    const phase = (Number(animation.currentTime ?? 0) % period) / period
    return DRIFT * engine.width * Math.sin(phase * Math.PI * 2)
  }
  const place = () => {
    const { scale, x, y } = engine.cover
    for (const cloud of engine.clouds) {
      Object.assign(cloud.element.style, {
        left: `${x + cloud.x * scale}px`,
        top: `${y + cloud.y * scale}px`,
        width: `${cloud.width * scale}px`,
        height: `${cloud.height * scale}px`
      })
    }
  }
  place()
  return { animations, place }
}
