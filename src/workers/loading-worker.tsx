import { render } from "@react-three/offscreen"
import { Vector3 } from "three"

import LoadingScene from "@/components/loading/loading-scene"
import { postWorkerError } from "@/lib/worker-error"

export type LoadingWorkerMessageEvent = MessageEvent<{
  type: string
  actualCamera?: {
    position: Vector3
    target: Vector3
    fov: number
  } | null
  isAppLoaded?: boolean
  progress?: number
  modelUrl?: string
  enableFlow?: boolean
}>

self.addEventListener("message", (e: LoadingWorkerMessageEvent) => {
  const { type, modelUrl, enableFlow } = e.data

  if (type === "initialize" && modelUrl) {
    render(<LoadingScene modelUrl={modelUrl} enableFlow={enableFlow} />)
  }
})

self.addEventListener("error", (error) => {
  console.error("[LoadingWorker] Worker error:", error)
})

self.addEventListener("messageerror", (error) => {
  console.error("[LoadingWorker] Message error:", error)
  postWorkerError(new Error("[LoadingWorker] Could not deserialize message"))
})
