import { type ArtSources, buildLayers } from "./build"

self.onmessage = async (event: MessageEvent<ArtSources>) => {
  try {
    const layers = await buildLayers(event.data, {
      canvas: (width, height) => new OffscreenCanvas(width, height),
      finish: (canvas) => (canvas as OffscreenCanvas).transferToImageBitmap(),
      yield: () => Promise.resolve()
    })
    const sprites = (layers.clouds ?? []).flatMap((cloud) => [
      cloud.base,
      ...cloud.colors,
      cloud.alpha
    ])
    const transfer = [
      layers.base,
      ...layers.colors,
      ...sprites
    ] as ImageBitmap[]
    self.postMessage({ layers }, { transfer })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
