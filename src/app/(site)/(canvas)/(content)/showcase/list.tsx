import * as AccordionPrimitive from "@radix-ui/react-accordion"
import { m } from "motion/react"
import Image from "next/image"
import Link from "next/link"
import { memo, useCallback, useState } from "react"

import { Arrow } from "@/components/primitives/icons/arrow"
import { LazyVideo } from "@/components/primitives/lazy-video"
import { Video } from "@/components/primitives/video"
import { resolveVideoSource } from "@/lib/video/resolve-source"
import { getImageUrl } from "@/service/sanity/helpers"
import { cn } from "@/utils/cn"

import type { ShowcaseProject } from "./sanity"

interface AccordionListItemProps {
  project: ShowcaseProject
  index: number
  disabled: boolean
}

const AccordionListItem = memo(
  ({ project, index, disabled }: AccordionListItemProps) => {
    const [firstItemSeen, setFirstItemSeen] = useState(false)
    const icon = getImageUrl(project.icon)
    return (
      <AccordionPrimitive.Item
        key={index}
        className="grid-layout [&:last-of-type>button]:border-b"
        value={index.toString()}
      >
        <AccordionPrimitive.Trigger
          className={cn(
            "[&[data-state=open]_.diagonal-lines]:opacity-0",
            "group relative col-span-12 grid grid-cols-12 grid-rows-[repeat(2,auto)] items-center gap-x-2 gap-y-0 border-t border-brand-w1/20 py-1.5 transition-all duration-300 focus-visible:!ring-offset-0",
            disabled && "pointer-events-none",
            true ? "cursor-n-resize" : "cursor-ns-resize"
          )}
          disabled={disabled}
          tabIndex={disabled ? -1 : undefined}
        >
          {!disabled && (
            <div className="diagonal-lines group-hover:with-diagonal-lines group-hover:animate-diagonal-lines pointer-events-none !absolute -bottom-px -top-px left-0 right-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          )}
          <div
            className={cn(
              "contents",
              disabled &&
                "duration-300 [&>*]:opacity-30 [&>*]:transition-opacity"
            )}
          >
            <div className="relative col-span-4 flex items-center gap-2 text-f-h3 text-brand-w2 transition-opacity duration-300">
              {icon?.src ? (
                <Image
                  src={icon.src}
                  alt={icon.alt ?? ""}
                  width={icon.width}
                  height={icon.height}
                  className="mb-px size-4.5 rounded-full border border-brand-w1/10"
                  priority
                />
              ) : null}
              <p>{project.client?.title}</p>
            </div>

            <p className="relative col-start-5 col-end-11 inline-flex flex-wrap text-pretty text-f-p leading-none text-brand-w2">
              {project.categories?.map((cat, idx) => (
                <span key={cat.title}>
                  {cat.title}
                  {idx !== (project.categories?.length ?? 0) - 1 && (
                    <span className="inline-block px-1 text-brand-g1">,</span>
                  )}
                </span>
              ))}
            </p>
            <p className="relative col-start-11 col-end-12 text-left text-f-p text-brand-w2">
              {project.year}
            </p>
            <Link
              href={`/showcase/${project.slug}`}
              className="view-project relative col-start-12 col-end-13 space-x-px text-right text-f-p text-brand-w2"
              tabIndex={disabled ? -1 : undefined}
            >
              <span className="actionable actionable-no-underline gap-x-1">
                <span className="actionable actionable-inanimate">
                  View Work
                </span>
                <Arrow className="inline-block size-4" />
              </span>
            </Link>
          </div>

          <AccordionPrimitive.Content
            className={cn(
              "group",
              "col-span-12",
              "overflow-hidden",
              "will-change-[opacity,transform]",
              "data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down",
              disabled && "opacity-30"
            )}
          >
            <Link
              href={`/showcase/${project.slug}`}
              className={cn(
                "grid grid-cols-12 gap-2 pb-0.5 pt-4",
                "transition-opacity duration-200 group-data-[state=closed]:opacity-0 group-data-[state=open]:opacity-100"
              )}
              tabIndex={-1}
              aria-label={`View ${project.title ?? "Untitled"}`}
            >
              {project.showcase?.map((item, imgIndex, array) => {
                const img = getImageUrl(item.image)
                const videoSource = resolveVideoSource({
                  mux: item.muxVideo,
                  legacy: item.video
                })
                const elementToRender = videoSource ? (
                  videoSource.type === "mux" ? (
                    <LazyVideo
                      key={imgIndex}
                      playbackId={videoSource.playbackId}
                      autoPlay
                      playsInline
                      muted
                      maxResolution="720p"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Video
                      key={imgIndex}
                      src={videoSource.url}
                      mimeType={videoSource.mimeType}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                    />
                  )
                ) : (
                  <Image
                    key={imgIndex}
                    src={img?.src ?? ""}
                    alt={img?.alt ?? ""}
                    fill
                    sizes="(max-width: 1024px) 90vw, 15vw"
                    priority
                  />
                )

                return (
                  <m.div
                    key={imgIndex}
                    initial={{ opacity: 0 }}
                    whileInView={{
                      opacity:
                        index === 0 && !firstItemSeen
                          ? [null, 1, 0, 1, 0, 1]
                          : 1
                    }}
                    transition={{
                      delay:
                        (index === 0 && !firstItemSeen
                          ? imgIndex * 0.1
                          : imgIndex * 0.05) + 0.1,
                      duration: 0.3
                    }}
                    onAnimationComplete={() => {
                      if (firstItemSeen) return
                      if (imgIndex === array.length - 1) {
                        setFirstItemSeen(true)
                      }
                    }}
                    className="relative col-span-2 aspect-video"
                  >
                    {elementToRender}
                  </m.div>
                )
              })}
            </Link>
          </AccordionPrimitive.Content>
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Item>
    )
  }
)
AccordionListItem.displayName = "AccordionListItem"

export const List = memo(
  ({
    projects,
    disabledSlugs
  }: {
    projects: ShowcaseProject[]
    disabledSlugs: Set<string> | null
  }) => {
    const [itemOpen, setItemOpen] = useState<string>()

    const handleValueChange = useCallback((value: string) => {
      setItemOpen(value)
    }, [])

    return (
      <AccordionPrimitive.Root
        className="m-0 w-full p-0"
        type="single"
        collapsible
        value={itemOpen}
        onValueChange={handleValueChange}
        defaultValue="0"
      >
        {projects.map((item, index) => (
          <AccordionListItem
            key={item.title + index}
            project={item}
            index={index}
            disabled={disabledSlugs?.has(item.slug) ?? false}
          />
        ))}
      </AccordionPrimitive.Root>
    )
  }
)
List.displayName = "List"
