import { CloudxWater } from "../cloudx-water"

type InteractiveEmbedProps = {
  embed?: string
  caption?: string
}

export const InteractiveEmbed = ({ embed, caption }: InteractiveEmbedProps) => {
  switch (embed) {
    case "cloudx-water":
      return <CloudxWater caption={caption} />
    default:
      return null
  }
}
