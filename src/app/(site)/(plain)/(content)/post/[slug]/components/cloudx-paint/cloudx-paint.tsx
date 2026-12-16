"use client"

import { clsx } from "clsx"
import Image from "next/image"
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react"

import { useMedia } from "@/hooks/use-media"

import { BRUSHES, cursor, SWATCHES } from "./menu-items"
import { mountClouds } from "./mount-clouds"
import { ASSETS } from "./paint/assets"
import { BASE_OPACITY, GRAY } from "./paint/derive"
import type { BrushId, PaintEngine } from "./paint/engine"
import type { Textures } from "./paint/generate"
import type { MediumId } from "./paint/medium-settings"

const loadEngineModules = () =>
  Promise.all([
    import("./paint/engine"),
    import("./paint/load"),
    import("./paint/strip"),
    import("./paint/medium-settings")
  ])

const MEDIUMS: MediumId[] = ["pastel", "charcoal"]
const TOUCH_SLOP = 8
const LONG_PRESS = 450

const GRAY_ROW = `${GRAY[0]} ${GRAY[1]} ${GRAY[2]} 0 ${GRAY[3]}`
const GRAY_MATRIX = `${GRAY_ROW} ${GRAY_ROW} ${GRAY_ROW} 0 0 0 1 0`

const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-[#71706E] focus-visible:ring-offset-2"

interface Menu {
  x: number
  y: number
  keyboard: boolean
}

const mediumSources = (set: NonNullable<Textures["pastel"]>) => ({
  coverage: set.coverage,
  coverageTail: [{ op: "multiply" as const, image: set.tail }],
  tooth: set.tooth
})

const whenIdle = (task: () => void) => {
  if ("requestIdleCallback" in window)
    requestIdleCallback(task, { timeout: 1000 })
  else setTimeout(task, 200)
}

export type CloudxPaintProps = {
  caption?: string
}

export function CloudxPaint({ caption }: CloudxPaintProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cloudsRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<PaintEngine | null>(null)
  const menuOpenRef = useRef(false)
  const [ready, setReady] = useState(false)
  const [faded, setFaded] = useState(false)
  const [color, setColor] = useState(0)
  const [brush, setBrush] = useState<BrushId>("dry")
  const [brushes, setBrushes] = useState(false)
  const [menu, setMenu] = useState<Menu | null>(null)
  const reducedMotion = useMedia("(prefers-reduced-motion: reduce)") ?? false
  const simple = useMedia("(max-width: 767px)") ?? false
  const simpleRef = useRef(simple)
  const activeColor = simple ? 0 : color
  const activeBrush: BrushId = simple ? "dry" : brush
  const prefs = useRef({
    color: activeColor,
    brush: activeBrush,
    reducedMotion
  })

  useEffect(() => {
    simpleRef.current = simple
    menuOpenRef.current = menu !== null
    prefs.current = { color: activeColor, brush: activeBrush, reducedMotion }
  })

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion)
  }, [reducedMotion])

  useEffect(() => {
    engineRef.current?.setColor(activeColor)
  }, [activeColor])

  useEffect(() => {
    engineRef.current?.setBrush(activeBrush)
  }, [activeBrush])

  useEffect(() => {
    const root = rootRef.current
    const target = canvasRef.current
    if (!root || !target) return
    const abort = new AbortController()
    let size = { width: root.clientWidth, height: root.clientHeight }
    let started = false
    let onScreen = false
    let clouds: ReturnType<typeof mountClouds> | null = null

    const start = async () => {
      started = true
      try {
        const [
          { PaintEngine },
          { ART_ASPECT, artSources, loadLayers, loadTextures, pickWidth },
          { loadBrushStrip },
          { CHARCOAL_DEFAULTS, PASTEL_DEFAULTS }
        ] = await loadEngineModules()
        if (abort.signal.aborted) return
        const width = pickWidth(Math.max(size.width, size.height * ART_ASPECT))
        const [layers, strip] = await Promise.all([
          loadLayers(artSources(width), abort.signal),
          loadBrushStrip()
        ])
        if (abort.signal.aborted) return
        const engine = new PaintEngine(target, layers, strip)
        engine.layout(size.width, size.height)
        engine.setColor(prefs.current.color)
        engine.setReducedMotion(prefs.current.reducedMotion)
        engine.setBrush(prefs.current.brush)
        whenIdle(() => engine.warm())
        engineRef.current = engine
        if (cloudsRef.current) {
          clouds = mountClouds(
            engine,
            cloudsRef.current,
            prefs.current.reducedMotion
          )
          if (!onScreen)
            for (const animation of clouds.animations) animation?.pause()
        }
        setReady(true)
        for (const { name } of SWATCHES) {
          new window.Image().src = `${ASSETS}/cursor-${name}.svg`
          new window.Image().src = `${ASSETS}/swatch-${name}.svg`
        }

        const settings = {
          pastel: PASTEL_DEFAULTS,
          charcoal: CHARCOAL_DEFAULTS
        }
        const textures = await loadTextures(
          {
            water: true,
            pastel: {
              shape: settings.pastel.shape,
              paper: settings.pastel.paper
            },
            charcoal: {
              shape: settings.charcoal.shape,
              paper: settings.charcoal.paper
            }
          },
          abort.signal
        )
        if (!textures?.water || abort.signal.aborted) return
        engine.addBrush(
          "water",
          {
            coverage: textures.water.coverage,
            coverageTail: [
              { op: "multiply", image: textures.water.cap },
              { op: "color-dodge", image: textures.water.rim }
            ]
          },
          textures.water.paper
        )
        for (const id of MEDIUMS) {
          const set = textures[id]
          if (!set) continue
          engine.addBrush(id, mediumSources(set))
          engine.setMedium(id, settings[id].stroke)
        }
        for (const id of ["water", ...MEDIUMS] as const)
          whenIdle(() => engine.warm(id))
        setBrushes(true)
      } catch (error) {
        if (!abort.signal.aborted)
          console.error("CloudX paint art failed to load", error)
      }
    }

    const near = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started) void start()
      },
      { rootMargin: "800px 0px" }
    )
    const visible = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      engineRef.current?.setVisible(onScreen)
      for (const animation of clouds?.animations ?? []) {
        if (onScreen) animation?.play()
        else animation?.pause()
      }
    })
    const resize = new ResizeObserver(([entry]) => {
      size = {
        width: entry.contentRect.width,
        height: entry.contentRect.height
      }
      engineRef.current?.layout(size.width, size.height)
      clouds?.place()
    })
    near.observe(root)
    visible.observe(root)
    resize.observe(root)

    return () => {
      abort.abort()
      near.disconnect()
      visible.disconnect()
      resize.disconnect()
      for (const animation of clouds?.animations ?? []) animation?.cancel()
      for (const cloud of engineRef.current?.clouds ?? [])
        cloud.element.remove()
      engineRef.current?.destroy()
      engineRef.current = null
    }
  }, [])

  const openMenu = useCallback((x: number, y: number, keyboard = false) => {
    setMenu({ x, y, keyboard })
  }, [])

  useLayoutEffect(() => {
    const root = rootRef.current
    const el = menuRef.current
    if (!menu || !root || !el) return
    const width = el.offsetWidth
    const height = el.offsetHeight
    const above = menu.y - 14 - height
    const top =
      above >= 8 ? above : Math.min(menu.y + 14, root.clientHeight - height - 8)
    el.style.left = `${Math.min(Math.max(menu.x - width / 2, 8), root.clientWidth - width - 8)}px`
    el.style.top = `${top}px`
  }, [menu])

  const closeMenu = useCallback((refocus: boolean) => {
    setMenu(null)
    if (refocus) triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    engineRef.current?.setPaused(menu !== null)
  }, [menu])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let rect = root.getBoundingClientRect()
    let rectStale = false
    let active: number | null = null
    let touch: { id: number; x: number; y: number; timer: number } | null = null

    const local = (event: PointerEvent) => {
      if (rectStale) {
        rect = root.getBoundingClientRect()
        rectStale = false
      }
      return [event.clientX - rect.left, event.clientY - rect.top] as const
    }
    const fromControls = (event: Event) =>
      event.target instanceof Element &&
      event.target.closest("[data-paint-ignore]") !== null

    const onDown = (event: PointerEvent) => {
      const engine = engineRef.current
      if (!engine || fromControls(event)) return
      if (event.button === 2 || (event.button === 0 && event.ctrlKey)) {
        if (event.pointerType !== "touch") engine.cut()
        return
      }
      if (event.button !== 0) return
      if (menuOpenRef.current) {
        closeMenu(false)
        return
      }
      rect = root.getBoundingClientRect()
      rectStale = false
      const [x, y] = local(event)
      if (event.pointerType !== "touch") {
        engine.dab(x, y)
        return
      }
      const timer = window.setTimeout(() => {
        if (simpleRef.current) return
        touch = null
        openMenu(x, y)
      }, LONG_PRESS)
      touch = { id: event.pointerId, x, y, timer }
    }

    const onMove = (event: PointerEvent) => {
      const engine = engineRef.current
      if (!engine) return
      if (event.pointerType !== "touch") {
        if (fromControls(event)) {
          engine.leave()
          return
        }
        if (event.buttons & 2) return
        const events = event.getCoalescedEvents?.() ?? []
        for (const sample of events.length > 0 ? events : [event]) {
          const [x, y] = local(sample)
          engine.hover(x, y, sample.timeStamp)
        }
        return
      }
      if (touch && event.pointerId === touch.id) {
        const [x, y] = local(event)
        const dx = Math.abs(x - touch.x)
        const dy = Math.abs(y - touch.y)
        if (Math.max(dx, dy) < TOUCH_SLOP) return
        window.clearTimeout(touch.timer)
        const start = touch
        touch = null
        if (dx <= dy) return
        root.setPointerCapture(event.pointerId)
        active = event.pointerId
        engine.press(start.x, start.y)
      }
      if (event.pointerId !== active) return
      const events = event.getCoalescedEvents?.() ?? []
      for (const sample of events.length > 0 ? events : [event]) {
        const [x, y] = local(sample)
        engine.move(x, y)
      }
    }

    const onUp = (event: PointerEvent) => {
      const engine = engineRef.current
      if (touch && event.pointerId === touch.id) {
        window.clearTimeout(touch.timer)
        engine?.dab(touch.x, touch.y)
        touch = null
        return
      }
      if (event.pointerId !== active) return
      active = null
      engine?.release()
    }

    const onCancel = (event: PointerEvent) => {
      if (touch && event.pointerId === touch.id) {
        window.clearTimeout(touch.timer)
        touch = null
      }
      if (event.pointerId === active) {
        active = null
        engineRef.current?.release()
      }
    }

    const markRectStale = () => {
      rectStale = true
    }

    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== "touch") engineRef.current?.leave()
    }

    const onContextMenu = (event: MouseEvent) => {
      if (fromControls(event)) return
      event.preventDefault()
      if (!engineRef.current || simpleRef.current) return
      const box = root.getBoundingClientRect()
      openMenu(event.clientX - box.left, event.clientY - box.top)
    }

    root.addEventListener("pointerdown", onDown)
    root.addEventListener("pointermove", onMove)
    root.addEventListener("pointerup", onUp)
    root.addEventListener("pointercancel", onCancel)
    root.addEventListener("pointerenter", markRectStale)
    root.addEventListener("pointerleave", onLeave)
    root.addEventListener("contextmenu", onContextMenu)
    let listening = false
    const onScreen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === listening) return
      listening = entry.isIntersecting
      rectStale = true
      if (listening)
        window.addEventListener("scroll", markRectStale, { passive: true })
      else window.removeEventListener("scroll", markRectStale)
    })
    onScreen.observe(root)
    return () => {
      if (touch) window.clearTimeout(touch.timer)
      root.removeEventListener("pointerdown", onDown)
      root.removeEventListener("pointermove", onMove)
      root.removeEventListener("pointerup", onUp)
      root.removeEventListener("pointercancel", onCancel)
      root.removeEventListener("pointerenter", markRectStale)
      root.removeEventListener("pointerleave", onLeave)
      root.removeEventListener("contextmenu", onContextMenu)
      onScreen.disconnect()
      window.removeEventListener("scroll", markRectStale)
    }
  }, [openMenu, closeMenu])

  useEffect(() => {
    if (!menu) return
    const checked = menuRef.current?.querySelector<HTMLButtonElement>(
      '[aria-checked="true"]'
    )
    checked?.focus({
      preventScroll: true,
      focusVisible: menu.keyboard
    } as FocusOptions)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu(true)
    }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target) ||
        rootRef.current?.contains(target)
      )
        return
      closeMenu(false)
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onDown, true)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onDown, true)
    }
  }, [menu, closeMenu])

  const pick = (index: number, fromKeyboard: boolean) => {
    setColor(index)
    closeMenu(fromKeyboard)
  }

  const pickBrush = (id: BrushId, fromKeyboard: boolean) => {
    setBrush(id)
    closeMenu(fromKeyboard)
  }

  const onMenuKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role^="menuitem"]'
      ) ?? [])
    ]
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
      event.key
    ]
    if (step !== undefined) {
      event.preventDefault()
      items[(index + step + items.length) % items.length]?.focus()
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault()
      items[event.key === "Home" ? 0 : items.length - 1]?.focus()
    } else if (event.key === "Tab") closeMenu(false)
  }

  const openFromTrigger = (event: ReactMouseEvent) => {
    const root = rootRef.current
    const trigger = triggerRef.current
    if (!root || !trigger) return
    if (menu) {
      closeMenu(true)
      return
    }
    const box = root.getBoundingClientRect()
    const button = trigger.getBoundingClientRect()
    openMenu(
      button.left - box.left + button.width / 2,
      button.top - box.top - 6,
      event.detail === 0
    )
  }

  return (
    <figure className="custom-block flex w-full flex-col gap-y-2">
      <div
        ref={rootRef}
        className="group/paint relative aspect-[4/3] w-full select-none overflow-hidden bg-white [-webkit-touch-callout:none] [touch-action:pan-y] after:pointer-events-none after:absolute after:inset-0 after:border after:border-brand-w1/20 lg:aspect-video"
        style={{ cursor: cursor(color) }}
      >
        {!faded && (
          <div className="pointer-events-none absolute inset-0 animate-subtle-pulse motion-reduce:animate-none">
            <svg aria-hidden="true" className="absolute size-0">
              <filter colorInterpolationFilters="sRGB" id="cloudx-paint-gray">
                <feColorMatrix type="matrix" values={GRAY_MATRIX} />
              </filter>
            </svg>
            <Image
              alt=""
              className="object-cover [filter:url(#cloudx-paint-gray)]"
              fill
              quality={75}
              sizes="(max-width: 1024px) 100vw, 846px"
              src={`${ASSETS}/aspen-multi-2880.webp`}
              style={{ opacity: BASE_OPACITY }}
            />
          </div>
        )}
        <canvas
          ref={canvasRef}
          aria-label="Illustration of the Aspen mountains. Move across it to paint it in color."
          role="img"
          className={clsx(
            "absolute inset-0 size-full object-cover transition-opacity duration-500 ease-out",
            ready ? "opacity-100" : "opacity-0"
          )}
          onTransitionEnd={() => setFaded(true)}
        />
        <div
          ref={cloudsRef}
          aria-hidden
          className={clsx(
            "pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out",
            ready ? "opacity-100" : "opacity-0"
          )}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-white to-transparent"
        />

        {menu && (
          <div
            ref={menuRef}
            aria-label="Brush and color"
            role="menu"
            data-paint-ignore
            onKeyDown={onMenuKey}
            className="absolute z-10 flex cursor-default flex-col gap-2 rounded-[14px] border border-[#E6E4E1] bg-white p-1 shadow-[0px_8px_12px_rgba(20,18,11,0.08)]"
          >
            <fieldset
              aria-label="Color"
              className="m-0 flex min-w-0 items-center gap-1 border-0 p-0"
            >
              {SWATCHES.map(({ name, label }, index) => (
                <button
                  key={name}
                  type="button"
                  role="menuitemradio"
                  aria-checked={index === color}
                  aria-label={label}
                  tabIndex={index === color ? 0 : -1}
                  onClick={(event) => pick(index, event.detail === 0)}
                  className={clsx(
                    "size-6 cursor-pointer rounded-full transition-[box-shadow,transform] duration-150 ease-out active:scale-[0.97]",
                    FOCUS_RING,
                    index === color
                      ? "shadow-[0_0_0_1px_#292928,0px_4px_8px_rgba(20,18,11,0.14)]"
                      : "hover:shadow-[0_0_0_1px_rgba(41,41,40,0.2),0px_4px_8px_rgba(20,18,11,0.08)]"
                  )}
                >
                  <Image
                    alt=""
                    className="block size-6"
                    height={24}
                    width={24}
                    unoptimized
                    src={`${ASSETS}/swatch-${name}.svg`}
                  />
                </button>
              ))}
            </fieldset>
            <fieldset
              aria-label="Brush"
              className="m-0 flex min-w-0 items-center justify-center gap-1 border-0 p-0"
            >
              {BRUSHES.map(({ id, label, icon }) => (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={id === brush}
                  aria-label={label}
                  tabIndex={-1}
                  disabled={id !== "dry" && !brushes}
                  onClick={(event) => pickBrush(id, event.detail === 0)}
                  className={clsx(
                    "relative isolate flex size-6 cursor-pointer items-center justify-center rounded-full text-[#292928] transition-[opacity,transform] duration-150 ease-out before:absolute before:inset-0 before:-z-10 before:rounded-full enabled:active:scale-[0.97] disabled:cursor-default disabled:opacity-20",
                    FOCUS_RING,
                    id === brush
                      ? "opacity-100 before:bg-[#E6E4E1]"
                      : "opacity-45 hover:opacity-80"
                  )}
                >
                  <svg
                    aria-hidden="true"
                    className="size-[18px]"
                    viewBox="0 0 12 12"
                  >
                    {icon}
                  </svg>
                </button>
              ))}
            </fieldset>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={(event) => {
                engineRef.current?.reset()
                closeMenu(event.detail === 0)
              }}
              className={clsx(
                "flex h-6 w-full cursor-pointer items-center justify-center rounded-full bg-[#F2F1F0] text-xs text-[#424241] transition-[background-color,transform] duration-150 ease-out hover:bg-[#E6E4E1] active:scale-[0.97]",
                FOCUS_RING
              )}
            >
              Clear
            </button>
          </div>
        )}

        <div
          data-paint-ignore
          className="absolute bottom-4 right-4 flex items-center gap-2"
        >
          <span
            aria-hidden
            className="pointer-events-none hidden rounded-full border border-[#E6E4E1] bg-white px-3 py-2 text-xs text-[#71706E] opacity-0 transition-opacity duration-200 ease-out group-hover/paint:opacity-100 has-[~button:focus-visible]:opacity-100 md:block [@media(hover:none)]:opacity-100"
          >
            <span className="hidden md:inline [@media(hover:none)]:md:hidden">
              Move to paint · right-click for colors
            </span>
            <span className="hidden [@media(hover:none)]:md:inline">
              Swipe sideways to paint · hold for colors
            </span>
          </span>
          <button
            ref={triggerRef}
            type="button"
            aria-expanded={menu !== null}
            aria-haspopup="menu"
            aria-label={`Brush: ${BRUSHES.find(({ id }) => id === brush)?.label}, color: ${SWATCHES[color].label}`}
            disabled={!ready}
            onClick={openFromTrigger}
            className={clsx(
              "hidden size-8 cursor-pointer items-center justify-center rounded-full border border-[#E6E4E1] bg-white shadow-[0px_8px_12px_rgba(20,18,11,0.08)] md:flex",
              FOCUS_RING
            )}
          >
            <Image
              alt=""
              className="block size-4"
              height={16}
              width={16}
              unoptimized
              src={`${ASSETS}/swatch-${SWATCHES[color].name}.svg`}
            />
          </button>
        </div>
      </div>
      {caption && (
        <figcaption className="text-f-p-mobile text-brand-w1/50 lg:text-f-p">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
