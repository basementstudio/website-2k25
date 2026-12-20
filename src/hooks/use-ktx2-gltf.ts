import { useGLTF } from "@react-three/drei"
import { useThree } from "@react-three/fiber"
import type { GLTF } from "three/examples/jsm/Addons.js"
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js"

import { DRACO_DECODER_PATH } from "@/lib/3d-config/decoder-paths"

import { getKTX2Loader } from "./use-ktx2-loader"

type KTX2Capable = { setKTX2Loader: (loader: KTX2Loader) => unknown }

// The preloaded GLBs can all finish in one turn. Give input a chance to
// run between parsing a file and building its scene graph on phones.
let nextScene = Promise.resolve()
const yieldBeforeScene = () => ({
  name: "yieldBeforeScene",
  beforeRoot: () => {
    if (window.innerWidth >= 1024) return null
    nextScene = nextScene.then(
      () => new Promise<void>((resolve) => setTimeout(resolve, 0))
    )
    return nextScene
  }
})

export function useKTX2GLTF<T extends GLTF>(
  path: string,
  draco?: string,
  useCaching?: boolean
): T
// An array is one `Promise.all`; separate calls suspend serially.
export function useKTX2GLTF<T extends GLTF>(
  paths: string[],
  draco?: string,
  useCaching?: boolean
): T[]
export function useKTX2GLTF<T extends GLTF>(
  path: string | string[],
  draco = DRACO_DECODER_PATH,
  useCaching = true
): T | T[] {
  const { gl } = useThree()

  return useGLTF(path, draco, useCaching, (loader) => {
    loader.register(yieldBeforeScene)
    ;(loader as unknown as KTX2Capable).setKTX2Loader(getKTX2Loader(gl))
  }) as unknown as T | T[]
}
