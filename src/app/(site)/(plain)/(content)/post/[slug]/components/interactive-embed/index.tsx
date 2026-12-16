import { stegaClean } from "next-sanity"

import { CloudxPaint } from "../cloudx-paint"
import { CloudxWater } from "../cloudx-water"

type InteractiveEmbedProps = {
  embed?: string
  caption?: string
}

export const InteractiveEmbed = ({ embed, caption }: InteractiveEmbedProps) => {
  switch (stegaClean(embed)) {
    case "cloudx-water":
      return <CloudxWater caption={caption} />
    case "cloudx-paint":
      return <CloudxPaint caption={caption} />
    default:
      return null
  }
}
