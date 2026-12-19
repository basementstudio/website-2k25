"use client"

import { useLoader, useThree } from "@react-three/fiber"
import { memo, Suspense, useEffect, useMemo } from "react"
import {
  DataTexture,
  DataUtils,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoColorSpace,
  type Object3D,
  RawShaderMaterial,
  RGBAFormat,
  ShaderMaterial,
  Texture,
  TextureLoader
} from "three"

import { useAssets } from "@/components/assets-provider"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { cctvConfig } from "@/components/postprocessing/renderer"
import { getKTX2Loader } from "@/hooks/use-ktx2-loader"
import { useMesh } from "@/hooks/use-mesh"
import { markCanvasBootStage } from "@/lib/canvas-boot"

import { enqueueUpgrade, UPGRADE_PRIORITY } from "./upgrade-queue"

interface Bake {
  lightmap?: Texture
  aomap?: Texture
  matcap?: {
    texture: Texture
    isGlass: boolean
  }
  reflex?: Texture
}

interface TextureUpdate {
  mesh: Mesh
  texture: Texture
  intensity?: number
}

const addLightmap = (update: TextureUpdate) => {
  if (!update.mesh.userData.hasGlobalMaterial) return
  const material = update.mesh.material as ShaderMaterial
  material.uniforms.lightMap.value = update.texture
  material.uniforms.lightMapIntensity.value = 1
}

const addAmbientOcclusion = (update: TextureUpdate) => {
  if (!update.mesh.userData.hasGlobalMaterial) return
  const material = update.mesh.material as ShaderMaterial
  material.uniforms.aoMap.value = update.texture
  material.uniforms.aoMapIntensity.value = 1
}

const addMatcap = (update: TextureUpdate, isGlass: boolean) => {
  if (!update.mesh.userData.hasGlobalMaterial) return
  const material = update.mesh.material as ShaderMaterial
  material.uniforms.matcap.value = update.texture
  material.uniforms.glassMatcap.value = isGlass
}

const addReflex = (update: TextureUpdate) => {
  if (!update.mesh.userData.hasGlobalMaterial) return
  const material = update.mesh.material as ShaderMaterial
  material.uniforms.glassReflex.value = update.texture
}

// linear so baked lighting reads as smooth gradients instead of texel
// stair-steps; AO is part of the same shading and shows the same steps.
const asBakedShading = <T extends Texture>(map: T) => {
  map.flipY = false
  map.generateMipmaps = false
  map.minFilter = LinearFilter
  map.magFilter = LinearFilter
  map.colorSpace = NoColorSpace
  map.needsUpdate = true
  return map
}

interface BakePreviews {
  lightmaps: Record<string, { width: number; height: number; rgbe: string }>
  ambientOcclusion: Record<string, string>
}

interface LoadedPreviews {
  lightmaps: Map<string, Texture>
  ambientOcclusion: Map<string, Texture>
}

// Inverse of `toRgbe` in scripts/3d-assets/build-previews.ts.
const decodeLightmapPreview = ({
  width,
  height,
  rgbe
}: BakePreviews["lightmaps"][string]) => {
  const bytes = Uint8Array.from(atob(rgbe), (char) => char.charCodeAt(0))
  const data = new Uint16Array(width * height * 4)
  const one = DataUtils.toHalfFloat(1)

  for (let i = 0; i < data.length; i += 4) {
    const exponent = bytes[i + 3]
    const scale = exponent === 0 ? 0 : 2 ** (exponent - 136)
    for (let channel = 0; channel < 3; channel++) {
      const mantissa = bytes[i + channel]
      data[i + channel] =
        mantissa === 0 ? 0 : DataUtils.toHalfFloat((mantissa + 0.5) * scale)
    }
    data[i + 3] = one
  }

  return asBakedShading(
    new DataTexture(data, width, height, RGBAFormat, HalfFloatType)
  )
}

const loadPreviews = async (url: string): Promise<LoadedPreviews> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Bake previews: HTTP ${response.status}`)
  const previews = (await response.json()) as BakePreviews

  const images = new TextureLoader()
  const ambientOcclusion = await Promise.all(
    Object.entries(previews.ambientOcclusion).map(
      async ([source, dataUrl]) =>
        [source, asBakedShading(await images.loadAsync(dataUrl))] as const
    )
  )

  return {
    lightmaps: new Map(
      Object.entries(previews.lightmaps).map(([source, preview]) => [
        source,
        decodeLightmapPreview(preview)
      ])
    ),
    ambientOcclusion: new Map(ambientOcclusion)
  }
}

interface PreviewsEntry {
  promise: Promise<void>
  result?: LoadedPreviews
  error?: unknown
}

const previewsCache = new Map<string, PreviewsEntry>()

const useBakePreviews = (url: string) => {
  let entry = previewsCache.get(url)
  if (!entry) {
    const created: PreviewsEntry = {
      promise: loadPreviews(url).then(
        (result) => {
          created.result = result
        },
        (error) => {
          created.error = error
        }
      )
    }
    previewsCache.set(url, created)
    entry = created
  }

  if (entry.error) throw entry.error
  if (!entry.result) throw entry.promise
  return entry.result
}

// The scene reveals on previews of the lightmaps and AO (one small request);
// `useBakeUpgrades` swaps in the full-resolution maps afterwards.
const useBakes = (): Record<string, Bake> => {
  const { bakes, matcaps, glassReflexes, previews } = useAssets()

  const matcapUrls = matcaps.map((matcap) => matcap.file)
  const reflexUrls = glassReflexes.map((reflex) => reflex.url)

  useLoader.preload(TextureLoader, matcapUrls)
  useLoader.preload(TextureLoader, reflexUrls)

  const bakePreviews = useBakePreviews(previews.bakes)
  const loadedMatcaps = useLoader(TextureLoader, matcapUrls)
  const loadedReflexes = useLoader(TextureLoader, reflexUrls)

  const meshMaps = useMemo(() => {
    const maps: Record<string, Bake> = {}

    for (const bake of bakes) {
      const lightmap = bakePreviews.lightmaps.get(bake.lightmap)
      const aomap = bakePreviews.ambientOcclusion.get(bake.ambientOcclusion)

      for (const meshName of bake.meshes) {
        if (!maps[meshName]) {
          maps[meshName] = {}
        }
        if (lightmap) maps[meshName].lightmap = lightmap
        if (aomap) maps[meshName].aomap = aomap
      }
    }

    loadedMatcaps.forEach((map, index) => {
      map.flipY = false
      map.generateMipmaps = false
      map.minFilter = NearestFilter
      map.magFilter = NearestFilter
      map.colorSpace = NoColorSpace
      if (!maps[matcaps[index].mesh]) {
        maps[matcaps[index].mesh] = {}
      }
      maps[matcaps[index].mesh].matcap = {
        texture: map,
        isGlass: matcaps[index].isGlass
      }
    })

    loadedReflexes.forEach((map, index) => {
      map.flipY = false
      map.colorSpace = NoColorSpace
      map.generateMipmaps = false
      map.minFilter = NearestFilter
      map.magFilter = NearestFilter

      const meshName = glassReflexes[index].mesh
      if (!maps[meshName]) {
        maps[meshName] = {}
      }
      maps[meshName].reflex = map
    })

    return maps
  }, [
    bakes,
    bakePreviews,
    matcaps,
    loadedMatcaps,
    loadedReflexes,
    glassReflexes
  ])

  return meshMaps
}

const forEachBakedMesh = (
  scene: Object3D,
  meshNames: string[],
  visit: (mesh: Mesh) => void
) => {
  for (const name of meshNames) {
    const meshOrGroup = scene.getObjectByName(name)
    if (meshOrGroup instanceof Mesh) {
      visit(meshOrGroup)
    } else if (meshOrGroup instanceof Group) {
      meshOrGroup.traverse((child) => {
        if (child instanceof Mesh) visit(child)
      })
    }
  }
}

const useBakeUpgrades = (ready: boolean) => {
  const { bakes, previews } = useAssets()
  const scene = useThree((state) => state.scene)
  const gl = useThree((state) => state.gl)
  const firstFrameReady = useAppLoadingStore((state) => state.firstFrameReady)

  useEffect(() => {
    if (!ready || !firstFrameReady) return

    const loaded = previewsCache.get(previews.bakes)?.result
    const ktx2 = getKTX2Loader(gl)
    const images = new TextureLoader()

    for (const bake of bakes) {
      if (bake.lightmap) {
        enqueueUpgrade(UPGRADE_PRIORITY.lighting, async () => {
          const texture = asBakedShading(await ktx2.loadAsync(bake.lightmap))
          forEachBakedMesh(scene, bake.meshes, (mesh) =>
            addLightmap({ mesh, texture })
          )
          // Recorded so a later re-apply can't put the preview back.
          const preview = loaded?.lightmaps.get(bake.lightmap)
          loaded?.lightmaps.set(bake.lightmap, texture)
          preview?.dispose()
        })
      }

      if (bake.ambientOcclusion) {
        enqueueUpgrade(UPGRADE_PRIORITY.lighting, async () => {
          const texture = asBakedShading(
            await images.loadAsync(bake.ambientOcclusion)
          )
          forEachBakedMesh(scene, bake.meshes, (mesh) =>
            addAmbientOcclusion({ mesh, texture })
          )
          const preview = loaded?.ambientOcclusion.get(bake.ambientOcclusion)
          loaded?.ambientOcclusion.set(bake.ambientOcclusion, texture)
          preview?.dispose()
        })
      }
    }
    // One-shot: `ready` and `firstFrameReady` only ever go false -> true.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, firstFrameReady])
}

/** Attach a material to this array and it will change its uOpacity onLoad */
export const revealOpacityMaterials = new Set<
  ShaderMaterial | RawShaderMaterial
>()

const Bakes = () => {
  const bakes = useBakes()

  const scene = useThree((state) => state.scene)

  useEffect(() => {
    markCanvasBootStage("bakes-resolved")
  }, [])

  const mapMaterialsReady = useMesh((state) => state.mapMaterialsReady)

  useBakeUpgrades(mapMaterialsReady)

  useEffect(() => {
    if (!mapMaterialsReady) return

    let skipped = 0

    const addMaps = ({ mesh, maps }: { mesh: Mesh; maps: Bake }) => {
      if (!mesh.userData.hasGlobalMaterial) {
        skipped++
        return
      }
      if (maps.lightmap) addLightmap({ mesh: mesh, texture: maps.lightmap })
      if (maps.aomap) addAmbientOcclusion({ mesh: mesh, texture: maps.aomap })
      if (maps.reflex) addReflex({ mesh: mesh, texture: maps.reflex })
      if (maps.matcap) {
        addMatcap(
          { mesh: mesh, texture: maps.matcap.texture },
          maps.matcap.isGlass
        )
      }
    }

    Object.entries(bakes).forEach(([mesh, maps]) => {
      const meshOrGroup = scene.getObjectByName(mesh)
      if (!meshOrGroup) return

      if (meshOrGroup instanceof Mesh) {
        addMaps({ mesh: meshOrGroup, maps })
      } else if (meshOrGroup instanceof Group) {
        meshOrGroup.traverse((child) => {
          if (child instanceof Mesh) addMaps({ mesh: child, maps })
        })
      }
    })

    if (skipped > 0) {
      console.warn(
        `[bakes] ${skipped} mesh(es) had no global shader material; their bakes were dropped.`
      )
    }

    // Not on mount: bakes can resolve before the models exist.
    useAppLoadingStore.setState({ canRunMainApp: true })
    const timeout = setTimeout(() => (cctvConfig.shouldBakeCCTV = true), 10)

    return () => {
      clearTimeout(timeout)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapMaterialsReady, bakes])

  return null
}

const BakesLoaderInner = () => (
  <Suspense>
    <Bakes />
  </Suspense>
)

export const BakesLoader = memo(BakesLoaderInner)
