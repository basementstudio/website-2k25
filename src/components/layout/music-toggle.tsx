import { useInView } from "motion/react"
import { useEffect, useRef } from "react"

import { useSiteAudio } from "@/hooks/use-site-audio"
import { cn } from "@/utils/cn"

const MusicToggle = () => {
  const barsRef = useRef<HTMLSpanElement>(null)
  const isVisible = useInView(barsRef)
  const { music, handleMute } = useSiteAudio()

  useEffect(() => {
    if (!music || !isVisible || !barsRef.current) return

    // Scale each 2px bar to 8–12px on the compositor. Animating SVG height
    // and y forced layout every frame, even with the office offscreen.
    const bars = barsRef.current.querySelectorAll("span")
    const animations = Array.from(bars, (bar) => {
      const maxHeight = Math.floor(Math.random() * 5) + 8
      return bar.animate(
        { transform: ["scaleY(1)", `scaleY(${maxHeight / 2})`] },
        {
          duration: 800,
          delay: Math.random() * 500,
          direction: "alternate",
          easing: "ease-in-out",
          iterations: Infinity
        }
      )
    })

    return () => animations.forEach((animation) => animation.cancel())
  }, [music, isVisible])

  return (
    <button
      onClick={handleMute}
      className="inline-flex items-center space-x-1 text-f-p-mobile text-brand-w2 lg:text-f-p"
      aria-label={music ? "Turn music off" : "Turn music on"}
    >
      <span
        ref={barsRef}
        aria-hidden="true"
        className={cn(
          "flex h-[15px] w-6 items-center justify-center gap-[3px]",
          music ? "text-brand-w1" : "text-brand-g1"
        )}
      >
        {[0, 1, 2, 3, 4].map((index) => (
          <span key={index} className="size-[2px] bg-current" />
        ))}
      </span>
    </button>
  )
}

export default MusicToggle
