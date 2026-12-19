"use client"

import dynamic from "next/dynamic"

// `next-sanity/hooks` statically imports the whole visual-editing stack
// (@sanity/ui, icons, rxjs, xstate). The root layout references this file for
// every visitor, so the import must stay behind a dynamic boundary.
const DisableDraftModeButton = dynamic(
  () => import("./disable-draft-mode-button"),
  { ssr: false }
)

export const DisableDraftMode = () => <DisableDraftModeButton />
