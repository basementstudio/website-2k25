import { canvasFormat, onGPUError, requestGPUDevice } from "./gpu"
import { addToLoop } from "./loop"
import {
  getWaterPipelines,
  PARAMS_SIZE,
  PARAMS_STRIDE,
  type WaterPipelines
} from "./pipelines"
import {
  depthScale,
  makeStroke,
  MAX_STROKES,
  type Options,
  solverId,
  STEP,
  type Stroke,
  toSurface,
  windSpectrum
} from "./settings"

export type WaterSimulation = {
  loadImage(source: Promise<HTMLImageElement>): Promise<void>
  dispose(): void
}

const ITERATIONS = 16
const MAX_STEPS = 4
const MIN_FRAME_TIME = 0.75 / 60
const PARAM_FLOATS = PARAMS_SIZE / 4
const SLOT_FLOATS = PARAMS_STRIDE / 4
const FIELDS = 8
const isHeight = (index: number) => index === 5 || index === 6

export function decodeImage(source: string) {
  const image = new Image()
  image.src = source
  return image.decode().then(() => image)
}

function webgpuContext(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgpu")
  if (!context) throw new Error("Unable to initialize the water canvas.")
  return context
}

export async function createWaterSimulation(
  canvas: HTMLCanvasElement,
  track: HTMLElement,
  initial: Options,
  onError: (message: string) => void
): Promise<WaterSimulation> {
  const device = await requestGPUDevice()
  const context = webgpuContext(canvas)
  context.configure({ device, format: canvasFormat(), alphaMode: "opaque" })
  const gpu = getWaterPipelines(device)
  let pipelines: WaterPipelines | undefined
  let disposed = false
  const unsubscribe = onGPUError(fail)
  function fail(message: string) {
    if (disposed) return
    dispose()
    onError(message)
  }
  const uniform = device.createBuffer({
    label: "water params",
    size: PARAMS_STRIDE * (MAX_STEPS + 1),
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  })
  const strokeBuffer = device.createBuffer({
    label: "water strokes",
    size: MAX_STROKES * 32,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  })
  const fineWavesBuffer = device.createBuffer({
    label: "water fine waves",
    size: 12 * 16,
    usage: GPUBufferUsage.STORAGE
  })
  const fineWavesGroup = device.createBindGroup({
    layout: gpu.layouts.fineWaves,
    entries: [
      { binding: 0, resource: { buffer: uniform, size: PARAMS_SIZE } },
      { binding: 1, resource: { buffer: fineWavesBuffer } }
    ]
  })
  const uniformData = new Float32Array(SLOT_FLOATS * (MAX_STEPS + 1))
  const strokeData = new Float32Array(MAX_STROKES * 8)
  const motion = matchMedia("(prefers-reduced-motion: reduce)")

  const options = initial
  const spectrum = windSpectrum(initial.seed)
  let nx = 0
  let ny = 0
  let aspect = 1
  let trackHeight = 1
  let gridAspect = 0
  let drawingScale = 1
  let fields: GPUTexture[] = []
  let zeros: Uint16Array<ArrayBuffer> | undefined
  let advectGroup: GPUBindGroup
  let divergenceGroup: GPUBindGroup
  let projectGroup: GPUBindGroup
  let renderGroup: GPUBindGroup
  let pressureGroups: GPUBindGroup[] = []
  let surfaceGroups: GPUBindGroup[] = []
  let deriveGroups: GPUBindGroup[] = []
  let heightIndex = 0
  let imageTexture: GPUTexture | null = null
  let imageAspect = 1.5
  let decoded: HTMLImageElement | null = null
  let imageRequest = 0
  let visible = false
  let dirty = true
  let previousTime = 0
  let simTime = 0
  let accumulator = 0
  let pristine = true
  let strokes: Stroke[] = []
  let lastPointer: { pos: [number, number]; time: number } | null = null

  const group = (
    input: GPUTexture,
    aux: GPUTexture,
    out: GPUTexture,
    surface = false
  ) =>
    device.createBindGroup({
      layout: surface ? gpu.layouts.surface : gpu.layouts.compute,
      entries: [
        { binding: 0, resource: { buffer: uniform, size: PARAMS_SIZE } },
        { binding: 1, resource: gpu.sampler },
        { binding: 2, resource: input.createView() },
        { binding: 3, resource: aux.createView() },
        { binding: 4, resource: out.createView() },
        { binding: 5, resource: { buffer: strokeBuffer } }
      ]
    })

  function bindRender() {
    if (!imageTexture || !fields.length) return
    renderGroup = device.createBindGroup({
      layout: gpu.layouts.render,
      entries: [
        { binding: 0, resource: { buffer: uniform, size: PARAMS_SIZE } },
        { binding: 1, resource: gpu.sampler },
        { binding: 2, resource: fields[0].createView() },
        { binding: 3, resource: imageTexture.createView() },
        { binding: 4, resource: fields[7].createView() },
        { binding: 5, resource: { buffer: fineWavesBuffer } },
        { binding: 6, resource: imageTexture.createView() }
      ]
    })
  }

  function reset() {
    if (disposed) return
    if (!pristine && nx) {
      zeros ??= new Uint16Array(nx * ny * 4)
      for (const field of fields)
        device.queue.writeTexture(
          { texture: field },
          zeros,
          { bytesPerRow: nx * 8 },
          { width: nx, height: ny }
        )
      pristine = true
    }
    heightIndex = 0
    simTime = 0
    accumulator = 0
    strokes = []
    lastPointer = null
    dirty = true
  }

  function resize() {
    if (disposed) return
    const rect = track.getBoundingClientRect()
    aspect = rect.width / Math.max(1, rect.height)
    trackHeight = Math.max(1, rect.height)
    const scale = Math.min(
      window.devicePixelRatio || 1,
      1.5,
      Math.sqrt(1_800_000 / Math.max(1, rect.width * rect.height))
    )
    const width = Math.max(1, Math.floor(rect.width * scale))
    const height = Math.max(1, Math.floor(rect.height * scale))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    drawingScale = canvas.width / Math.max(rect.width, 1)
    const nextX = Math.max(
      32,
      Math.round((options.resolution * Math.min(1, aspect)) / 8) * 8
    )
    const depth = depthScale(options.settings.perspective)
    const nextY = Math.max(
      32,
      Math.round((options.resolution * depth) / Math.max(1, aspect) / 8) * 8
    )
    if (nextX !== nx || nextY !== ny || Math.abs(aspect - gridAspect) > 0.05) {
      if (nextX !== nx || nextY !== ny) {
        for (const field of fields) field.destroy()
        fields = Array.from({ length: FIELDS }, (_, i) =>
          device.createTexture({
            label: `water field ${i}`,
            size: [nextX, nextY],
            format: isHeight(i) ? "rg32float" : "rgba16float",
            usage:
              GPUTextureUsage.TEXTURE_BINDING |
              GPUTextureUsage.STORAGE_BINDING |
              GPUTextureUsage.COPY_SRC |
              GPUTextureUsage.COPY_DST
          })
        )
        zeros = undefined
        pristine = true
        advectGroup = group(fields[0], fields[0], fields[1])
        divergenceGroup = group(fields[1], fields[0], fields[2])
        pressureGroups = [
          group(fields[3], fields[2], fields[4]),
          group(fields[4], fields[2], fields[3])
        ]
        projectGroup = group(fields[1], fields[3], fields[0])
        surfaceGroups = [
          group(fields[5], fields[0], fields[6], true),
          group(fields[6], fields[0], fields[5], true)
        ]
        deriveGroups = [
          group(fields[5], fields[0], fields[7]),
          group(fields[6], fields[0], fields[7])
        ]
        bindRender()
      }
      nx = nextX
      ny = nextY
      gridAspect = aspect
      reset()
    }
    dirty = true
  }

  function rasterize(image: HTMLImageElement) {
    const ratio = Math.min(
      1,
      1600 / Math.max(image.naturalWidth, image.naturalHeight)
    )
    const width = Math.round(image.naturalWidth * ratio)
    const height = Math.round(image.naturalHeight * ratio)
    const buffer = document.createElement("canvas")
    buffer.width = width
    buffer.height = height
    const ctx = buffer.getContext("2d")
    if (!ctx) throw new Error("Unable to prepare artwork")
    const blur = options.settings.softness
    ctx.filter = `blur(${blur}px)`
    const pad = blur * 3
    ctx.drawImage(image, -pad, -pad, width + pad * 2, height + pad * 2)
    const texture = device.createTexture({
      label: "water artwork",
      size: [width, height],
      format: "rgba8unorm-srgb",
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT
    })
    device.queue.copyExternalImageToTexture(
      { source: buffer },
      { texture },
      { width, height }
    )
    return texture
  }

  function prepareImage() {
    if (!decoded || disposed) return
    const next = rasterize(decoded)
    imageTexture?.destroy()
    imageTexture = next
    imageAspect = decoded.naturalWidth / decoded.naturalHeight
    bindRender()
    dirty = true
  }

  async function loadImage(source: Promise<HTMLImageElement>) {
    const request = ++imageRequest
    const image = await source
    if (disposed || request !== imageRequest) return
    decoded = image
    prepareImage()
    pipelines ??= await gpu.ready
    if (disposed || request !== imageRequest) return
    draw(0)
    await device.queue.onSubmittedWorkDone()
  }

  function writeParams(steps: number, dt: number, count: number) {
    const s = options.settings
    uniformData.set(
      [
        nx,
        ny,
        steps * dt,
        simTime,
        aspect,
        s.persistence,
        s.ambient,
        solverId[options.solver],
        s.depth,
        s.light,
        0,
        0,
        count,
        1,
        s.force,
        options.brushHeight
          ? (s.radius * options.brushHeight) / trackHeight
          : s.radius,
        canvas.width,
        canvas.height,
        imageAspect,
        imageAspect,
        s.irregularity,
        s.detail,
        options.seed,
        s.rippleSize
      ],
      0
    )
    uniformData.set(spectrum, 24)
    uniformData.set(
      [
        s.warmth,
        s.ripples,
        s.feather,
        s.glints,
        s.perspective,
        s.broadLight,
        s.dispersion,
        s.fineLight,
        lastPointer?.pos[0] ?? 0,
        lastPointer?.pos[1] ?? 0,
        lastPointer && !motion.matches ? 1 : 0,
        s.hoverLight,
        s.sparkles,
        s.sparkleSize,
        drawingScale,
        s.saturation
      ],
      56
    )
    for (let i = 1; i <= steps; i++) {
      const slot = i * SLOT_FLOATS
      uniformData.copyWithin(slot, 0, PARAM_FLOATS)
      uniformData[slot + 2] = dt
      uniformData[slot + 3] = simTime + i * dt
      uniformData[slot + 13] = 1 / steps
    }
  }

  function record(encoder: GPUCommandEncoder, steps: number) {
    if (!pipelines) return
    const batch = steps ? strokes.splice(0, MAX_STROKES) : []
    for (let i = 0; i < batch.length; i++) {
      const s = batch[i]
      strokeData.set([...s.from, ...s.to, ...s.velocity, s.duration, 0], i * 8)
    }
    if (batch.length)
      device.queue.writeBuffer(strokeBuffer, 0, strokeData, 0, batch.length * 8)
    const dt = STEP * options.settings.speed
    writeParams(steps, dt, batch.length)
    device.queue.writeBuffer(
      uniform,
      0,
      uniformData,
      0,
      (steps + 1) * SLOT_FLOATS
    )
    const target = context.getCurrentTexture().createView()
    const {
      advect,
      divergence,
      pressure,
      project,
      surface,
      derive,
      fineWaves,
      render
    } = pipelines
    const compute = encoder.beginComputePass()
    compute.setPipeline(fineWaves)
    compute.setBindGroup(0, fineWavesGroup)
    compute.dispatchWorkgroups(1)
    const dispatch = (
      pipeline: GPUComputePipeline,
      binding: GPUBindGroup,
      slot = 0
    ) => {
      compute.setPipeline(pipeline)
      compute.setBindGroup(0, binding, [slot * PARAMS_STRIDE])
      compute.dispatchWorkgroups(Math.ceil(nx / 8), Math.ceil(ny / 8))
    }
    if (steps > 0) {
      dispatch(advect, advectGroup)
      if (options.solver !== "surface") {
        dispatch(divergence, divergenceGroup)
        for (let i = 0; i < ITERATIONS; i++)
          dispatch(pressure, pressureGroups[i % 2])
      }
      dispatch(project, projectGroup)
      for (let i = 0; i < steps; i++) {
        dispatch(surface, surfaceGroups[heightIndex], i + 1)
        heightIndex = 1 - heightIndex
      }
      simTime += steps * dt
    }
    dispatch(derive, deriveGroups[heightIndex])
    compute.end()
    const optics = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: target,
          loadOp: "clear",
          storeOp: "store",
          clearValue: { r: 0, g: 0, b: 0, a: 1 }
        }
      ]
    })
    optics.setPipeline(render)
    optics.setBindGroup(0, renderGroup)
    optics.draw(3)
    optics.end()
    pristine = false
    dirty = false
  }

  function draw(steps: number) {
    if (disposed || !pipelines) return
    const encoder = device.createCommandEncoder()
    try {
      record(encoder, steps)
    } catch (error) {
      fail(
        `Graphics error: ${error instanceof Error ? error.message : String(error)}`
      )
      return
    }
    device.queue.submit([encoder.finish()])
  }

  function encode(now: number, acquire: () => GPUCommandEncoder) {
    if (disposed) return
    if (!pipelines || !visible || document.hidden) {
      previousTime = 0
      return
    }
    const delta = previousTime ? Math.min(now - previousTime, 0.1) : 0
    previousTime = now
    const animated = !motion.matches
    if (!animated && !dirty) return
    if (animated) accumulator = Math.min(accumulator + delta, STEP * MAX_STEPS)
    if (!dirty && accumulator < MIN_FRAME_TIME) return
    const steps = animated ? Math.floor((accumulator + 1e-7) / STEP) : 0
    if (!steps && !dirty) return
    accumulator -= steps * STEP
    try {
      record(acquire(), steps)
    } catch (error) {
      fail(
        `Graphics error: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  function pointer(event: PointerEvent) {
    if (motion.matches || !visible) return
    const rect = track.getBoundingClientRect()
    const events = event.getCoalescedEvents?.() || []
    const perspective = options.settings.perspective
    for (const point of events.length ? events : [event]) {
      const pos = toSurface(
        [
          (point.clientX - rect.left) / rect.width,
          (point.clientY - rect.top) / rect.height
        ],
        perspective
      )
      if (lastPointer) {
        const stroke = makeStroke(
          lastPointer.pos,
          pos,
          (point.timeStamp - lastPointer.time) / 1000,
          aspect,
          depthScale(perspective)
        )
        if (stroke) {
          strokes.push(stroke)
          if (strokes.length > MAX_STROKES) strokes.shift()
        }
      }
      lastPointer = { pos, time: point.timeStamp }
    }
  }

  function leave() {
    lastPointer = null
  }

  function visibility() {
    previousTime = 0
    accumulator = 0
    strokes = []
    lastPointer = null
    dirty = true
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    visibility()
  })
  const resizer = new ResizeObserver(resize)
  observer.observe(track)
  resizer.observe(track)
  track.addEventListener("pointerenter", pointer, { passive: true })
  track.addEventListener("pointermove", pointer, { passive: true })
  track.addEventListener("pointerleave", leave)
  track.addEventListener("pointercancel", leave)
  document.addEventListener("visibilitychange", visibility)
  motion.addEventListener("change", visibility)
  const removeFromLoop = addToLoop(device, encode)
  resize()

  function dispose() {
    if (disposed) return
    disposed = true
    imageRequest++
    unsubscribe()
    removeFromLoop()
    observer.disconnect()
    resizer.disconnect()
    track.removeEventListener("pointerenter", pointer)
    track.removeEventListener("pointermove", pointer)
    track.removeEventListener("pointerleave", leave)
    track.removeEventListener("pointercancel", leave)
    document.removeEventListener("visibilitychange", visibility)
    motion.removeEventListener("change", visibility)
    for (const field of fields) field.destroy()
    imageTexture?.destroy()
    uniform.destroy()
    strokeBuffer.destroy()
    fineWavesBuffer.destroy()
    context.unconfigure()
  }

  return { loadImage, dispose }
}
