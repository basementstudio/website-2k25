import { ImageBitmapLoader, ImageLoader, Texture, TextureLoader } from "three"

// Decode from a blob because createImageBitmap(img) can still decode
// synchronously on Chrome. Most of the scene uses glTF UVs (no Y flip).
export class SceneTextureLoader extends TextureLoader {
  protected flipY = false

  override load(
    ...[url, onLoad, onProgress, onError]: Parameters<TextureLoader["load"]>
  ) {
    const texture = new Texture()
    texture.flipY = false
    const finish = (image: ImageBitmap | HTMLImageElement) => {
      texture.image = image
      texture.needsUpdate = true
      onLoad?.(texture)
    }

    // Some browsers expose createImageBitmap but reject particular formats.
    const fallback = () => {
      texture.flipY = this.flipY
      new ImageLoader(this.manager).load(url, finish, onProgress, onError)
    }

    if (typeof createImageBitmap === "function") {
      // WebGL ignores flipY on ImageBitmaps, so orient them at decode time.
      const loader = new ImageBitmapLoader(this.manager)
      if (this.flipY) {
        loader.setOptions({
          imageOrientation: "flipY",
          premultiplyAlpha: "none"
        })
      }
      loader.load(url, finish, onProgress, fallback)
    } else {
      fallback()
    }
    return texture
  }
}

export class FlippedSceneTextureLoader extends SceneTextureLoader {
  protected override flipY = true
}
