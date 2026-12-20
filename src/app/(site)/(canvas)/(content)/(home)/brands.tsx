import { BrandsDesktop } from "@/components/brands"
import { balanceLogo, type LogoFrame } from "@/components/brands/balance-logo"
import {
  fullFrameBounds,
  measureLogoBounds
} from "@/components/brands/logo-bounds"
import { getImageUrl } from "@/service/sanity/helpers"

import { BrandsMobile } from "./brands-mobile"
import type { HomepageData, SanityClient } from "./sanity"

export type BrandLogoImage = {
  src: string
  width: number
  height: number
  alt: string
  frame: LogoFrame
}

export type Brand = {
  _id: string
  _title: string
  logo: BrandLogoImage | null
  website: string | null
}

/** Convert Sanity client data to the Brand shape used by brand components. */
async function toBrand(client: SanityClient): Promise<Brand> {
  const brand = {
    _id: client._id,
    _title: client.title,
    website: client.website
  }
  const img = getImageUrl(client.logo)
  if (!img) return { ...brand, logo: null }

  const bounds =
    (await measureLogoBounds(img.src)) ??
    fullFrameBounds(img.width / img.height)

  return {
    ...brand,
    logo: {
      src: img.src,
      alt: img.alt,
      width: img.width,
      height: Math.round(img.width / bounds.aspectRatio),
      frame: balanceLogo(bounds, client.logoScale ?? 1)
    }
  }
}

export const Brands = async ({ data }: { data: HomepageData }) => {
  const brands = (
    await Promise.all((data.homepage.clients ?? []).map(toBrand))
  ).filter(
    (c): c is Brand & { logo: NonNullable<Brand["logo"]> } => c.logo !== null
  )

  return (
    <>
      <BrandsDesktop brands={brands} />
      <BrandsMobile brands={brands} />
    </>
  )
}
