import { Canvas as OffscreenCanvas } from "@react-three/offscreen"
import * as Sentry from "@sentry/nextjs"
import { useEffect, useRef } from "react"
import { preload } from "react-dom"

import { useAssets } from "@/components/assets-provider"
import { markCanvasBootStage } from "@/lib/canvas-boot"
import { workerErrorFromMessage, workerErrorReport } from "@/lib/worker-error"
import { cn } from "@/utils/cn"

import { useNavigationStore } from "../navigation-handler/navigation-store"
import { useAppLoadingStore } from "./app-loading-handler"

const REVEAL_TIMEOUT_MS = 1500

function dismissLoader() {
  useAppLoadingStore.setState({
    showLoadingCanvas: false
  })
}

function LoadingCanvas({ hide }: { hide: boolean }) {
  const wireframeReady = useRef(false)
  const { officeWireframe } = useAssets()
  const worker = useAppLoadingStore((state) => state.worker)
  const currentScene = useNavigationStore((state) => state.currentScene)
  const firstFrameReady = useAppLoadingStore((state) => state.firstFrameReady)

  useEffect(() => {
    if (
      !window.Worker ||
      !HTMLCanvasElement.prototype.transferControlToOffscreen ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      dismissLoader()
      return
    }

    wireframeReady.current = false
    let loader: Worker
    try {
      loader = new Worker(
        new URL("@/workers/loading-worker.tsx", import.meta.url),
        { type: "module" }
      )
    } catch (error) {
      Sentry.captureException(error, { tags: { worker: "loading" } })
      dismissLoader()
      return
    }

    preload(officeWireframe, {
      as: "fetch",
      crossOrigin: "anonymous",
      fetchPriority: "high"
    })
    markCanvasBootStage("worker-spawned")
    useAppLoadingStore.setState({ worker: loader })

    const handleMessage = (event: MessageEvent<{ type: string }>) => {
      const forwarded = workerErrorFromMessage(event.data)
      if (forwarded) {
        Sentry.captureException(forwarded, { tags: { worker: "loading" } })
        dismissLoader()
        return
      }

      switch (event.data.type) {
        case "error":
        case "loading-transition-complete":
          dismissLoader()
          break
        case "offscreen-canvas-loaded":
          markCanvasBootStage("offscreen-ready")
          wireframeReady.current = true
          break
      }
    }

    const handleError = (event: ErrorEvent) => {
      event.preventDefault()
      const { error, detail } = workerErrorReport(event, "loading")
      Sentry.captureException(error, {
        tags: { worker: "loading" },
        ...(detail ? { extra: { detail } } : {})
      })
      dismissLoader()
    }

    loader.addEventListener("message", handleMessage)
    loader.addEventListener("error", handleError)
    loader.postMessage({
      type: "initialize",
      modelUrl: officeWireframe,
      enableFlow: window.matchMedia("(any-hover: hover)").matches
    })

    return () => {
      loader.removeEventListener("message", handleMessage)
      loader.removeEventListener("error", handleError)
      loader.terminate()
      useAppLoadingStore.setState({ worker: null })
    }
  }, [officeWireframe])

  useEffect(() => {
    if (!currentScene || !worker) return
    const { position, target, fov } = currentScene.cameraConfig
    worker.postMessage({
      type: "update-camera-config",
      actualCamera: {
        position: { x: position[0], y: position[1], z: position[2] },
        target: { x: target[0], y: target[1], z: target[2] },
        fov
      }
    })
  }, [worker, currentScene])

  useEffect(() => {
    if (!firstFrameReady || hide) return
    if (!worker || !wireframeReady.current) {
      dismissLoader()
      return
    }
    worker.postMessage({ type: "update-loading-status", isAppLoaded: true })
    const deadline = window.setTimeout(dismissLoader, REVEAL_TIMEOUT_MS)
    return () => window.clearTimeout(deadline)
  }, [worker, firstFrameReady, hide])

  if (!worker) return null
  const scene = currentScene?.name

  return (
    <div
      className={cn(
        "absolute inset-0",
        (scene === "basketball" || scene === "lab" || scene === "404") &&
          "inset-x-0 top-0 h-[100svh]",
        hide && "hidden",
        !firstFrameReady && "bg-black"
      )}
    >
      <OffscreenCanvas
        worker={worker}
        fallback={null}
        frameloop="always"
        dpr={
          window.innerWidth < 1024
            ? 1
            : Math.min(Math.max(1, window.devicePixelRatio), 2)
        }
        gl={{ antialias: true, alpha: true }}
      />
    </div>
  )
}

export default LoadingCanvas
