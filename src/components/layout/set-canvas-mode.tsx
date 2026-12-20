"use client"

import { useEffect, useMemo } from "react"

import { useAssets } from "@/components/assets-provider"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { getBootAssets } from "@/lib/3d-config/boot-assets"
import { isWebGL2Available } from "@/lib/webgl"

// Declares whether the current route group shows the global canvas. Runs in an
// effect (client-only), so it never reads request data at prerender — replacing
// the `usePathname` + blacklist check that forced a <Suspense> boundary.
export const SetCanvasMode = ({ enabled }: { enabled: boolean }) => {
  const assets = useAssets()
  const bootAssets = useMemo(
    () => (enabled ? JSON.stringify(getBootAssets(assets)) : undefined),
    [assets, enabled]
  )

  useEffect(() => {
    if (enabled) {
      if (!isWebGL2Available()) {
        useAppLoadingStore.getState().reportCanvasUnavailable()
        return
      }

      // Sticky mount + visible. isCanvasInPage is never set back to false so the
      // Scene stays mounted (WebGL context persists) across navigations.
      useAppLoadingStore.setState({ isCanvasInPage: true, canvasVisible: true })
    } else {
      useAppLoadingStore.setState({ canvasVisible: false })
    }
  }, [enabled])

  if (!enabled) return null

  return (
    <script
      async
      fetchPriority="high"
      src="/preload-office.js"
      data-assets={bootAssets}
    />
  )
}
