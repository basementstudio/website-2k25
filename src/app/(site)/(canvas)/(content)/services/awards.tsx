"use client"

import {
  AnimatePresence,
  m,
  type MotionValue,
  useSpring,
  type Variants
} from "motion/react"
import Image from "next/image"
import { memo, useMemo, useState } from "react"

import { useDeviceDetect } from "@/hooks/use-device-detect"
import { useMedia } from "@/hooks/use-media"
import { cn } from "@/utils/cn"
import { formatDate } from "@/utils/format-date"

import type { AwardDisplay } from "./page"

const WIDTH = 232
const HEIGHT = 308
const SPRING = { stiffness: 1000, damping: 50, mass: 0.05 }
const GRID_COLS = 6
const GRID_ROWS = 8

export const Awards = ({ data }: { data: AwardDisplay[] }) => {
  const isDesktop = useMedia("(min-width: 1024px)")
  const [currentAward, setCurrentAward] = useState<AwardDisplay | null>(null)
  const [isRevealing, setIsRevealing] = useState(false)
  const certificateX = useSpring(0, SPRING)
  const certificateY = useSpring(0, SPRING)

  const sortedAwards = useMemo(() => {
    return [...data].sort((a, b) => {
      const dateA = new Date(a.date)
      const dateB = new Date(b.date)
      const dateComparison = dateB.getTime() - dateA.getTime()

      if (dateComparison === 0) return a.title.localeCompare(b.title)

      return dateComparison
    })
  }, [data])

  return (
    <>
      <div className="grid-layout">
        <div className="col-span-full flex gap-2 text-f-h3-mobile text-brand-g1 lg:text-f-h3">
          <h2>Awards</h2>
          <p>x{data.length}</p>
        </div>
        <div className="col-span-full">
          <ul
            onMouseEnter={(event) => {
              if (!isDesktop) return
              certificateX.jump(event.clientX - WIDTH / 2)
              certificateY.jump(event.clientY - HEIGHT / 2)
            }}
            onMouseMove={(event) => {
              if (!isDesktop) return
              certificateX.set(event.clientX - WIDTH / 2)
              certificateY.set(event.clientY - HEIGHT / 2)
            }}
            onMouseLeave={() => setIsRevealing(false)}
            className="col-span-full text-brand-w1"
          >
            {sortedAwards.map((award) => (
              <li
                key={award._id}
                onMouseEnter={() => {
                  if (!isDesktop) return
                  if (award.certificate) setCurrentAward(award)
                  setIsRevealing(Boolean(award.certificate))
                }}
                className="group relative grid grid-cols-12 gap-2 [&:first-child>.item]:after:absolute [&:first-child>.item]:after:-top-px [&:first-child>.item]:after:left-0 [&:first-child>.item]:after:w-full [&:first-child>.item]:after:border-t [&:first-child>.item]:after:border-brand-w1/20"
              >
                <div className="item relative col-span-12 grid grid-cols-12 items-center gap-2 border-b border-brand-w1/20 py-0 pb-1 pt-0.75 lg:py-1.5">
                  <span className="col-span-6 line-clamp-1 text-f-p-mobile lg:col-span-4 lg:text-f-h3 2xl:col-span-3">
                    {award.title}
                  </span>
                  <span className="col-start-7 col-end-10 line-clamp-1 text-f-p-mobile text-brand-w2 lg:col-span-4 lg:text-f-h4 2xl:col-span-3">
                    {award.projectName}
                  </span>
                  <span
                    suppressHydrationWarning
                    className="col-span-3 text-right text-f-p-mobile text-brand-w2 lg:col-span-3 lg:col-start-10 lg:text-f-h4"
                  >
                    {formatDate(
                      award.date,
                      false,
                      "UTC",
                      isDesktop ? false : true
                    )}
                  </span>
                </div>
                <div className="with-diagonal-lines group-hover:animate-diagonal-lines pointer-events-none !absolute -top-px bottom-0 left-0 right-0 opacity-0 transition-opacity duration-0 group-hover:opacity-100" />
              </li>
            ))}
          </ul>
        </div>
      </div>
      {isDesktop && currentAward?.certificate && (
        <HoverCertificate
          award={currentAward}
          isRevealing={isRevealing}
          certificateX={certificateX}
          certificateY={certificateY}
        />
      )}
    </>
  )
}

const HoverCertificate = memo(
  ({
    isRevealing,
    award,
    certificateX,
    certificateY
  }: {
    isRevealing: boolean
    award: AwardDisplay
    certificateX: MotionValue<number>
    certificateY: MotionValue<number>
  }) => {
    const { isSafari } = useDeviceDetect()

    const certificateDimensions = { width: 232, height: 307.73 }

    const gridCells = useMemo(() => {
      const cells = []
      for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
          const index = row * GRID_COLS + col
          const manhattanDistance = row + col
          cells.push({ row, col, index, manhattanDistance })
        }
      }
      return cells
    }, [])

    // cell animation
    const cellVariants: Variants = useMemo(
      () => ({
        hidden: {
          scale: 0.95,
          opacity: 0
        },
        visible: ({ manhattanDistance }: { manhattanDistance: number }) => {
          const maxDistance = GRID_ROWS - 1 + (GRID_COLS - 1)
          const normalizedDistance = manhattanDistance / maxDistance

          return {
            scale: 1,
            opacity: 1,
            transition: {
              duration: 0.7,
              delay: normalizedDistance * 0.15,
              ease: [0.16, 1, 0.3, 1],
              type: "keyframes"
            }
          }
        },
        exit: ({ manhattanDistance }: { manhattanDistance: number }) => {
          const maxDistance = GRID_ROWS - 1 + (GRID_COLS - 1)
          const normalizedDistance = manhattanDistance / maxDistance

          return {
            scale: 0,
            opacity: 0,
            willChange: "transform, opacity",
            transition: {
              duration: 0.7,
              delay: (1 - normalizedDistance) * 0.15,
              ease: [0.16, 1, 0.3, 1],
              type: "keyframes"
            }
          }
        }
      }),
      []
    )

    if (!award.certificate) return null

    return (
      <m.div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          zIndex: 100,
          display: "flex",
          width: WIDTH,
          height: HEIGHT,
          overflow: "hidden",
          pointerEvents: "none",
          x: certificateX,
          y: certificateY,
          willChange: "transform"
        }}
      >
        {/* SVG Mask for grid reveal */}
        {!isSafari && (
          <svg
            width="0"
            height="0"
            className="absolute"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <clipPath id="grid-mask">
                <AnimatePresence mode="wait">
                  {isRevealing ? (
                    <>
                      {gridCells.map((cell) => (
                        <m.rect
                          key={cell.index}
                          custom={{
                            manhattanDistance: cell.manhattanDistance
                          }}
                          variants={cellVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                          x={
                            cell.col *
                              (certificateDimensions.width / GRID_COLS) -
                            0.5
                          }
                          y={
                            cell.row *
                              (certificateDimensions.height / GRID_ROWS) -
                            0.5
                          }
                          width={certificateDimensions.width / GRID_COLS + 1}
                          height={certificateDimensions.height / GRID_ROWS + 1}
                        />
                      ))}
                      <m.rect
                        key="full-mask"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{
                          opacity: 0,
                          transition: { duration: 0.1, delay: 0 }
                        }}
                        transition={{ delay: 0.4, duration: 0.1 }}
                        x="-1"
                        y="-1"
                        width={certificateDimensions.width + 2}
                        height={certificateDimensions.height + 2}
                        fill="white"
                      />
                    </>
                  ) : null}
                </AnimatePresence>
              </clipPath>
            </defs>
          </svg>
        )}

        <div
          className={cn("h-full w-full overflow-hidden", {
            "transition-opacity duration-300": isSafari,
            "opacity-0": isSafari && !isRevealing,
            "opacity-100": isSafari && isRevealing
          })}
          style={
            isSafari
              ? undefined
              : {
                  clipPath: "url(#grid-mask)"
                }
          }
        >
          <Image
            key={award._id}
            src={award.certificate.url}
            alt={award.certificate.alt ?? ""}
            fill
            sizes={`${WIDTH}px`}
            className="max-h-[307.73px] w-full object-cover"
            data-numeric-id={award._id}
            loading="eager"
          />
        </div>
      </m.div>
    )
  }
)

HoverCertificate.displayName = "HoverCertificate"
