export type Encode = (now: number, encoder: () => GPUCommandEncoder) => void

const groups = new Map<GPUDevice, Set<Encode>>()
let frame = 0

function tick(timestamp: number) {
  const now = timestamp / 1000
  for (const [device, encodes] of groups) {
    let encoder: GPUCommandEncoder | undefined
    const acquire = () => {
      encoder ??= device.createCommandEncoder()
      return encoder
    }
    for (const encode of encodes) encode(now, acquire)
    if (encoder) device.queue.submit([encoder.finish()])
  }
  frame = groups.size ? requestAnimationFrame(tick) : 0
}

export function addToLoop(device: GPUDevice, encode: Encode) {
  let encodes = groups.get(device)
  if (!encodes) {
    encodes = new Set()
    groups.set(device, encodes)
  }
  encodes.add(encode)
  if (!frame) frame = requestAnimationFrame(tick)

  return () => {
    encodes.delete(encode)
    if (!encodes.size) groups.delete(device)
    if (!groups.size && frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
  }
}
