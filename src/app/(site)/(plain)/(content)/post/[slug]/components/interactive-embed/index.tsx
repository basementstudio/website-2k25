import { stegaClean } from "next-sanity"

import { CloudxWater } from "../cloudx-water"

type InteractiveEmbedProps = {
  embed?: string
  caption?: string
}

export const InteractiveEmbed = ({ embed, caption }: InteractiveEmbedProps) => {
  switch (stegaClean(embed)) {
    case "cloudx-water":
      return <CloudxWater caption={caption} />
    default:
      return null
  }
}
