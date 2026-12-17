import { useEffect } from "react"
import { preload } from "react-dom"

import type { AssetsResult } from "@/components/assets-provider/fetch-assets"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"

export const usePreloadAssets = (assets: AssetsResult) => {
  const needsCanvas = useAppLoadingStore(
    (state) => state.isCanvasInPage && !state.canvasUnavailable
  )

  useEffect(() => {
    if (!needsCanvas) return

    for (const url of [assets.office, assets.officeItems, assets.outdoor]) {
      preload(url, {
        as: "fetch",
        crossOrigin: "anonymous"
      })
    }

    for (const url of Object.values(assets.mapTextures)) {
      preload(url, {
        as: "image",
        crossOrigin: "anonymous"
      })
    }
  }, [needsCanvas, assets])
}
