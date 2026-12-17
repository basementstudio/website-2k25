import { type RootState, useFrame } from "@react-three/fiber"
import { useRef } from "react"

import { useContactStore } from "@/components/contact/contact-store"

/**
 * Maximum delta time to prevent physics issues on frame drops
 * Limits calculations to simulate at most 1/15th of a second per frame
 */
const MAX_DELTA = 1 / 15

/**
 * Hook for components that need to run frame updates with proper pausing
 *
 * @param callback Function to execute each frame with proper delta timing
 * @param priority Optional priority for the frame callback
 */
export const useFrameCallback = (
  callback: (state: RootState, delta: number, elapsedTime: number) => void,
  priority?: number
) => {
  const time = useRef(0)

  useFrame((state, rawDelta) => {
    if (
      useContactStore.getState().isContactOpen ||
      state.gl.getContext().isContextLost()
    )
      return

    const delta = Math.min(rawDelta, MAX_DELTA)
    time.current += delta
    callback(state, delta, time.current)
  }, priority)
}
