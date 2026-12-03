import { randomId } from "@/utils/random-id"

import { BaseRoad } from "./chunks/base-road"
import { Chunk, ChunnkProps } from "./use-road"

export const getNewChunk = (): Chunk => {
  return {
    id: randomId(),
    Component: BaseRoad as (props: ChunnkProps) => React.ReactElement
  }
}
