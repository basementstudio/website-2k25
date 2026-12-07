let adapter: Promise<GPUAdapter | null> | undefined
let device: Promise<GPUDevice> | undefined
let format: GPUTextureFormat | undefined
const errorListeners = new Set<(message: string) => void>()

export const hasWebGPU = () =>
  typeof navigator !== "undefined" && "gpu" in navigator

function requestAdapter() {
  adapter = navigator.gpu.requestAdapter({ powerPreference: "low-power" })
  return adapter
}

function emitError(message: string) {
  for (const listener of errorListeners) listener(message)
}

export function onGPUError(listener: (message: string) => void) {
  errorListeners.add(listener)
  return () => {
    errorListeners.delete(listener)
  }
}

export function requestGPUDevice() {
  if (device) return device

  const pending = (adapter ?? requestAdapter()).then((current) => {
    if (!current) throw new Error("No WebGPU adapter")
    const requiredFeatures = (
      ["core-features-and-limits"] as GPUFeatureName[]
    ).filter((name) => current.features.has(name))
    return current.requestDevice({ requiredFeatures })
  })
  const drop = () => {
    if (device !== pending) return
    device = undefined
    adapter = undefined
  }
  device = pending
  pending.then((created) => {
    created.addEventListener("uncapturederror", (event) =>
      emitError(`Graphics error: ${event.error.message}`)
    )
    void created.lost.then((info) => {
      drop()
      emitError(`Graphics device lost: ${info.message}`)
    })
  }, drop)

  return pending
}

export function canvasFormat() {
  format ??= navigator.gpu.getPreferredCanvasFormat()
  return format
}
