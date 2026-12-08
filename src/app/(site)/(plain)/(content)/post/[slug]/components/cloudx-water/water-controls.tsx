"use client"

import { clsx } from "clsx"
import { Slider } from "dialkit"
import { useState } from "react"

import { heroControls, heroOptions } from "./hero"
import s from "./water-controls.module.css"
import type { Settings } from "./webgpu/settings"

type Values = Pick<Settings, (typeof heroControls)[number]["key"]>

const defaults = Object.fromEntries(
  heroControls.map(({ key }) => [key, heroOptions.settings[key]])
) as Values

type WaterControlsProps = {
  /** The live settings object the simulation reads each frame. */
  settings: Settings
  className?: string
}

/**
 * Reader-facing tuning panel. Uses DialKit's `Slider` on its own instead of
 * `DialRoot`: the full panel ships developer tooling (versions, page
 * captures, "Save changes", "Copy prompt") and a stylesheet that pulls Geist
 * Mono from Google Fonts. Styles live in `water-controls.module.css`.
 */
export default function WaterControls({
  settings,
  className
}: WaterControlsProps) {
  const [values, setValues] = useState<Values>(() => ({ ...defaults }))

  const update = (next: Values) => {
    Object.assign(settings, next)
    setValues(next)
  }

  const isDefault = heroControls.every(
    ({ key }) => values[key] === defaults[key]
  )

  return (
    <div
      role="group"
      aria-label="Water simulation controls"
      className={clsx(s.root, className)}
    >
      {heroControls.map(({ key, label, min, max, step }) => (
        <Slider
          key={key}
          label={label}
          value={values[key]}
          min={min}
          max={max}
          step={step}
          onChange={(value) => update({ ...values, [key]: value })}
        />
      ))}
      <button
        type="button"
        className={s.reset}
        disabled={isDefault}
        onClick={() => update({ ...defaults })}
      >
        Reset
      </button>
    </div>
  )
}
