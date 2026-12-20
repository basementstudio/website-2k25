import { useFrame, useThree } from "@react-three/fiber"
import { useEffect, useRef, useState } from "react"

import { useContactStore } from "@/components/contact/contact-store"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { setUpgradesPaused } from "@/components/map/upgrade-queue"
import { useNavigationStore } from "@/components/navigation-handler/navigation-store"
import { syncSceneVideos } from "@/components/scene/scene-videos"

export function AnimationController() {
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)
  const pendingFrame = useRef<number | undefined>(undefined)

  const [isTabVisible, setIsTabVisible] = useState(!document.hidden)
  const [isScrollPaused, setIsScrollPaused] = useState(false)

  const disableCameraTransition = useNavigationStore(
    (state) => state.disableCameraTransition
  )
  const canRunMainApp = useAppLoadingStore((state) => state.canRunMainApp)
  const canvasVisible = useAppLoadingStore((state) => state.canvasVisible)

  const coveredByMenu = useAppLoadingStore(
    (state) => state.mobileMenuOpen && state.firstFrameReady
  )
  const isContactOpen = useContactStore((state) => state.isContactOpen)
  const isPaused =
    isContactOpen ||
    coveredByMenu ||
    !canRunMainApp ||
    !isTabVisible ||
    ((isScrollPaused || !canvasVisible) && !disableCameraTransition)

  useEffect(() => {
    const handleVisibilityChange = () => setIsTabVisible(!document.hidden)

    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange)
  }, [])

  useEffect(() => {
    // The canvas is 80svh on mobile (100svh on desktop), so compare against
    // its real height — an innerHeight threshold kept rendering a fully
    // off-screen scene for the last 20% of the first mobile viewport. The
    // height is cached via ResizeObserver: reading clientHeight inside the
    // scroll handler forced a layout per scroll tick.
    let canvasHeight = gl.domElement.clientHeight || window.innerHeight

    const observer = new ResizeObserver(() => {
      canvasHeight = gl.domElement.clientHeight || window.innerHeight
      handleScroll()
    })
    observer.observe(gl.domElement)

    const handleScroll = () => {
      setIsScrollPaused(window.scrollY >= canvasHeight)
    }

    window.addEventListener("scroll", handleScroll, { passive: true })
    handleScroll()

    return () => {
      observer.disconnect()
      window.removeEventListener("scroll", handleScroll)
    }
  }, [gl])

  useEffect(() => {
    setUpgradesPaused(isPaused)
    if (isPaused) return
    invalidate()
    return () => {
      window.clearTimeout(pendingFrame.current)
      syncSceneVideos(true)
    }
  }, [invalidate, isPaused])

  useFrame(({ size }) => {
    syncSceneVideos(isPaused)
    if (isPaused) return
    // Both canvases are drawing during the reveal. Give the browser a task
    // boundary for input before asking for another office frame on phones.
    if (size.width < 1024 && useAppLoadingStore.getState().showLoadingCanvas) {
      window.clearTimeout(pendingFrame.current)
      pendingFrame.current = window.setTimeout(() => invalidate(), 0)
    } else {
      invalidate()
    }
  }, 2)

  return null
}
