"use client"

import { BrandLogo } from "@/components/brands/brand-logo"
import { useMedia } from "@/hooks/use-media"
import { cn } from "@/utils/cn"

import type { Brand, BrandLogoImage } from "./brands"

const COLUMNS = 3

type MobileBrand = Brand & { logo: BrandLogoImage }

function MobileLogo({ brand }: { brand: MobileBrand }) {
  // Symbol paths from the client artwork. The full wordmarks are too wide
  // to share a visual baseline with the standalone X in the first row.
  if (brand._id === "client-spacex-ai") {
    return (
      <svg
        role="img"
        aria-label="SpaceX"
        viewBox="99.94 0.54 46.87 17.87"
        className="w-[50cqw] -translate-y-[5%] translate-x-[10%] fill-brand-w2"
      >
        <path d="M146.805 0.544922V0.561523C141.398 1.00137 120.15 3.63015 105.414 18.4062H99.9458L100.557 17.7988C103.641 14.8268 117.282 2.23051 146.803 0.542969L146.805 0.544922ZM120.998 18.4043H115.584L110.775 14.9082H110.777C111.663 14.2168 112.602 13.5232 113.51 12.9014L120.998 18.4043ZM109.604 9.87891C108.627 10.4554 107.562 11.1202 106.646 11.7334L100.298 7.09863H105.705L109.604 9.87891Z" />
      </svg>
    )
  }
  if (brand._id === "client-vercel") {
    return (
      <svg
        role="img"
        aria-label="Vercel"
        viewBox="0 0 27.574 24"
        className="w-[26cqw] -translate-y-[6%] fill-brand-w2"
      >
        <path d="M13.787 0 27.574 24H0Z" />
      </svg>
    )
  }

  // Size the visible artwork, excluding transparent padding in the source.
  const { width, height } = brand.logo.frame
  const aspect = width / height
  const scale = Math.min(
    72 / width,
    25 / height,
    Math.max(1.25, 2.5 / Math.sqrt(aspect))
  )
  return <BrandLogo logo={brand.logo} scale={scale} />
}

export const BrandsMobile = ({ brands }: { brands: MobileBrand[] }) => {
  const isDesktop = useMedia("(min-width: 1024px)")

  if (isDesktop || !brands.length) return null

  // Fill whole rows first. Any remaining logos rotate into those same cells.
  const cellCount = Math.ceil(brands.length / (2 * COLUMNS)) * COLUMNS

  return (
    <section className="grid-layout isolate !gap-y-0 lg:!hidden">
      <div className="grid-layout col-span-full !px-0">
        <h2 className="col-span-full mb-2 text-f-h3-mobile text-brand-g1 lg:col-start-3 lg:col-end-7 lg:text-f-h3">
          Trusted by Visionaries
        </h2>
      </div>

      <div className="col-span-full grid grid-cols-3 gap-3 py-2">
        {brands.slice(0, cellCount).map((brand, index) => {
          const alternate = brands[index + cellCount]
          const delay = ((index * 23 + 17) % 31) * 0.5

          return (
            <div
              key={brand._id}
              className="relative aspect-square after:pointer-events-none after:absolute after:inset-0 after:border after:border-brand-w1/20 md:aspect-video"
            >
              <div className="with-dots h-full overflow-hidden [container-type:inline-size]">
                <div
                  className={cn(
                    "absolute inset-0 grid grid-rows-[100%_100%] place-items-center",
                    alternate && "motion-safe:animate-logo-swap"
                  )}
                  style={{ animationDelay: `${delay}s` }}
                >
                  <MobileLogo brand={brand} />
                  {alternate && <MobileLogo brand={alternate} />}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
