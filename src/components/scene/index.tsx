"use client"

import { Canvas } from "@react-three/fiber"
import dynamic from "next/dynamic"
import { Suspense, useEffect, useRef, useState } from "react"

import { CameraController } from "@/components/camera/camera-controller"
import { CharacterInstanceConfig } from "@/components/characters/character-instancer"
import { CharactersSpawn } from "@/components/characters/characters-spawn"
import { UpdateCanvasCursor } from "@/components/custom-cursor"
import { Debug } from "@/components/debug"
import { Inspectables } from "@/components/inspectables/inspectables"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { Map } from "@/components/map"
import { BakesLoader } from "@/components/map/bakes"
import { useNavigationStore } from "@/components/navigation-handler/navigation-store"
import { Pets } from "@/components/pets"
import { Renderer } from "@/components/postprocessing/renderer"
import { AnimationController } from "@/components/shared/AnimationController"
import { Sparkles } from "@/components/sparkles"
import { WebGlTunnelOut } from "@/components/tunnel"
import { useTabKeyHandler } from "@/hooks/use-key-press"
import { createRendererOrFallback } from "@/lib/create-renderer"
import { useMinigameStore } from "@/store/minigame-store"
import { cn } from "@/utils/cn"

import { DoomJs } from "../doom-js"

const PhysicsWorld = dynamic(() => import("./physics-world"), { ssr: false })

function ScenePhysics() {
  const basketball = useNavigationStore(
    (state) => state.currentScene?.name === "basketball"
  )
  const blog = useNavigationStore(
    (state) => state.currentScene?.name === "blog"
  )
  const ready = useAppLoadingStore((state) => state.firstFrameReady)
  const active = basketball || blog
  const [started, setStarted] = useState(active)

  useEffect(() => {
    if (active) setStarted(true)
  }, [active])

  if (!started && !active && !ready) return null
  return <PhysicsWorld paused={!active} basketball={basketball} />
}

// On phones, let the office draw before decoding the animated models.
// They mount during the wireframe reveal, outside the first render task.
function Occupants() {
  const [defer] = useState(() => window.innerWidth < 1024)
  const ready = useAppLoadingStore((state) => state.firstFrameReady)
  if (defer && !ready) return null

  return (
    <>
      <Suspense fallback={null}>
        <CharacterInstanceConfig />
        <CharactersSpawn />
      </Suspense>
      <Suspense fallback={null}>
        <Pets />
      </Suspense>
    </>
  )
}

const DESKTOP_DPR: [number, number] = [1, 2]

export const Scene = () => {
  // Per-field selectors: destructuring the whole store re-rendered the entire
  // <Canvas> subtree on every unrelated navigation-store write.
  const setIsCanvasTabMode = useNavigationStore(
    (state) => state.setIsCanvasTabMode
  )
  const isBasketball = useNavigationStore(
    (state) => state.currentScene?.name === "basketball"
  )
  const isFullHeightScene = useNavigationStore((state) => {
    const name = state.currentScene?.name
    return name === "basketball" || name === "lab" || name === "404"
  })
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const clearPlayedBalls = useMinigameStore((state) => state.clearPlayedBalls)
  const userHasLeftWindow = useRef(false)
  const [isTouchOnly, setIsTouchOnly] = useState(false)
  const [enableInspection, setEnableInspection] = useState(false)
  // DPR is capped at 1 below the desktop breakpoint: rendering the 80svh
  // mobile canvas at retina resolution roughly quadruples the per-frame GPU
  // and post-processing cost on the phones already struggling with INP.
  const [dpr, setDpr] = useState<number | [number, number]>(() =>
    typeof window !== "undefined" && window.innerWidth < 1024 ? 1 : DESKTOP_DPR
  )
  useTabKeyHandler()

  useEffect(() => {
    const detectTouchOnly = () => {
      const hasTouchScreen =
        "ontouchstart" in window || navigator.maxTouchPoints > 0
      const hasCoarsePointer = window.matchMedia("(pointer: coarse)").matches
      const hasFinePointer = window.matchMedia("(pointer: fine)").matches

      const touchOnly = hasTouchScreen && hasCoarsePointer && !hasFinePointer
      setIsTouchOnly(touchOnly)
      // Leave the objects in the office on touch-only screens. Preparing
      // drag controls scans every vertex to build picking bounds. Once the
      // controls take ownership of the meshes, keep them mounted.
      if (!touchOnly) setEnableInspection(true)
      setDpr(window.innerWidth < 1024 ? 1 : DESKTOP_DPR)
    }

    detectTouchOnly()

    // Re-detect on window resize as input capabilities might change
    window.addEventListener("resize", detectTouchOnly)

    return () => window.removeEventListener("resize", detectTouchOnly)
  }, [])

  useEffect(() => {
    if (!isBasketball) {
      clearPlayedBalls()
      useMinigameStore.getState().setHasPlayed(false)
      useMinigameStore.getState().setPlayerName("")
      useMinigameStore.getState().setReadyToPlay(true)
    }
  }, [isBasketball, clearPlayedBalls])

  useEffect(() => {
    if (typeof window === "undefined") return

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        userHasLeftWindow.current = true
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange, {
      passive: true
    })

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  const handleFocus = (e: React.FocusEvent) => {
    if (userHasLeftWindow.current) {
      userHasLeftWindow.current = false
      return
    }

    setIsCanvasTabMode(true)

    if (e.nativeEvent.detail === 0) {
      const { setEnteredByKeyboard } = useNavigationStore.getState()
      setEnteredByKeyboard(true)

      window.scrollTo({
        top: 0,
        behavior: "smooth"
      })
    }
  }

  const handleBlur = () => setIsCanvasTabMode(false)

  return (
    <>
      <div
        className={cn(
          "absolute inset-0",
          isFullHeightScene && "inset-x-0 top-0 h-[100svh]"
        )}
      >
        <Debug />
        <Canvas
          id="canvas"
          onCreated={({ gl }) => {
            // Reading each shader's log forces a round trip to the GPU.
            if (
              process.env.NODE_ENV === "production" &&
              window.innerWidth < 1024
            )
              gl.debug.checkShaderErrors = false
          }}
          frameloop="demand"
          dpr={dpr}
          ref={canvasRef}
          tabIndex={0}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (
              e.key === "Tab" &&
              useNavigationStore.getState().isCanvasTabMode
            ) {
              e.preventDefault()
            }
          }}
          // A factory skips R3F's applyProps(gl, config), so color space and
          // tone mapping come from its defaults: `flat` -> NoToneMapping, and
          // `linear` unset -> SRGBColorSpace.
          flat
          gl={(defaults) =>
            createRendererOrFallback({
              ...defaults,
              antialias: false,
              alpha: false
            })
          }
          camera={{ fov: 60 }}
          className={cn(
            "pointer-events-auto cursor-auto outline-none focus-visible:outline-none [&_canvas]:touch-none",
            isTouchOnly && !isBasketball && "!pointer-events-none"
          )}
        >
          <AnimationController />
          <UpdateCanvasCursor />
          <Renderer
            sceneChildren={
              <>
                <DoomJs />
                <Suspense fallback={null}>
                  {enableInspection && <Inspectables />}
                </Suspense>
                <Suspense fallback={null}>
                  <Map />
                </Suspense>
                <BakesLoader />
                <Suspense fallback={null}>
                  <WebGlTunnelOut />
                </Suspense>
                <Suspense fallback={null}>
                  <CameraController />
                </Suspense>
                <Suspense fallback={null}>
                  <Sparkles />
                </Suspense>
                {/* Never unmount: tearing a world down while its bodies are
                      being removed throws out of rapier's wasm. */}
                <Suspense fallback={null}>
                  <ScenePhysics />
                </Suspense>
                <Occupants />
              </>
            }
          />
        </Canvas>
      </div>
    </>
  )
}
