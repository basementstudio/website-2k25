"use client"

import { clsx } from "clsx"
import Image from "next/image"
import { useRef } from "react"

import { heroPoster } from "./hero"
import { useWaterSimulation } from "./use-water-simulation"

export type CloudxWaterProps = {
  caption?: string
}

export function CloudxWater({ caption }: CloudxWaterProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { ready, mountCanvas } = useWaterSimulation({
    track: trackRef,
    canvas: canvasRef
  })

  return (
    <figure className="custom-block flex w-full flex-col gap-y-2">
      <div
        ref={trackRef}
        className="relative aspect-[1312/410] w-full touch-pan-y select-none overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:border after:border-brand-w1/20"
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
          sizes="(max-width: 768px) 100vw, 846px"
          draggable={false}
          className={clsx(
            "pointer-events-none object-cover transition-opacity duration-700 ease-out motion-reduce:transition-none",
            ready ? "opacity-0" : "opacity-100"
          )}
        />
      </div>
      {caption && (
        <figcaption className="text-f-p-mobile text-brand-w1/50 lg:text-f-p">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
