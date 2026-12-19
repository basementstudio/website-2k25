import { useEffect } from "react"
import { preload } from "react-dom"

import type { AssetsResult } from "@/components/assets-provider/fetch-assets"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { getBootAssets } from "@/lib/3d-config/boot-assets"

export const usePreloadAssets = (assets: AssetsResult) => {
  const needsCanvas = useAppLoadingStore(
    (state) => state.isCanvasInPage && !state.canvasUnavailable
  )

  useEffect(() => {
    if (!needsCanvas) return

    const boot = getBootAssets(assets)

    for (const as of ["fetch", "image"] as const) {
      for (const url of boot[as]) {
        preload(url, { as, crossOrigin: "anonymous" })
      }
    }
  }, [needsCanvas, assets])
}
