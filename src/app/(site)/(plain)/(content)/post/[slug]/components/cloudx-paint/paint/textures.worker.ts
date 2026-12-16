import {
  BRUSH_IDS,
  generateBrush,
  type TextureRequest,
  type TextureSets
} from "./generate"
import type { Gray } from "./textures"

self.onmessage = (event: MessageEvent<TextureRequest>) => {
  try {
    const textures: TextureSets<Gray> = {}
    for (const id of BRUSH_IDS) {
      const set = generateBrush(event.data, id, (gray) => gray)
      if (set) Object.assign(textures, { [id]: set })
    }
    const transfer = Object.values(textures).flatMap((set) =>
      Object.values(set as Record<string, Gray>).map((gray) => gray.data.buffer)
    )
    self.postMessage({ textures }, { transfer })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
