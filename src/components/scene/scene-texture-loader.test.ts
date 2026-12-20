import assert from "node:assert/strict"
import { test } from "node:test"

import { ImageBitmapLoader, ImageLoader, type Texture } from "three"

import {
  FlippedSceneTextureLoader,
  SceneTextureLoader
} from "./scene-texture-loader"

test("bitmap and image fallback populate the same unflipped texture returned to the caller", (t) => {
  const original = globalThis.createImageBitmap
  t.after(() => {
    if (original) globalThis.createImageBitmap = original
    else Reflect.deleteProperty(globalThis, "createImageBitmap")
  })

  const bitmap = {} as ImageBitmap
  const image = {} as HTMLImageElement
  const decode: ImageBitmapLoader["load"] = (url, done, _progress, fail) => {
    if (url === "unsupported.webp") fail?.(new Error("Unsupported format"))
    else done?.(bitmap)
  }
  const fallback: ImageLoader["load"] = (_url, done) => {
    done?.(image)
    return image
  }
  const loadBitmap = t.mock.method(ImageBitmapLoader.prototype, "load", decode)
  const loadImage = t.mock.method(ImageLoader.prototype, "load", fallback)

  const check = (url: string, expected: ImageBitmap | HTMLImageElement) => {
    const loaded: Texture[] = []
    const texture = new SceneTextureLoader().load(url, (result) =>
      loaded.push(result)
    )
    assert.equal(loaded.length, 1)
    assert.equal(loaded[0], texture)
    assert.equal(texture.image, expected)
    assert.equal(texture.flipY, false)
    assert.equal(texture.version, 1)
  }

  globalThis.createImageBitmap = async () => bitmap
  check("supported.webp", bitmap)
  check("unsupported.webp", image)
  Reflect.deleteProperty(globalThis, "createImageBitmap")
  check("legacy.webp", image)
  assert.equal(loadBitmap.mock.callCount(), 2)
  assert.equal(loadImage.mock.callCount(), 2)
})

test("the moon is flipped exactly once for bitmap and fallback images", (t) => {
  const original = globalThis.createImageBitmap
  t.after(() => {
    if (original) globalThis.createImageBitmap = original
    else Reflect.deleteProperty(globalThis, "createImageBitmap")
  })
  globalThis.createImageBitmap = async () => ({}) as ImageBitmap
  const options = t.mock.method(ImageBitmapLoader.prototype, "setOptions")
  const decode: ImageBitmapLoader["load"] = (_url, done) => {
    done?.({} as ImageBitmap)
  }
  t.mock.method(ImageBitmapLoader.prototype, "load", decode)
  const loader = new FlippedSceneTextureLoader()
  assert.equal(loader.load("moon.webp").flipY, false)
  assert.deepEqual(options.mock.calls[0].arguments[0], {
    imageOrientation: "flipY",
    premultiplyAlpha: "none"
  })

  Reflect.deleteProperty(globalThis, "createImageBitmap")
  t.mock.method(ImageLoader.prototype, "load", () => ({}) as HTMLImageElement)
  assert.equal(loader.load("moon.webp").flipY, true)
})
