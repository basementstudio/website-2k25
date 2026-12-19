import type { AssetsResult } from "@/components/assets-provider/fetch-assets"

import { DRACO_DECODER_PATH } from "./decoder-paths"

/**
 * Everything the office's first frame waits on, by how the loaders request it.
 * Preloading this from the HTML lets the downloads overlap the JS that will
 * ask for them; anything left out is discovered only after the scene mounts.
 */
export const getBootAssets = (assets: AssetsResult) => ({
  fetch: [
    assets.officeWireframe,
    `${DRACO_DECODER_PATH}draco_wasm_wrapper.js`,
    `${DRACO_DECODER_PATH}draco_decoder.wasm`,
    assets.previews.office,
    assets.previews.officeItems,
    assets.previews.bakes,
    assets.previews.outdoor,
    assets.routingElements,
    assets.godrays,
    assets.basketballNet,
    assets.previews.outdoorCars
  ],
  image: [
    ...new Set([
      ...assets.matcaps.map((matcap) => matcap.file),
      ...assets.glassReflexes.map((reflex) => reflex.url),
      assets.mapTextures.rain
    ])
  ]
})
