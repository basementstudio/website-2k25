import Image from "next/image"

import type { BrandLogoImage } from "@/app/(site)/(canvas)/(content)/(home)/brands"

interface BrandLogoProps {
  logo: BrandLogoImage
  scale?: number
}

export const BrandLogo = ({ logo, scale = 1 }: BrandLogoProps) => {
  const { frame } = logo
  const toContainerWidth = (share: number) => `${share * scale}cqw`

  return (
    <div
      className="relative"
      style={{
        width: toContainerWidth(frame.width),
        height: toContainerWidth(frame.height)
      }}
    >
      <Image
        src={logo.src}
        alt={logo.alt}
        width={logo.width}
        height={logo.height}
        className="absolute max-w-none"
        style={{
          width: toContainerWidth(frame.imageWidth),
          height: "auto",
          left: toContainerWidth(frame.offsetX),
          top: toContainerWidth(frame.offsetY)
        }}
      />
    </div>
  )
}
