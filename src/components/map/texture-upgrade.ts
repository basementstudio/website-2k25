import {
  type Camera,
  CompressedTexture,
  Frustum,
  Matrix4,
  type Mesh,
  type Object3D,
  type Source,
  type Texture,
  type WebGLRenderer
} from "three"
import type { GLTF } from "three/examples/jsm/Addons.js"

import { getKTX2Loader } from "@/hooks/use-ktx2-loader"

import { enqueueUpgrade, UPGRADE_PRIORITY } from "./upgrade-queue"

interface PreviewImage {
  extras?: { full?: string }
}

interface PreviewTexture {
  source?: number
  extensions?: { EXT_texture_webp?: { source: number } }
}

const isTexture = (value: unknown): value is Texture =>
  typeof value === "object" && value !== null && "isTexture" in value

const materialTextures = (object: Object3D, visit: (t: Texture) => void) => {
  const material = (object as Mesh).material
  if (!material) return

  for (const entry of Array.isArray(material) ? material : [material]) {
    for (const value of Object.values(entry)) {
      if (isTexture(value)) visit(value)
    }
    const uniforms = (
      entry as { uniforms?: Record<string, { value: unknown }> }
    ).uniforms
    if (!uniforms) continue
    for (const uniform of Object.values(uniforms)) {
      if (isTexture(uniform.value)) visit(uniform.value)
    }
  }
}

export interface PreviewTextures {
  /** Keyed by `Source`, which every clone of a texture shares. */
  urls: Map<Source, string>
  /** The textures the loader itself created, by full-resolution URL. */
  textures: Map<string, Set<Texture>>
}

/**
 * Maps each preview image in a `*-preview.glb` to the full-resolution file it
 * stands in for (see scripts/3d-assets/build-previews.ts).
 */
export const collectPreviewTextures = (gltfs: GLTF[]): PreviewTextures => {
  const urls = new Map<Source, string>()
  const textures = new Map<string, Set<Texture>>()

  for (const { parser } of gltfs) {
    const images = parser.json.images as PreviewImage[] | undefined
    const definitions = parser.json.textures as PreviewTexture[] | undefined
    if (!images || !definitions) continue

    parser.associations.forEach((reference, object) => {
      if (!isTexture(object) || reference.textures === undefined) return

      const definition = definitions[reference.textures]
      const image =
        definition.extensions?.EXT_texture_webp?.source ?? definition.source
      const url = image === undefined ? undefined : images[image]?.extras?.full
      if (!url) return

      urls.set(object.source, url)
      if (!textures.has(url)) textures.set(url, new Set())
      textures.get(url)!.add(object)
    })
  }

  return { urls, textures }
}

// Swaps the preview for the original inside the existing Texture, so every
// material, uniform and captured reference picks it up without being told.
const replaceInPlace = (target: Texture, full: CompressedTexture) => {
  // While `source` is still the preview's: that is how three finds the GPU
  // texture to release.
  target.dispose()

  target.source = full.source
  target.mipmaps = full.mipmaps
  target.format = full.format
  target.type = full.type
  target.internalFormat = full.internalFormat
  target.premultiplyAlpha = full.premultiplyAlpha
  target.unpackAlignment = full.unpackAlignment
  target.generateMipmaps = false
  // The preview is a plain Texture. three picks the upload path off the flag,
  // and `clone()` builds from the prototype's constructor.
  Object.setPrototypeOf(target, CompressedTexture.prototype)
  ;(target as { isCompressedTexture?: boolean }).isCompressedTexture = true
  target.needsUpdate = true
}

export const upgradePreviewTextures = ({
  previews,
  scene,
  camera,
  gl
}: {
  previews: PreviewTextures
  scene: Object3D
  camera: Camera
  gl: WebGLRenderer
}) => {
  if (previews.urls.size === 0) return

  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse
    )
  )

  const targets = new Map<string, Set<Texture>>()
  previews.textures.forEach((textures, url) => {
    targets.set(url, new Set(textures))
  })
  const inView = new Set<string>()

  // The live scene also holds textures cloned since load: cloning a material
  // clones the textures in its uniforms.
  const scan = (visit: (texture: Texture, url: string, at: Object3D) => void) =>
    scene.traverse((object) => {
      materialTextures(object, (texture) => {
        const url = previews.urls.get(texture.source)
        if (url) visit(texture, url, object)
      })
    })

  let checked: Object3D | undefined
  let visible = false
  scan((texture, url, object) => {
    targets.get(url)?.add(texture)

    if (checked !== object) {
      checked = object
      visible = frustum.intersectsObject(object)
    }
    if (visible) inView.add(url)
  })

  const ktx2 = getKTX2Loader(gl)
  const loaded = new Map<string, CompressedTexture>()

  const jobs = Array.from(targets, ([url, textures]) =>
    enqueueUpgrade(
      inView.has(url) ? UPGRADE_PRIORITY.inView : UPGRADE_PRIORITY.offscreen,
      async () => {
        const full = (await ktx2.loadAsync(url)) as CompressedTexture
        loaded.set(url, full)
        textures.forEach((texture) => replaceInPlace(texture, full))
      }
    )
  )

  // A material cloned while the originals were streaming still shares the
  // preview's Source.
  Promise.all(jobs).then(() =>
    scan((texture, url) => {
      const full = loaded.get(url)
      if (full) replaceInPlace(texture, full)
    })
  )
}
