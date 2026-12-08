"use client"

import { clsx } from "clsx"
import dynamic from "next/dynamic"
import Image from "next/image"
import { useRef, useState } from "react"

import { heroOptions, heroPoster } from "./hero"
import { useWaterSimulation } from "./use-water-simulation"
import type { Options } from "./webgpu/settings"

// Only fetched once the simulation is running: readers without WebGPU, or
// with reduced motion, get the poster and never download the panel.
const WaterControls = dynamic(() => import("./water-controls"), {
  ssr: false,
  loading: () => null
})

export type CloudxWaterProps = {
  caption?: string
}

export function CloudxWater({ caption }: CloudxWaterProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // A copy per mount: the reader panel mutates `settings` live, and that must
  // not leak into other mounts through the shared module object.
  const [options] = useState<Options>(() => structuredClone(heroOptions))
  const { ready, mountCanvas } = useWaterSimulation({
    track: trackRef,
    canvas: canvasRef,
    options
  })

  return (
    <figure
      className={clsx(
        "custom-block flex w-full flex-col gap-y-2",
        // Break out of the 846px article column to the width of the post's
        // 10-column track (centered on the article), capped at 1312px.
        "lg:relative lg:left-1/2 lg:w-[min(1312px,calc((100vw-10.25rem)*10/12+6.75rem))] lg:max-w-none lg:-translate-x-1/2"
      )}
    >
      <div
        ref={trackRef}
        className="relative aspect-video w-full touch-pan-y select-none overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:border after:border-brand-w1/20 lg:aspect-[12/5]"
      >
        {mountCanvas && (
          <canvas
            ref={canvasRef}
            aria-hidden
            className="absolute inset-0 size-full"
          />
        )}
        <Image
          src={heroPoster}
          alt="Water over the CloudX hero painting"
          fill
          sizes="(max-width: 1024px) 100vw, 1312px"
          draggable={false}
          className={clsx(
            "pointer-events-none object-cover transition-opacity duration-700 ease-out motion-reduce:transition-none",
            ready ? "opacity-0" : "opacity-100"
          )}
        />
      </div>
      {ready && <WaterControls settings={options.settings} />}
      {caption && (
        <figcaption className="text-f-p-mobile text-brand-w1/50 lg:text-f-p">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
