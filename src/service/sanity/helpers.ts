import type { SanityImage } from "./types"

// Originals run up to 5760px; cap the source so next/image doesn't fetch and
// re-encode the full file for media rendered far smaller.
const MAX_SOURCE_DIMENSION = 2400
const SOURCE_QUALITY = 100

/**
 * Converts a SanityImage (projected via `imageFragment`) into the flat shape
 * expected by Next.js `<Image>` and the codebase's existing image components.
 *
 * Returns `null` when the image asset is missing (e.g. unpublished reference).
 */
export function getImageUrl(image: SanityImage | null | undefined): {
  src: string
  width: number
  height: number
  blurDataURL: string
  alt: string
} | null {
  if (!image?.asset) return null

  const { asset, alt } = image
  const { width, height } = asset.metadata.dimensions

  const longestSide = Math.max(width, height)
  const scale =
    longestSide > MAX_SOURCE_DIMENSION ? MAX_SOURCE_DIMENSION / longestSide : 1

  return {
    src: sanitySourceUrl(asset.url, scale),
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    blurDataURL: asset.metadata.lqip,
    alt: alt ?? ""
  }
}

function sanitySourceUrl(url: string, scale: number): string {
  if (!url.includes("cdn.sanity.io")) return url

  const source = new URL(url)
  source.searchParams.set("q", String(SOURCE_QUALITY))

  if (scale < 1) {
    // fit=max bounds the longest side to the box without cropping or upscaling.
    source.searchParams.set("w", String(MAX_SOURCE_DIMENSION))
    source.searchParams.set("h", String(MAX_SOURCE_DIMENSION))
    source.searchParams.set("fit", "max")
    source.searchParams.set("auto", "format")
  }

  return source.toString()
}
