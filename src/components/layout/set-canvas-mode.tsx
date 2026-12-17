"use client"

import { useEffect } from "react"

import { useAppLoadingStore } from "@/components/loading/app-loading-handler"

// Declares whether the current route group shows the global canvas. Runs in an
// effect (client-only), so it never reads request data at prerender — replacing
// the `usePathname` + blacklist check that forced a <Suspense> boundary.
export const SetCanvasMode = ({ enabled }: { enabled: boolean }) => {
  const loading = useAppLoadingStore(
    (state) =>
      !state.canRunMainApp &&
      !state.canvasUnavailable &&
      !state.canvasBootTimedOut
  )

  useEffect(() => {
    if (enabled) {
      // Sticky mount + visible. isCanvasInPage is never set back to false so the
      // Scene stays mounted (WebGL context persists) across navigations.
      useAppLoadingStore.setState({ isCanvasInPage: true, canvasVisible: true })
    } else {
      useAppLoadingStore.setState({ canvasVisible: false })
    }
  }, [enabled])

  if (!enabled || !loading) return null

  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-[var(--canvas-offset)] items-end p-4"
    >
      <span className="flex items-center gap-2 bg-brand-k px-2 py-1 font-mono text-xs uppercase text-brand-w1">
        <span
          aria-hidden
          className="size-2 bg-brand-o motion-safe:animate-pulse"
        />
        Loading studio
      </span>
    </div>
  )
}
