import { canvasFormat } from "./gpu"
import * as shaders from "./shaders"

export const PARAMS_SIZE = 288
export const PARAMS_STRIDE = 512

const compute = GPUShaderStage.COMPUTE
const fragment = GPUShaderStage.FRAGMENT

function computeEntries(storage: GPUTextureFormat): GPUBindGroupLayoutEntry[] {
  return [
    {
      binding: 0,
      visibility: compute,
      buffer: {
        type: "uniform",
        hasDynamicOffset: true,
        minBindingSize: PARAMS_SIZE
      }
    },
    { binding: 1, visibility: compute, sampler: { type: "filtering" } },
    {
      binding: 2,
      visibility: compute,
      texture: { sampleType: "unfilterable-float" }
    },
    { binding: 3, visibility: compute, texture: { sampleType: "float" } },
    {
      binding: 4,
      visibility: compute,
      storageTexture: { access: "write-only", format: storage }
    },
    { binding: 5, visibility: compute, buffer: { type: "read-only-storage" } }
  ]
}

const renderEntries: GPUBindGroupLayoutEntry[] = [
  {
    binding: 0,
    visibility: fragment,
    buffer: { type: "uniform", minBindingSize: PARAMS_SIZE }
  },
  { binding: 1, visibility: fragment, sampler: { type: "filtering" } },
  { binding: 2, visibility: fragment, texture: { sampleType: "float" } },
  { binding: 3, visibility: fragment, texture: { sampleType: "float" } },
  { binding: 4, visibility: fragment, texture: { sampleType: "float" } },
  { binding: 5, visibility: fragment, buffer: { type: "read-only-storage" } },
  { binding: 6, visibility: fragment, texture: { sampleType: "float" } }
]

const fineWavesEntries: GPUBindGroupLayoutEntry[] = [
  {
    binding: 0,
    visibility: compute,
    buffer: { type: "uniform", minBindingSize: PARAMS_SIZE }
  },
  { binding: 1, visibility: compute, buffer: { type: "storage" } }
]

export type WaterPipelines = {
  advect: GPUComputePipeline
  divergence: GPUComputePipeline
  pressure: GPUComputePipeline
  project: GPUComputePipeline
  surface: GPUComputePipeline
  derive: GPUComputePipeline
  fineWaves: GPUComputePipeline
  render: GPURenderPipeline
}

export type WaterGPU = {
  layouts: {
    compute: GPUBindGroupLayout
    surface: GPUBindGroupLayout
    render: GPUBindGroupLayout
    fineWaves: GPUBindGroupLayout
  }
  sampler: GPUSampler
  ready: Promise<WaterPipelines>
}

const cache = new WeakMap<GPUDevice, WaterGPU>()

function build(device: GPUDevice): WaterGPU {
  const layouts = {
    compute: device.createBindGroupLayout({
      entries: computeEntries("rgba16float")
    }),
    surface: device.createBindGroupLayout({
      entries: computeEntries("rg32float")
    }),
    render: device.createBindGroupLayout({ entries: renderEntries }),
    fineWaves: device.createBindGroupLayout({ entries: fineWavesEntries })
  }
  const layoutOf = (layout: GPUBindGroupLayout) =>
    device.createPipelineLayout({ bindGroupLayouts: [layout] })
  const sampler = device.createSampler({
    minFilter: "linear",
    magFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge"
  })
  const computePipeline = (
    label: string,
    code: string,
    layout: GPUBindGroupLayout
  ) =>
    device.createComputePipelineAsync({
      label,
      layout: layoutOf(layout),
      compute: {
        module: device.createShaderModule({ label, code }),
        entryPoint: "main"
      }
    })
  const renderModule = device.createShaderModule({
    label: "water optics",
    code: shaders.render
  })
  const ready = Promise.all([
    computePipeline("water advect", shaders.advect, layouts.compute),
    computePipeline("water divergence", shaders.divergence, layouts.compute),
    computePipeline("water pressure", shaders.pressure, layouts.compute),
    computePipeline("water project", shaders.project, layouts.compute),
    computePipeline("water surface", shaders.surface, layouts.surface),
    computePipeline("water derive", shaders.derive, layouts.compute),
    computePipeline("water fine waves", shaders.fineWaves, layouts.fineWaves),
    device.createRenderPipelineAsync({
      label: "water optics",
      layout: layoutOf(layouts.render),
      vertex: { module: renderModule, entryPoint: "vertex" },
      fragment: {
        module: renderModule,
        entryPoint: "fragment",
        targets: [{ format: canvasFormat() }]
      },
      primitive: { topology: "triangle-list" }
    })
  ]).then(
    ([
      advect,
      divergence,
      pressure,
      project,
      surface,
      derive,
      fineWaves,
      render
    ]) => ({
      advect,
      divergence,
      pressure,
      project,
      surface,
      derive,
      fineWaves,
      render
    })
  )
  ready.catch(() => cache.delete(device))

  return { layouts, sampler, ready }
}

export function getWaterPipelines(device: GPUDevice) {
  let gpu = cache.get(device)
  if (!gpu) {
    gpu = build(device)
    cache.set(device, gpu)
  }

  return gpu
}
