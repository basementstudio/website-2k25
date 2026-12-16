import type { ArtLayers } from "./build"
import { context2d } from "./context"
import type { MediumId, StrokeSettings } from "./medium-settings"

export const BRUSH = {
  narrow: 768,

  wobble: 0.07,
  wobblePeriod: 140,

  sway: 0.035,

  slice: 8,

  minRadius: 1.5,

  turn: 26,

  breakAngle: 40,
  breakAfter: 28,

  pressureEase: 24,

  slow: 250,
  fast: 2600,
  thinning: 0.24,

  stiffness: 40,
  damping: 1,

  stepRate: 960,

  startSpeed: 160,
  stopSpeed: 45,
  rest: 0.09,

  speedSmoothing: 0.04,

  endPerSpeed: 0.05,

  endSpeed: 600,

  dragThreshold: 4,

  dabSquash: 2.3,
  dabTime: 0.12,

  dabLength: 40,
  dabEnd: 50,

  dabAngle: -22.5,
  dabSpread: 12,

  paper: 0.75,

  budget: 6,
  maxSlice: 20
} as const

interface StripLayout {
  length: number
  patch: number
  loopEnd: number
  starts: readonly number[]
}

export const DRY_STRIP: StripLayout = {
  length: 968,
  patch: 136,
  loopEnd: 0.72,
  starts: [0.34, 0.41, 0.48]
}

export const WATER_STRIP: StripLayout = {
  length: 1024,
  patch: 0,
  loopEnd: 880 / 1024,
  starts: [240 / 1024]
}

export type BrushId = "dry" | "water" | "pastel" | "charcoal"

interface BrushStyle {
  scale: number
  scaleNarrow: number
  strip: StripLayout

  start: number
  end: number

  entryEnd: number
  entrySquash: number

  restrokeStart: number

  painted: number

  breakEnd: number

  endMin: number
  endMax: number

  composite: "reveal" | "glaze" | "tooth"

  dab: "squash" | "stroke"

  round?: {
    cap: number
    floor: number
    swell: number
    period: number
    head: number
  }

  tooth?: { scale: number; shift: number }
}

const STYLES: Record<BrushId, BrushStyle> = {
  dry: {
    scale: 0.46,

    scaleNarrow: 0.27,
    strip: DRY_STRIP,
    start: 0.03,
    end: 0.985,
    entryEnd: 0.3,
    entrySquash: 2.2,
    restrokeStart: 0.13,
    painted: 0.72,

    breakEnd: 60,
    endMin: 60,
    endMax: 120,
    composite: "reveal",
    dab: "squash",
    round: { cap: 0.8, floor: 0.3, swell: 0.16, period: 210, head: 0.55 }
  },
  water: {
    scale: 0.42,
    scaleNarrow: 0.32,
    strip: WATER_STRIP,
    start: 0.02,
    end: 1,
    entryEnd: 240 / 1024,
    entrySquash: 1.5,
    restrokeStart: 0.02,
    painted: 0.82,

    breakEnd: 60,
    endMin: 90,
    endMax: 150,
    composite: "glaze",
    dab: "stroke",
    round: { cap: 0.8, floor: 0.3, swell: 0.12, period: 240, head: 0.55 }
  },

  pastel: {
    scale: 0.36,
    scaleNarrow: 0.28,
    strip: WATER_STRIP,
    start: 0.02,
    end: 1,
    entryEnd: 240 / 1024,
    entrySquash: 1.6,
    restrokeStart: 0.04,
    painted: 0.62,
    breakEnd: 14,
    endMin: 40,
    endMax: 100,
    composite: "tooth",
    dab: "stroke",
    tooth: { scale: 1.2, shift: 3 }
  },
  charcoal: {
    scale: 0.4,
    scaleNarrow: 0.3,
    strip: WATER_STRIP,
    start: 0.02,
    end: 1,
    entryEnd: 240 / 1024,
    entrySquash: 1.6,
    restrokeStart: 0.04,
    painted: 0.62,
    breakEnd: 18,
    endMin: 60,
    endMax: 130,
    composite: "tooth",
    dab: "stroke",
    tooth: { scale: 0.8, shift: 4 }
  }
}

interface StripOp {
  op: GlobalCompositeOperation
  image: CanvasImageSource & { width: number; height: number }
}

export interface BrushSources {
  coverage: ImageBitmap | HTMLCanvasElement
  coverageTail: StripOp[]

  tooth?: CanvasImageSource
}

interface Brush {
  id: BrushId
  style: BrushStyle
  sources: BrushSources

  scale: number
  coverage: ReturnType<typeof canvas> | null
}

const TILE = 512

const RESET_TIME = 0.35

const TAIL = 1024

const CUT_END = 12

const END_SLOWDOWN = 4

type Ctx = CanvasRenderingContext2D

interface Stroke {
  brush: Brush

  headX?: number
  headY?: number
  headP?: number

  headDrawnU?: number
  color: number
  dab: boolean

  started: boolean

  ending: boolean
  done: boolean

  broken: boolean
  originX: number
  originY: number

  toNext: number
  spacing: number

  u: number
  patch: number
  travel: number
  flip: 1 | -1

  hx: number
  hy: number
  pressure: number

  tailX: number
  tailY: number
  tailLength: number
  tailTime: number
  tailClock: number
  tailU: number

  dabLength: number
  dabTime: number
}

function buildHeadMask() {
  const width = 128
  const height = 256
  const out = document.createElement("canvas")
  out.width = width
  out.height = height
  const ctx = context2d(out)
  if (!ctx) return out
  const image = ctx.createImageData(width, height)
  const noise = (i: number) => {
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  const smooth = (t: number, scale: number, salt: number) => {
    const i = Math.floor(t * scale)
    const f = t * scale - i
    const k = f * f * (3 - 2 * f)
    return noise(i + salt) * (1 - k) + noise(i + 1 + salt) * k
  }
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height
    const across = v * 2 - 1
    const bristle = 0.62 * smooth(v, 9, 17) + 0.38 * smooth(v, 37, 71)
    const reach =
      Math.sqrt(Math.max(0, 1 - across * across)) * (0.72 + 0.4 * bristle)
    for (let x = 0; x < width; x++) {
      const along = (x + 0.5) / width
      const a = Math.max(0, Math.min(1, (reach - along) / 0.12))
      image.data[(y * width + x) * 4 + 3] = Math.round(a * 255)
    }
  }
  ctx.putImageData(image, 0, 0)
  return out
}

interface Surface {
  display: Ctx
  snapshot: HTMLCanvasElement
  colors: CanvasImageSource[]
  base: CanvasImageSource

  scale: number

  ox: number
  oy: number
}

export interface Cloud {
  x: number
  y: number
  width: number
  height: number

  element: HTMLCanvasElement
  alpha: CanvasImageSource
  surface: Surface

  locked: number
}

function canvas(width: number, height: number, alpha = false) {
  const element = document.createElement("canvas")
  element.width = width
  element.height = height
  const ctx = context2d(element, { alpha })
  if (!ctx) throw new Error("2D canvas unavailable")
  return { element, ctx }
}

export class PaintEngine {
  readonly width: number
  readonly height: number
  private readonly layers: ArtLayers
  private readonly display: Ctx
  private readonly snapshot: ReturnType<typeof canvas>
  private readonly mask: ReturnType<typeof canvas>
  private readonly colorTile: ReturnType<typeof canvas>
  private readonly inverseTile: ReturnType<typeof canvas>
  private paper: CanvasImageSource | null = null

  private paperPattern: CanvasPattern | null = null
  private readonly paperMatrix = new DOMMatrix()
  private tail: ReturnType<typeof canvas> | null = null

  private headMask: HTMLCanvasElement | null = null
  private headScratch: ReturnType<typeof canvas> | null = null
  private destroyed = false

  private resetFrame = 0
  private readonly brushes: Partial<Record<BrushId, Brush>> = {}

  private readonly main: Surface

  readonly clouds: Cloud[] = []

  cloudDrift: (index: number) => number = () => 0

  private warming: Brush | null = null

  private grainTile: ReturnType<typeof canvas> | null = null

  private readonly mediums: Partial<Record<MediumId, StrokeSettings>> = {}
  private readonly mediumState: {
    stroke: Stroke | null
    width: number
    jitter: number
  } = {
    stroke: null,
    width: 1,
    jitter: 1
  }
  private brush: BrushId = "dry"

  private sliceLength: number = BRUSH.slice
  private frameCost = 0

  onFrame: ((ms: number) => void) | null = null

  private reducedMotion = false
  private paused = false
  private color = 0

  private cssScale = 1
  private offsetX = 0
  private offsetY = 0
  private containerWidth = 0

  private stroke: Stroke | null = null

  private touching = false
  private penX = 0
  private penY = 0
  private velX = 0
  private velY = 0
  private targetX = 0
  private targetY = 0
  private queue: number[] = []

  private pointerX = 0
  private pointerY = 0
  private pointerVX = 0
  private pointerVY = 0
  private pointerTime = -1

  private frame = 0

  private ticking = false
  private last = 0
  private visible = true

  private minX = 0
  private minY = 0
  private maxX = 0
  private maxY = 0
  private strokeBounds: [number, number, number, number] | null = null

  constructor(
    target: HTMLCanvasElement,
    layers: ArtLayers,
    strip: ImageBitmap
  ) {
    this.layers = layers
    this.width = layers.width
    this.height = layers.height
    target.width = this.width
    target.height = this.height
    const ctx = context2d(target, { alpha: false })
    if (!ctx) throw new Error("2D canvas unavailable")
    this.display = ctx
    this.display.drawImage(layers.base, 0, 0, this.width, this.height)

    this.snapshot = canvas(this.width, this.height)
    this.main = {
      display: this.display,
      snapshot: this.snapshot.element,
      colors: layers.colors,
      base: layers.base,
      scale: 1,
      ox: 0,
      oy: 0
    }
    for (const sprite of layers.clouds ?? []) {
      const element = document.createElement("canvas")
      element.width = sprite.width
      element.height = sprite.height
      const ctx = context2d(element, { alpha: false })
      if (!ctx) continue
      ctx.drawImage(sprite.base, 0, 0)
      this.clouds.push({
        x: sprite.x,
        y: sprite.y,
        width: sprite.width,
        height: sprite.height,
        element,
        alpha: sprite.alpha,
        locked: 0,
        surface: {
          display: ctx,
          snapshot: canvas(sprite.width, sprite.height).element,
          colors: sprite.colors,
          base: sprite.base,
          scale: 1,
          ox: sprite.x,
          oy: sprite.y
        }
      })
    }
    this.mask = canvas(this.width, this.height)
    this.mask.ctx.fillStyle = "#000"
    this.mask.ctx.fillRect(0, 0, this.width, this.height)
    this.colorTile = canvas(TILE, TILE)
    this.inverseTile = canvas(TILE, TILE)
    this.addBrush("dry", {
      coverage: strip,
      coverageTail: [{ op: "multiply", image: createDryOut() }]
    })
  }

  addBrush(id: BrushId, sources: BrushSources, paper?: CanvasImageSource) {
    this.brushes[id] = {
      id,
      style: STYLES[id],
      sources,
      scale: 0,
      coverage: null
    }
    if (paper) this.paper = paper
  }

  hasBrush(id: BrushId) {
    return this.brushes[id] !== undefined
  }

  setBrush(id: BrushId) {
    this.brush = id
  }

  warm(id: BrushId = "dry") {
    const brush = this.brushes[id]
    if (!brush || this.stroke || this.destroyed) return
    this.warming = brush
    this.prepare(brush)
    const strip = brush.coverage
    if (!strip) return
    this.snapshot.ctx.drawImage(this.display.canvas, 0, 0)
    this.copyTail(brush, this.stripLength(brush) * brush.style.start, 0, 64)
    this.resetDirty()
    const height = strip.element.height
    const slice = (ctx: Ctx, source: HTMLCanvasElement) => {
      ctx.setTransform(
        Math.SQRT1_2,
        -Math.SQRT1_2,
        Math.SQRT1_2,
        Math.SQRT1_2,
        height,
        height
      )
      ctx.drawImage(
        source,
        0,
        0,
        BRUSH.slice,
        height,
        -BRUSH.slice / 2,
        -height / 2,
        BRUSH.slice,
        height
      )
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = "source-over"
      ctx.fillStyle = "#000"
      ctx.fillRect(0, 0, height * 2, height * 2)
      ctx.globalCompositeOperation = "lighten"
    }
    slice(this.mask.ctx, strip.element)
    if (this.tail) slice(this.mask.ctx, this.tail.element)
    this.mask.ctx.globalCompositeOperation = "source-over"
    for (let color = 0; color < this.layers.colors.length; color++)
      this.compositeRect(brush.style.composite, color, 0, 0, 16, 16)
    this.warming = null
  }

  get cover() {
    return { scale: this.cssScale, x: this.offsetX, y: this.offsetY }
  }

  layout(width: number, height: number) {
    this.containerWidth = width
    this.cssScale = Math.max(width / this.width, height / this.height)
    this.offsetX = (width - this.width * this.cssScale) / 2
    this.offsetY = (height - this.height * this.cssScale) / 2
  }

  setColor(index: number) {
    this.color = index
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced
  }

  setPaused(paused: boolean) {
    this.paused = paused
    if (paused) this.end()
    this.pointerTime = -1
  }

  setVisible(visible: boolean) {
    this.visible = visible
    if (visible) this.wake()
    else this.sleep()
  }

  hover(x: number, y: number, time: number) {
    if (this.paused || this.touching || this.resetFrame) return
    const [cx, cy] = this.toCanvas(x, y)
    const dt = (time - this.pointerTime) / 1000
    if (this.pointerTime < 0 || dt > 0.1) {
      this.pointerVX = 0
      this.pointerVY = 0
    } else if (dt > 0) {
      const a = 1 - Math.exp(-dt / BRUSH.speedSmoothing)
      this.pointerVX += ((cx - this.pointerX) / dt - this.pointerVX) * a
      this.pointerVY += ((cy - this.pointerY) / dt - this.pointerVY) * a
    }
    this.pointerX = cx
    this.pointerY = cy
    this.pointerTime = time

    const painting = this.stroke && !this.stroke.ending && !this.stroke.dab
    if (painting) {
      this.queue.push(cx, cy)
      this.wake()
      return
    }
    const speed = Math.hypot(this.pointerVX, this.pointerVY) * this.cssScale
    if (speed < BRUSH.startSpeed) return
    this.startStroke(cx, cy, this.pointerVX, this.pointerVY)
    this.wake()
  }

  leave() {
    if (!this.touching) this.end()
    this.pointerTime = -1
  }

  cut() {
    if (this.touching) return
    this.queue.length = 0
    this.end(CUT_END)
    this.pointerTime = -1
  }

  dab(x: number, y: number) {
    if (this.paused || this.resetFrame) return
    this.finishStroke()
    const [cx, cy] = this.toCanvas(x, y)
    this.placeDab(cx, cy)
  }

  press(x: number, y: number) {
    if (this.paused || this.resetFrame) return
    this.finishStroke()
    const [cx, cy] = this.toCanvas(x, y)
    this.touching = true
    this.penX = this.targetX = cx
    this.penY = this.targetY = cy
    this.velX = 0
    this.velY = 0
    this.queue.length = 0
    this.stroke = this.beginStroke(cx, cy, false)
    this.stroke.started = false
  }

  move(x: number, y: number) {
    if (!this.touching) return
    const [cx, cy] = this.toCanvas(x, y)
    this.queue.push(cx, cy)
    this.wake()
  }

  release() {
    if (!this.touching) return
    this.touching = false
    const stroke = this.stroke
    if (stroke && !stroke.started) {
      this.stroke = null
      this.placeDab(stroke.originX, stroke.originY)
      return
    }
    this.end()
  }

  destroy() {
    if (this.resetFrame) cancelAnimationFrame(this.resetFrame)
    this.sleep()
    this.stroke = null
    this.destroyed = true
    const release = (target: { element: HTMLCanvasElement } | null) => {
      if (!target) return
      target.element.width = 0
      target.element.height = 0
    }
    for (const target of [
      this.snapshot,
      this.mask,
      this.colorTile,
      this.inverseTile,
      this.tail,
      this.headScratch
    ])
      release(target)
    release(this.grainTile)
    for (const brush of Object.values(this.brushes))
      release(brush?.coverage ?? null)
    for (const source of [this.layers.base, ...this.layers.colors])
      if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap)
        source.close()
  }

  private toCanvas(x: number, y: number): [number, number] {
    return [
      (x - this.offsetX) / this.cssScale,
      (y - this.offsetY) / this.cssScale
    ]
  }

  private current() {
    return this.brushes[this.brush] ?? (this.brushes.dry as Brush)
  }

  private placeDab(x: number, y: number) {
    const brush = this.current()
    if (brush.style.dab === "squash") {
      this.stroke = this.beginStroke(x, y, true)
      this.wake()
      return
    }
    const angle =
      ((BRUSH.dabAngle + (Math.random() * 2 - 1) * BRUSH.dabSpread) * Math.PI) /
      180
    const length = BRUSH.dabLength / this.cssScale
    const x0 = x - (Math.cos(angle) * length) / 2
    const y0 = y - (Math.sin(angle) * length) / 2
    const stroke = this.beginStroke(
      x0,
      y0,
      false,
      brush,
      Math.cos(angle),
      Math.sin(angle)
    )
    this.stroke = stroke
    this.resetDirty()
    this.walk(stroke, x0, y0, x0 + stroke.hx * length, y0 + stroke.hy * length)
    this.composite()
    this.penX = this.targetX = x0 + stroke.hx * length
    this.penY = this.targetY = y0 + stroke.hy * length
    this.velX = (stroke.hx * BRUSH.endSpeed) / this.cssScale
    this.velY = (stroke.hy * BRUSH.endSpeed) / this.cssScale
    this.end(BRUSH.dabEnd)
  }

  private startStroke(x: number, y: number, vx: number, vy: number) {
    this.finishStroke()
    this.penX = this.targetX = x
    this.penY = this.targetY = y
    this.velX = vx
    this.velY = vy
    this.queue.length = 0
    const speed = Math.hypot(vx, vy) || 1
    this.stroke = this.beginStroke(
      x,
      y,
      false,
      this.current(),
      vx / speed,
      vy / speed
    )
  }

  private beginStroke(
    x: number,
    y: number,
    dab: boolean,
    brush = this.current(),
    hx?: number,
    hy?: number
  ): Stroke {
    this.prepare(brush)

    if (this.strokeBounds) {
      this.mask.ctx.setTransform(1, 0, 0, 1, 0, 0)
      this.mask.ctx.globalCompositeOperation = "source-over"
      this.mask.ctx.fillStyle = "#000"
      this.mask.ctx.fillRect(0, 0, this.width, this.height)
    }
    this.strokeBounds = null
    this.snapshot.ctx.drawImage(this.display.canvas, 0, 0)

    this.clouds.forEach((cloud, index) => {
      cloud.locked = Math.round(this.cloudDrift(index))
      const snapshot = cloud.surface.snapshot.getContext("2d")
      snapshot?.drawImage(cloud.element, 0, 0)
    })

    const length = this.stripLength(brush)
    const angle =
      ((BRUSH.dabAngle + (Math.random() * 2 - 1) * BRUSH.dabSpread) * Math.PI) /
      180
    const stroke: Stroke = {
      brush,
      color: this.color,
      dab,
      started: true,
      ending: false,
      done: false,
      broken: false,
      originX: x,
      originY: y,
      toNext: 0,
      spacing: 0,
      u: length * brush.style.start,
      patch: randomPatch(brush.style.strip),
      travel: 0,
      flip: Math.random() < 0.5 ? 1 : -1,
      hx: hx ?? Math.cos(angle),
      hy: hy ?? Math.sin(angle),
      pressure: 1,
      tailX: x,
      tailY: y,
      tailLength: 0,
      tailTime: 0,
      tailClock: 0,
      tailU: 0,
      dabLength:
        (length * (brush.style.end - brush.style.start)) / BRUSH.dabSquash,
      dabTime: 0
    }
    return stroke
  }

  private end(length?: number) {
    const stroke = this.stroke
    if (!stroke || stroke.ending || stroke.dab || !stroke.started) return
    const style = stroke.brush.style
    const speed = Math.hypot(this.velX, this.velY)
    let glide: number
    if (length !== undefined) glide = length / this.cssScale
    else {
      const lag = Math.max(
        0,
        (this.targetX - this.penX) * stroke.hx +
          (this.targetY - this.penY) * stroke.hy
      )
      const extra =
        clamp(speed * this.cssScale * BRUSH.endPerSpeed, 0, style.endMax) /
        this.cssScale
      glide = clamp(
        lag + extra,
        style.endMin / this.cssScale,
        style.endMax / this.cssScale
      )
    }
    glide = Math.min(glide, TAIL - BRUSH.maxSlice)
    stroke.ending = true
    stroke.tailX = this.penX
    stroke.tailY = this.penY
    stroke.tailLength = glide
    stroke.tailClock = 0

    stroke.tailTime =
      END_SLOWDOWN *
      clamp(
        (3 * glide) / Math.max(speed, BRUSH.endSpeed / this.cssScale),
        0.06,
        0.3
      )
    stroke.tailU = stroke.u
    this.copyTail(stroke.brush, stroke.u, stroke.patch, glide + BRUSH.maxSlice)
    this.wake()
  }

  private copyTail(brush: Brush, u: number, patch: number, length: number) {
    const strip = brush.coverage
    if (!strip) return
    const height = strip.element.height
    if (!this.tail || this.tail.element.height !== height)
      this.tail = canvas(TAIL, height)
    const ctx = this.tail.ctx
    const layout = brush.style.strip
    const stripLength = this.stripLength(brush)
    const patchWidth = layout.patch * brush.scale
    const loopEnd = stripLength * layout.loopEnd
    const patchStart = loopEnd - patchWidth
    ctx.globalCompositeOperation = "source-over"
    ctx.fillStyle = "#000"
    ctx.fillRect(0, 0, TAIL, height)
    let x = 0
    let at = u
    let next = patch
    while (x < length) {
      let from: number
      let chunk: number
      if (patchWidth > 0 && at >= patchStart) {
        from = stripLength + patchWidth * next + (at - patchStart)
        chunk = loopEnd - at
      } else {
        from = at
        chunk = patchStart - at
      }
      chunk = Math.max(1, Math.min(chunk, length - x))
      ctx.drawImage(strip.element, from, 0, chunk, height, x, 0, chunk, height)
      x += chunk
      at += chunk
      if (at >= loopEnd) {
        at -= loopEnd - stripLength * layout.starts[next]
        next = randomPatch(layout)
      }
    }
    for (const { op, image } of brush.sources.coverageTail) {
      ctx.globalCompositeOperation = op
      ctx.drawImage(
        image,
        0,
        0,
        image.width,
        image.height,
        0,
        0,
        length,
        height
      )
    }
    ctx.globalCompositeOperation = "source-over"
  }

  private stripLength(brush: Brush) {
    return brush.style.strip.length * brush.scale
  }

  private prepare(brush: Brush) {
    const scale =
      (this.containerWidth < BRUSH.narrow
        ? brush.style.scaleNarrow
        : brush.style.scale) / this.cssScale
    if (brush.coverage && Math.abs(brush.scale - scale) < 1e-6) return
    brush.scale = scale
    const source = brush.sources.coverage
    const width = Math.round(source.width * scale)
    const height = Math.round(source.height * scale)
    const out = canvas(width, height)
    out.ctx.imageSmoothingQuality = "high"
    out.ctx.drawImage(source, 0, 0, width, height)
    brush.coverage = out
  }

  private wake() {
    if (this.frame || this.ticking || !this.visible || this.destroyed) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  private sleep() {
    if (!this.frame) return
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private tick = (time: number) => {
    this.frame = 0
    this.ticking = true
    const start = performance.now()
    try {
      this.step(time)
    } finally {
      this.ticking = false
      const cost = performance.now() - start
      this.onFrame?.(cost)
      this.adapt(cost)
    }
  }

  private adapt(cost: number) {
    this.frameCost += (cost - this.frameCost) * 0.2
    if (this.frameCost > BRUSH.budget)
      this.sliceLength = Math.min(BRUSH.maxSlice, this.sliceLength * 1.15)
    else if (this.frameCost < BRUSH.budget * 0.4)
      this.sliceLength = Math.max(BRUSH.slice, this.sliceLength * 0.97)
  }

  private step(time: number) {
    const dt = clamp((time - this.last) / 1000, 0, 1 / 20)
    this.last = time
    this.resetDirty()

    let stroke = this.stroke
    if (stroke && !stroke.dab && !stroke.ending && !this.touching) {
      const idle = (performance.now() - this.pointerTime) / 1000
      const speed = Math.hypot(this.pointerVX, this.pointerVY) * this.cssScale
      if (this.pointerTime < 0 || idle > BRUSH.rest || speed < BRUSH.stopSpeed)
        this.end()
    }
    if (stroke) {
      if (stroke.dab)
        this.advanceDab(stroke, this.reducedMotion ? BRUSH.dabTime : dt)
      else if (stroke.ending)
        this.advanceTail(stroke, this.reducedMotion ? stroke.tailTime : dt)
      else this.advancePen(dt)
    }
    if (this.stroke) this.drawHead(this.stroke)
    this.composite()

    stroke = this.stroke
    if (stroke?.done) {
      this.stroke = null
      return
    }

    if (
      stroke &&
      (stroke.dab ||
        stroke.ending ||
        !this.settled() ||
        this.queue.length > 0 ||
        !this.touching)
    )
      this.frame = requestAnimationFrame(this.tick)
  }

  private settled() {
    return (
      Math.abs(this.targetX - this.penX) < 0.2 &&
      Math.abs(this.targetY - this.penY) < 0.2 &&
      Math.abs(this.velX) < 2 &&
      Math.abs(this.velY) < 2
    )
  }

  private finishStroke() {
    const stroke = this.stroke
    if (!stroke) return
    this.resetDirty()
    if (stroke.dab) this.advanceDab(stroke, BRUSH.dabTime)
    else {
      if (!stroke.ending) this.end()
      if (stroke.ending) this.advanceTail(stroke, stroke.tailTime)
    }
    this.composite()
    this.stroke = null
  }

  private advancePen(dt: number) {
    const queue = this.queue
    const count = queue.length / 2
    let total = 0
    let px = this.targetX
    let py = this.targetY
    const lengths: number[] = []
    for (let i = 0; i < count; i++) {
      total += Math.hypot(queue[i * 2] - px, queue[i * 2 + 1] - py)
      lengths.push(total)
      px = queue[i * 2]
      py = queue[i * 2 + 1]
    }
    const fromX = this.targetX
    const fromY = this.targetY

    const k = BRUSH.stiffness * BRUSH.stiffness
    const c = 2 * BRUSH.damping * BRUSH.stiffness
    const steps = Math.max(1, Math.ceil(dt * BRUSH.stepRate))
    const h = dt / steps
    let segment = 0

    for (let s = 1; s <= steps; s++) {
      if (count > 0) {
        const along = (total * s) / steps
        while (segment < count - 1 && lengths[segment] < along) segment++
        const startLength = segment === 0 ? 0 : lengths[segment - 1]
        const ax = segment === 0 ? fromX : queue[segment * 2 - 2]
        const ay = segment === 0 ? fromY : queue[segment * 2 - 1]
        const span = lengths[segment] - startLength
        const f = span > 0 ? (along - startLength) / span : 1
        this.targetX = ax + (queue[segment * 2] - ax) * f
        this.targetY = ay + (queue[segment * 2 + 1] - ay) * f
      }

      this.velX += (k * (this.targetX - this.penX) - c * this.velX) * h
      this.velY += (k * (this.targetY - this.penY) - c * this.velY) * h
      const x0 = this.penX
      const y0 = this.penY
      this.penX += this.velX * h
      this.penY += this.velY * h

      const stroke = this.stroke
      if (!stroke) break
      this.walk(stroke, x0, y0, this.penX, this.penY)
      if (stroke.broken) this.restroke()
    }
    if (count > 0) {
      this.targetX = queue[count * 2 - 2]
      this.targetY = queue[count * 2 - 1]
    }
    queue.length = 0
  }

  private restroke() {
    const stroke = this.stroke
    if (!stroke) return
    stroke.broken = false

    const { penX, penY, velX, velY, targetX, targetY } = this
    this.end(stroke.brush.style.breakEnd)
    this.advanceTail(stroke, stroke.tailTime)
    this.composite()
    Object.assign(this, { penX, penY, velX, velY, targetX, targetY })
    const speed = Math.hypot(this.velX, this.velY) || 1
    const next = this.beginStroke(
      this.penX,
      this.penY,
      false,
      stroke.brush,
      this.velX / speed,
      this.velY / speed
    )
    next.u = this.stripLength(stroke.brush) * stroke.brush.style.restrokeStart
    this.stroke = next
    this.resetDirty()
  }

  private advanceTail(stroke: Stroke, dt: number) {
    const from = stroke.tailClock / stroke.tailTime
    stroke.tailClock = Math.min(stroke.tailTime, stroke.tailClock + dt)
    const to = stroke.tailClock / stroke.tailTime
    const x0 = this.penX
    const y0 = this.penY
    const d = easeOut(to) * stroke.tailLength
    this.penX = stroke.tailX + stroke.hx * d
    this.penY = stroke.tailY + stroke.hy * d

    const speed =
      dt > 0
        ? (3 * (1 - (from + to) / 2) ** 2 * stroke.tailLength) / stroke.tailTime
        : 0
    this.velX = stroke.hx * speed
    this.velY = stroke.hy * speed
    this.targetX = this.penX
    this.targetY = this.penY
    this.walk(stroke, x0, y0, this.penX, this.penY)
    if (to >= 1) stroke.done = true
  }

  private advanceDab(stroke: Stroke, dt: number) {
    const from = stroke.dabTime / BRUSH.dabTime
    stroke.dabTime = Math.min(BRUSH.dabTime, stroke.dabTime + dt)
    const to = stroke.dabTime / BRUSH.dabTime
    const point = (t: number) => {
      const d = (easeOut(t) - 0.5) * stroke.dabLength
      return [stroke.originX + stroke.hx * d, stroke.originY + stroke.hy * d]
    }
    const [x0, y0] = point(from)
    const [x1, y1] = point(to)
    this.walk(stroke, x0, y0, x1, y1)
    if (to >= 1) stroke.done = true
  }

  private walk(stroke: Stroke, x0: number, y0: number, x1: number, y1: number) {
    if (!stroke.started) {
      const d = Math.hypot(x1 - stroke.originX, y1 - stroke.originY)
      if (d * this.cssScale < BRUSH.dragThreshold) return
      stroke.started = true
      stroke.hx = (x1 - stroke.originX) / d
      stroke.hy = (y1 - stroke.originY) / d
      x0 = stroke.originX
      y0 = stroke.originY
    }

    const length = Math.hypot(x1 - x0, y1 - y0)
    if (length === 0) return
    const dx = (x1 - x0) / length
    const dy = (y1 - y0) / length
    let walked = 0

    let guard = 4096
    while (stroke.toNext <= length - walked && guard-- > 0) {
      walked += stroke.toNext
      this.slice(
        stroke,
        x0 + dx * walked,
        y0 + dy * walked,
        dx,
        dy,
        stroke.spacing
      )
      if (stroke.done || stroke.broken) return
    }
    stroke.toNext -= length - walked
  }

  private roundness(stroke: Stroke, stripHeight: number, x: number, y: number) {
    const round = stroke.brush.style.round
    if (!round) return 1
    const arc = (t: number) =>
      Math.sqrt(Math.max(0, 1 - (1 - clamp(t, 0, 1)) ** 2))
    if (stroke.dab) {
      const q = stroke.dabTime / BRUSH.dabTime
      return (
        round.floor +
        (1 - round.floor) * Math.sqrt(Math.sin(Math.PI * clamp(q, 0, 1)))
      )
    }
    const radius = round.cap * (stripHeight / 2) * stroke.brush.style.painted
    let envelope = round.floor + (1 - round.floor) * arc(stroke.travel / radius)
    if (stroke.ending && stroke.tailLength > 0) {
      const along =
        ((x - stroke.tailX) * stroke.hx + (y - stroke.tailY) * stroke.hy) /
        stroke.tailLength

      envelope *= 0.06 + 0.94 * arc(1 - along)
    }
    const seed =
      (stroke.originX * 12.9898 + stroke.originY * 78.233) % (2 * Math.PI)
    const t = (stroke.travel * this.cssScale) / round.period
    const swell =
      0.6 * Math.sin(t + seed) + 0.4 * Math.sin(1.73 * t + 2.1 * seed)
    return envelope * (1 + round.swell * swell)
  }

  private slice(
    stroke: Stroke,
    x: number,
    y: number,
    dx: number,
    dy: number,
    ds: number
  ) {
    const brush = stroke.brush
    const strip = brush.coverage
    if (!strip) {
      stroke.toNext = this.sliceLength / 2
      return
    }
    const style = brush.style
    const stripLength = this.stripLength(brush)
    const stripHeight = strip.element.height

    const speed = Math.hypot(this.velX, this.velY) * this.cssScale
    const pressure = stroke.dab
      ? 1
      : 1 -
        BRUSH.thinning *
          smooth(clamp((speed - BRUSH.slow) / (BRUSH.fast - BRUSH.slow), 0, 1))
    stroke.pressure +=
      (pressure - stroke.pressure) *
      (1 - Math.exp(-(ds * this.cssScale) / BRUSH.pressureEase))
    const phase = (stroke.travel * this.cssScale) / BRUSH.wobblePeriod
    const p =
      stroke.pressure *
      (1 +
        BRUSH.wobble *
          (0.6 * Math.sin(phase) + 0.4 * Math.sin(2.3 * phase + 1.7))) *
      this.roundness(stroke, stripHeight, x, y)
    const halfWidth = (stripHeight / 2) * p * style.painted

    let turn = 0
    if (!stroke.dab && !stroke.ending) {
      const delta = Math.atan2(
        stroke.hx * dy - stroke.hy * dx,
        stroke.hx * dx + stroke.hy * dy
      )
      if (
        stroke.travel * this.cssScale > BRUSH.breakAfter &&
        Math.abs(delta) > (BRUSH.breakAngle * Math.PI) / 180
      ) {
        stroke.broken = true
        return
      }
      const limit = ds / (BRUSH.minRadius * halfWidth)
      turn = clamp(
        delta * (1 - Math.exp(-(ds * this.cssScale) / BRUSH.turn)),
        -limit,
        limit
      )
      const cos = Math.cos(turn)
      const sin = Math.sin(turn)
      const hx = stroke.hx * cos - stroke.hy * sin
      stroke.hy = stroke.hx * sin + stroke.hy * cos
      stroke.hx = hx
    }

    stroke.travel += ds
    const entry =
      !stroke.dab && !stroke.ending && stroke.u < stripLength * style.entryEnd
    const rate = stroke.dab ? BRUSH.dabSquash : entry ? style.entrySquash : 1
    stroke.u += ds * rate
    const loopEnd = stripLength * style.strip.loopEnd
    if (!stroke.dab && !stroke.ending && stroke.u >= loopEnd) {
      stroke.u -= loopEnd - stripLength * style.strip.starts[stroke.patch]
      stroke.patch = randomPatch(style.strip)
    }
    if (stroke.dab && stroke.u >= stripLength * style.end) {
      stroke.done = true
      return
    }

    const half = this.sliceLength / 2
    const sway = stroke.dab
      ? 0
      : BRUSH.sway * stripHeight * Math.sin(0.7 * phase + 0.4)
    const sx = x - stroke.hy * sway
    const sy = y + stroke.hx * sway
    this.drawSlice(stroke, rate, sx, sy, p)
    if (style.round) {
      stroke.headX = sx
      stroke.headY = sy
      stroke.headP = p
    }

    const hh = (stripHeight / 2) * p
    const ex = Math.abs(stroke.hx) * half + Math.abs(stroke.hy) * hh + 2
    const ey = Math.abs(stroke.hy) * half + Math.abs(stroke.hx) * hh + 2
    this.include(sx - ex, sy - ey, sx + ex, sy + ey)

    const curvature = ds > 0 ? Math.abs(turn) / ds : 0
    stroke.spacing = Math.max(0.75, half / (1 + hh * curvature))
    stroke.toNext = stroke.spacing
  }

  private drawHead(stroke: Stroke) {
    const round = stroke.brush.style.round
    const strip = stroke.brush.coverage
    if (
      !round ||
      !strip ||
      stroke.dab ||
      stroke.ending ||
      stroke.headP === undefined
    )
      return

    if (stroke.headDrawnU === stroke.u) return
    stroke.headDrawnU = stroke.u
    const stripHeight = strip.element.height
    const stripLength = this.stripLength(stroke.brush)
    const length = Math.ceil(
      round.head * (stripHeight / 2) * stroke.brush.style.painted
    )
    if (length < 2 || length >= stripLength) return
    if (!this.headMask) this.headMask = buildHeadMask()
    const mask = this.headMask
    if (
      !this.headScratch ||
      this.headScratch.element.width < length ||
      this.headScratch.element.height < stripHeight
    )
      this.headScratch = canvas(
        Math.max(length, this.headScratch?.element.width ?? 0),
        stripHeight,
        true
      )

    const style = stroke.brush.style
    const rate = stroke.u < stripLength * style.entryEnd ? style.entrySquash : 1
    const start = this.sliceLength / 2
    const sourceLength = length * rate
    let lo = 0
    let hi = stripLength
    let su = stroke.u + start * rate
    const patch = style.strip.patch * stroke.brush.scale
    const patchStart = stripLength * style.strip.loopEnd - patch
    if (patch > 0 && su >= patchStart) {
      lo = stripLength + patch * stroke.patch
      hi = lo + patch
      su = lo + (su - patchStart)
    } else if (patch === 0) {
      const loopEnd = stripLength * style.strip.loopEnd
      if (su >= loopEnd) su -= loopEnd - stripLength * style.strip.starts[0]
    }
    const sx = clamp(su, lo, Math.max(lo, hi - sourceLength))
    const width = Math.min(sourceLength, hi - sx)
    const scratch = this.headScratch.ctx
    scratch.globalCompositeOperation = "copy"
    scratch.drawImage(
      strip.element,
      sx,
      0,
      width,
      stripHeight,
      0,
      0,
      length,
      stripHeight
    )
    scratch.globalCompositeOperation = "destination-in"
    scratch.drawImage(mask, 0, 0, length, stripHeight)

    const x = stroke.headX ?? 0
    const y = stroke.headY ?? 0
    const p = stroke.headP
    const flip = stroke.flip
    const ctx = this.mask.ctx
    ctx.globalCompositeOperation = "lighten"
    ctx.setTransform(
      stroke.hx,
      stroke.hy,
      -stroke.hy * flip * p,
      stroke.hx * flip * p,
      x,
      y
    )
    ctx.drawImage(
      this.headScratch.element,
      0,
      0,
      length,
      stripHeight,
      start,
      -stripHeight / 2,
      length,
      stripHeight
    )
    const reach = start + length
    const hh = (stripHeight / 2) * p
    const ex = Math.abs(stroke.hx) * reach + Math.abs(stroke.hy) * hh + 2
    const ey = Math.abs(stroke.hy) * reach + Math.abs(stroke.hx) * hh + 2
    this.include(x - ex, y - ey, x + ex, y + ey)
  }

  private drawSlice(
    stroke: Stroke,
    rate: number,
    x: number,
    y: number,
    p: number
  ) {
    const brush = stroke.brush
    if (!brush.coverage) return
    if (brush.style.tooth) p *= this.mediumWidth(stroke)
    const stripHeight = brush.coverage.element.height
    const slice = this.sliceLength
    const half = slice / 2
    const sourceWidth = slice * rate
    let source: HTMLCanvasElement = brush.coverage.element
    let lo = 0
    let hi = this.stripLength(brush)
    let su = stroke.u
    if (stroke.ending && this.tail) {
      source = this.tail.element
      su = stroke.u - stroke.tailU
      hi = TAIL
    } else if (!stroke.dab) {
      const layout = brush.style.strip
      const patch = layout.patch * brush.scale
      const patchStart = this.stripLength(brush) * layout.loopEnd - patch
      if (patch > 0 && su >= patchStart) {
        lo = this.stripLength(brush) + patch * stroke.patch
        hi = lo + patch
        su = lo + (su - patchStart)
      }
    }
    const sx = clamp(su - sourceWidth / 2, lo, hi - sourceWidth)
    const flip = stroke.flip
    const ctx = this.mask.ctx
    ctx.setTransform(
      stroke.hx,
      stroke.hy,
      -stroke.hy * flip * p,
      stroke.hx * flip * p,
      x,
      y
    )
    ctx.drawImage(
      source,
      sx,
      0,
      sourceWidth,
      stripHeight,
      -half,
      -stripHeight / 2,
      slice,
      stripHeight
    )
  }

  setMedium(id: MediumId, settings: StrokeSettings) {
    this.mediums[id] = { ...settings }
    const brush = this.brushes[id]
    if (!brush) return
    brush.style = {
      ...STYLES[id],
      scale: settings.size,
      scaleNarrow: settings.size * 0.75,
      endMin: settings.endMin,
      endMax: Math.max(settings.endMin, settings.endMax),
      entrySquash: settings.entrySpeed,
      tooth: { scale: settings.grainScale, shift: settings.grainShift }
    }
  }

  clear() {
    this.stroke = null
    this.display.globalCompositeOperation = "source-over"
    this.display.drawImage(this.layers.base, 0, 0, this.width, this.height)
    for (const cloud of this.clouds) {
      cloud.surface.display.globalCompositeOperation = "source-over"
      cloud.surface.display.drawImage(cloud.surface.base, 0, 0)
    }
  }

  reset() {
    if (this.resetFrame) cancelAnimationFrame(this.resetFrame)
    this.resetFrame = 0
    this.stroke = null
    if (this.reducedMotion || this.destroyed) {
      this.clear()
      return
    }
    this.snapshot.ctx.globalCompositeOperation = "source-over"
    this.snapshot.ctx.drawImage(this.display.canvas, 0, 0)
    for (const cloud of this.clouds)
      cloud.surface.snapshot.getContext("2d")?.drawImage(cloud.element, 0, 0)
    const start = performance.now()
    const display = this.display
    const fade = (time: number) => {
      const t = clamp((time - start) / 1000 / RESET_TIME, 0, 1)
      display.globalCompositeOperation = "source-over"
      display.globalAlpha = 1
      display.drawImage(this.snapshot.element, 0, 0)
      display.globalAlpha = easeOut(t)
      display.drawImage(this.layers.base, 0, 0, this.width, this.height)
      display.globalAlpha = 1
      for (const { surface } of this.clouds) {
        surface.display.globalAlpha = 1
        surface.display.drawImage(surface.snapshot, 0, 0)
        surface.display.globalAlpha = easeOut(t)
        surface.display.drawImage(surface.base, 0, 0)
        surface.display.globalAlpha = 1
      }
      this.resetFrame = t < 1 ? requestAnimationFrame(fade) : 0
    }
    this.resetFrame = requestAnimationFrame(fade)
  }

  private strokeRandom(stroke: Stroke, seed: number, salt: number) {
    if (seed <= 0)
      return hashNumber(stroke.originX * 0.731 + stroke.originY * 1.37 + salt)
    return hashNumber(
      seed * 97.13 +
        Math.round(stroke.originX) * 0.31 +
        Math.round(stroke.originY) * 0.57 +
        salt
    )
  }

  private mediumWidth(stroke: Stroke) {
    const settings = this.mediums[stroke.brush.id as MediumId]
    if (!settings) return 1
    if (this.mediumState.stroke !== stroke) {
      this.mediumState.stroke = stroke
      this.mediumState.width = 1
      this.mediumState.jitter =
        1 - settings.widthJitter * this.strokeRandom(stroke, settings.seed, 1)
    }
    const speed = Math.hypot(this.velX, this.velY) * this.cssScale
    const span = Math.max(1, settings.thinTo - settings.thinFrom)
    const target = stroke.dab
      ? 1
      : 1 -
        settings.speedThin *
          smooth(clamp((speed - settings.thinFrom) / span, 0, 1))
    this.mediumState.width += (target - this.mediumState.width) * 0.15
    return clamp(this.mediumState.width * this.mediumState.jitter, 0.05, 1)
  }

  private mediumTile(
    color: CanvasImageSource,
    scale: number,
    tx: number,
    ty: number,
    w: number,
    h: number,
    surface: Surface = this.main
  ) {
    const { ox, oy } = surface
    const stroke = this.stroke
    const brush = stroke?.brush ?? this.warming
    const settings = brush ? this.mediums[brush.id as MediumId] : undefined
    if (!this.grainTile) this.grainTile = canvas(TILE, TILE)
    const grain = this.grainTile.ctx
    grain.globalCompositeOperation = "source-over"
    grain.drawImage(this.mask.element, tx + ox, ty + oy, w, h, 0, 0, w, h)
    if (settings && settings.coverage < 1) {
      const g = Math.round(clamp(settings.coverage, 0, 1) * 255)
      grain.globalCompositeOperation = "multiply"
      grain.fillStyle = `rgb(${g},${g},${g})`
      grain.fillRect(0, 0, w, h)
    }
    const toothSource = brush?.sources.tooth
    const tooth = brush?.style.tooth
    const skip = settings ? settings.skip : 1
    if (toothSource && tooth && skip > 0) {
      const pattern = grain.createPattern(toothSource, "repeat")
      if (pattern) {
        const angle = stroke
          ? this.strokeRandom(stroke, settings?.seed ?? 0, 2) * Math.PI * 2
          : 0
        const shift = (Math.cos(angle) * tooth.shift) / this.cssScale
        const shiftY = (Math.sin(angle) * tooth.shift) / this.cssScale
        pattern.setTransform(
          new DOMMatrix()
            .translate(-(tx + ox) + shift, -(ty + oy) + shiftY)
            .scale(Math.max(0.25, tooth.scale / this.cssScale))
        )
        grain.globalCompositeOperation = "color-burn"
        grain.globalAlpha = clamp(skip, 0, 1)
        grain.fillStyle = pattern
        grain.fillRect(0, 0, w, h)
        grain.globalAlpha = 1
      }
    }
    grain.globalCompositeOperation = "source-over"
    const coverage = this.grainTile.element

    const tint = this.colorTile.ctx
    const inverse = this.inverseTile.ctx
    const display = surface.display

    inverse.globalCompositeOperation = "source-over"
    inverse.drawImage(coverage, 0, 0, w, h, 0, 0, w, h)
    inverse.globalCompositeOperation = "difference"
    inverse.fillStyle = "#fff"
    inverse.fillRect(0, 0, w, h)

    tint.globalCompositeOperation = "source-over"
    tint.drawImage(
      color,
      tx * scale,
      ty * scale,
      w * scale,
      h * scale,
      0,
      0,
      w,
      h
    )
    if (settings && settings.saturation < 1) {
      tint.globalCompositeOperation = "saturation"
      tint.globalAlpha = clamp(1 - settings.saturation, 0, 1)
      tint.fillStyle = "#808080"
      tint.fillRect(0, 0, w, h)
      tint.globalAlpha = 1
    }
    if (settings && settings.pale > 0) {
      tint.globalCompositeOperation = "screen"
      tint.globalAlpha = clamp(settings.pale, 0, 1)
      tint.drawImage(this.inverseTile.element, 0, 0, w, h, 0, 0, w, h)
      tint.globalAlpha = 1
    }
    tint.globalCompositeOperation = "multiply"
    tint.drawImage(coverage, 0, 0, w, h, 0, 0, w, h)
    tint.globalCompositeOperation = "source-over"
    display.globalCompositeOperation = "source-over"
    display.drawImage(surface.snapshot, tx, ty, w, h, tx, ty, w, h)
    display.globalCompositeOperation = "multiply"
    display.drawImage(this.inverseTile.element, 0, 0, w, h, tx, ty, w, h)
    display.globalCompositeOperation = "lighter"
    display.drawImage(this.colorTile.element, 0, 0, w, h, tx, ty, w, h)
    display.globalCompositeOperation = "source-over"
  }

  private resetDirty() {
    this.minX = Number.POSITIVE_INFINITY
    this.minY = Number.POSITIVE_INFINITY
    this.maxX = Number.NEGATIVE_INFINITY
    this.maxY = Number.NEGATIVE_INFINITY
    const ctx = this.mask.ctx
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = "lighten"
  }

  private include(x0: number, y0: number, x1: number, y1: number) {
    this.minX = Math.min(this.minX, x0)
    this.minY = Math.min(this.minY, y0)
    this.maxX = Math.max(this.maxX, x1)
    this.maxY = Math.max(this.maxY, y1)
  }

  private composite() {
    const mask = this.mask.ctx
    mask.setTransform(1, 0, 0, 1, 0, 0)
    mask.globalCompositeOperation = "source-over"
    const stroke = this.stroke
    if (this.maxX < this.minX || !stroke) return

    const pad = 2
    const x0 = Math.max(0, Math.floor(this.minX) - pad)
    const y0 = Math.max(0, Math.floor(this.minY) - pad)
    const x1 = Math.min(this.width, Math.ceil(this.maxX) + pad)
    const y1 = Math.min(this.height, Math.ceil(this.maxY) + pad)
    if (x1 <= x0 || y1 <= y0) return
    const bounds = this.strokeBounds
    this.strokeBounds = bounds
      ? [
          Math.min(bounds[0], x0),
          Math.min(bounds[1], y0),
          Math.max(bounds[2], x1),
          Math.max(bounds[3], y1)
        ]
      : [x0, y0, x1, y1]
    const mode = stroke.brush.style.composite
    this.compositeRect(mode, stroke.color, x0, y0, x1, y1, this.main)
    for (const cloud of this.clouds) {
      const surface = cloud.surface
      surface.ox = cloud.x + cloud.locked
      const cx0 = Math.max(0, x0 - surface.ox)
      const cy0 = Math.max(0, y0 - surface.oy)
      const cx1 = Math.min(cloud.width, x1 - surface.ox)
      const cy1 = Math.min(cloud.height, y1 - surface.oy)
      if (cx1 > cx0 && cy1 > cy0)
        this.compositeRect(mode, stroke.color, cx0, cy0, cx1, cy1, surface)
    }
  }

  private compositeRect(
    mode: BrushStyle["composite"],
    colorIndex: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    surface: Surface = this.main
  ) {
    const color = surface.colors[colorIndex]
    const scale = surface.scale
    const tint = this.colorTile.ctx
    const inverse = this.inverseTile.ctx
    const display = surface.display
    const snapshot = surface.snapshot
    const mask = this.mask.element

    const { ox, oy } = surface
    if (mode === "glaze" && this.paper && !this.paperPattern)
      this.paperPattern = tint.createPattern(this.paper, "repeat")
    const paper = mode === "glaze" ? this.paperPattern : null
    const paperScale = Math.max(1, BRUSH.paper / this.cssScale)

    for (let ty = y0; ty < y1; ty += TILE) {
      for (let tx = x0; tx < x1; tx += TILE) {
        const w = Math.min(TILE, x1 - tx)
        const h = Math.min(TILE, y1 - ty)

        if (mode === "glaze") {
          tint.globalCompositeOperation = "source-over"
          tint.drawImage(
            color,
            tx * scale,
            ty * scale,
            w * scale,
            h * scale,
            0,
            0,
            w,
            h
          )
          tint.globalCompositeOperation = "difference"
          tint.fillStyle = "#fff"
          tint.fillRect(0, 0, w, h)
          tint.globalCompositeOperation = "multiply"
          tint.drawImage(mask, tx + ox, ty + oy, w, h, 0, 0, w, h)
          if (paper) {
            this.paperMatrix.a = paperScale
            this.paperMatrix.d = paperScale
            this.paperMatrix.e = -(tx + ox)
            this.paperMatrix.f = -(ty + oy)
            paper.setTransform(this.paperMatrix)
            tint.fillStyle = paper
            tint.fillRect(0, 0, w, h)
          }
          tint.globalCompositeOperation = "difference"
          tint.fillStyle = "#fff"
          tint.fillRect(0, 0, w, h)

          display.globalCompositeOperation = "source-over"
          display.drawImage(snapshot, tx, ty, w, h, tx, ty, w, h)
          display.globalCompositeOperation = "multiply"
          display.drawImage(this.colorTile.element, 0, 0, w, h, tx, ty, w, h)
          continue
        }

        if (mode === "tooth") {
          this.mediumTile(color, scale, tx, ty, w, h, surface)
          continue
        }

        tint.globalCompositeOperation = "source-over"
        tint.drawImage(
          color,
          tx * scale,
          ty * scale,
          w * scale,
          h * scale,
          0,
          0,
          w,
          h
        )
        tint.globalCompositeOperation = "multiply"
        tint.drawImage(mask, tx + ox, ty + oy, w, h, 0, 0, w, h)

        inverse.globalCompositeOperation = "source-over"
        inverse.drawImage(mask, tx + ox, ty + oy, w, h, 0, 0, w, h)
        inverse.globalCompositeOperation = "difference"
        inverse.fillStyle = "#fff"
        inverse.fillRect(0, 0, w, h)

        display.globalCompositeOperation = "source-over"
        display.drawImage(snapshot, tx, ty, w, h, tx, ty, w, h)
        display.globalCompositeOperation = "multiply"
        display.drawImage(this.inverseTile.element, 0, 0, w, h, tx, ty, w, h)
        display.globalCompositeOperation = "lighter"
        display.drawImage(this.colorTile.element, 0, 0, w, h, tx, ty, w, h)
      }
    }
    display.globalCompositeOperation = "source-over"
  }
}

function createDryOut() {
  const size = 256
  const element = document.createElement("canvas")
  element.width = size
  element.height = size
  const ctx = context2d(element)
  if (!ctx) return element
  const image = ctx.createImageData(size, size)
  let seed = 1
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const cells = 28
  const lattice = Array.from({ length: cells + 2 }, random)
  for (let y = 0; y < size; y++) {
    const s = y / (size - 1)
    const f = s * cells
    const i = Math.floor(f)
    const clump = lattice[i] + (lattice[i + 1] - lattice[i]) * smooth(f - i)
    const edge = 1 - Math.abs(2 * s - 1) ** 1.6

    const out = 0.25 + 0.75 * (0.5 * clump + 0.5 * edge)
    for (let x = 0; x < size; x++) {
      const t = x / (size - 1)
      const grain = random() * 2 - 1
      let v = clamp((out + 0.08 * grain - t) / 0.04, 0, 1)

      const dry = clamp((t - out + 0.3) / 0.3, 0, 1)
      if (random() < dry * 0.6) v = 0
      const value = Math.round(v * 255)
      const o = (y * size + x) * 4
      image.data[o] = value
      image.data[o + 1] = value
      image.data[o + 2] = value
      image.data[o + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return element
}

function clamp(value: number, min: number, max: number) {
  return value < min ? min : value > max ? max : value
}

function randomPatch(layout: StripLayout) {
  return Math.floor(Math.random() * layout.starts.length)
}

function hashNumber(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

function easeOut(t: number) {
  return 1 - (1 - t) ** 3
}
