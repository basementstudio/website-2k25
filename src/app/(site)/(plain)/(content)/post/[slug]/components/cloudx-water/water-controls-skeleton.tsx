import { clsx } from "clsx"

import { heroControls } from "./hero"
import s from "./water-controls.module.css"

export function WaterControlsSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={clsx(s.root, className)}>
      {Array.from({ length: heroControls.length + 1 }, (_, i) => (
        <div key={i} className={s.skeleton} />
      ))}
    </div>
  )
}
