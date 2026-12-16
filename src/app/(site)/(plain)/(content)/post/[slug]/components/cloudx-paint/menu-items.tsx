import type { ReactNode } from "react"

import { ASSETS } from "./paint/assets"
import type { BrushId } from "./paint/engine"

export const SWATCHES = [
  { name: "multi", label: "Multicolor" },
  { name: "clay", label: "Clay" },
  { name: "moss", label: "Moss" },
  { name: "dusk", label: "Dusk" }
] as const

export const BRUSHES: { id: BrushId; label: string; icon: ReactNode }[] = [
  {
    id: "dry",
    label: "Dry brush",
    icon: (
      <path
        d="M1.5 4.3c2.4-.7 5.6-.8 9-.2M1.6 6.4c2.6-.5 5.4-.4 7.8.1M2.2 8.5c1.8-.3 3.7-.2 5.5.2"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.1"
      />
    )
  },
  {
    id: "water",
    label: "Watercolor",
    icon: (
      <path
        d="M6 1.7S2.8 5.3 2.8 7.4a3.2 3.2 0 0 0 6.4 0C9.2 5.3 6 1.7 6 1.7Z"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.1"
      />
    )
  },
  {
    id: "pastel",
    label: "Oil pastel",
    icon: (
      <>
        <path d="M2.2 8.6 7.4 3.4l1.8 1.8L4 10.4H2.2Z" fill="currentColor" />
        <path
          d="M7.4 3.4 8.8 2l1.8 1.8-1.4 1.4"
          fill="none"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth=".9"
        />
      </>
    )
  },
  {
    id: "charcoal",
    label: "Charcoal",
    icon: (
      <>
        <path
          d="M1.8 9.2c2-2.4 4.3-4.7 8-6.6"
          fill="none"
          opacity=".35"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="3.2"
        />
        <path
          d="M2.6 8.6c1.8-2 3.9-4 6.9-5.6"
          fill="none"
          stroke="currentColor"
          strokeDasharray=".6 .9"
          strokeLinecap="round"
          strokeWidth="1.4"
        />
      </>
    )
  }
]

const CURSOR_HOTSPOT = "20 16"

export const cursor = (index: number) =>
  `url(${ASSETS}/cursor-${SWATCHES[index].name}.svg) ${CURSOR_HOTSPOT}, crosshair`
