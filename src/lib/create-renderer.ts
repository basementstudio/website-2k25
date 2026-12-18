import * as Sentry from "@sentry/nextjs"
import * as THREE from "three"

import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { isWebGL2Available } from "@/lib/webgl"

let failureReported = false

// R3F 9 awaits renderer creation inside a layout effect without a catch, so a
// throwing `new WebGLRenderer()` (GPU disabled, blocklisted or sandboxed -
// Sentry WEBSITE-2K25-39) became an unhandled rejection the <ErrorBoundary>
// never saw. Creating it here lets us veto the canvas and report the failure
// as a handled warning instead.
export const createRendererOrFallback = async (
  params: THREE.WebGLRendererParameters
): Promise<THREE.WebGLRenderer> => {
  try {
    return new THREE.WebGLRenderer(params)
  } catch (error) {
    useAppLoadingStore.getState().reportCanvasUnavailable()

    if (!failureReported) {
      failureReported = true
      Sentry.captureException(error, {
        level: "warning",
        tags: { webgl: "unavailable" },
        extra: {
          webgl2Probe: isWebGL2Available(),
          antialias: params.antialias,
          alpha: params.alpha,
          powerPreference: params.powerPreference
        }
      })
    }

    // Never settles: rejecting would resurface as an unhandled rejection, and
    // <CanvasLayer/> unmounts this canvas once canvasUnavailable is set.
    return new Promise<never>(() => {})
  }
}
