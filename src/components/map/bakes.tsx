"use client"

import { useLoader, useThree } from "@react-three/fiber"
import { memo, Suspense, useEffect, useMemo } from "react"
import {
  Group,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoColorSpace,
  RawShaderMaterial,
  ShaderMaterial,
  Texture,
  TextureLoader
} from "three"

import { useAssets } from "@/components/assets-provider"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { cctvConfig } from "@/components/postprocessing/renderer"
import { useKTX2Textures } from "@/hooks/use-ktx2-loader"
import { useMesh } from "@/hooks/use-mesh"
import { markCanvasBootStage } from "@/lib/canvas-boot"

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

const useBakes = (): Record<string, Bake> => {
  const { bakes, matcaps, glassReflexes } = useAssets()

  const withLightmap = useMemo(
    () => bakes.filter((bake) => bake.lightmap),
    [bakes]
  )

  const withAmbientOcclusion = useMemo(
    () => bakes.filter((bake) => bake.ambientOcclusion),
    [bakes]
  )

  const occlusionUrls = withAmbientOcclusion.map(
    (bake) => bake.ambientOcclusion
  )
  const matcapUrls = matcaps.map((matcap) => matcap.file)
  const reflexUrls = glassReflexes.map((reflex) => reflex.url)

  useLoader.preload(TextureLoader, occlusionUrls)
  useLoader.preload(TextureLoader, matcapUrls)
  useLoader.preload(TextureLoader, reflexUrls)

  const loadedLightmaps = useKTX2Textures(
    withLightmap.map((bake) => bake.lightmap)
  )
  const loadedAmbientOcclusion = useLoader(TextureLoader, occlusionUrls)
  const loadedMatcaps = useLoader(TextureLoader, matcapUrls)
  const loadedReflexes = useLoader(TextureLoader, reflexUrls)

  const meshMaps = useMemo(() => {
    const maps: Record<string, Bake> = {}

    loadedLightmaps.forEach((map, index) => {
      const meshNames = withLightmap[index].meshes
      map.generateMipmaps = false
      // linear so baked lighting reads as smooth gradients instead of
      // texel stair-steps
      map.minFilter = LinearFilter
      map.magFilter = LinearFilter
      map.colorSpace = NoColorSpace
      map.needsUpdate = true

      for (const meshName of meshNames) {
        if (!maps[meshName]) {
          maps[meshName] = {}
        }
        maps[meshName].lightmap = map
      }
    })

    loadedAmbientOcclusion.forEach((map, index) => {
      const meshNames = withAmbientOcclusion[index].meshes
      map.flipY = false
      map.generateMipmaps = false
      // linear like the lightmaps — AO is part of the baked shading and
      // shows the same texel stair-steps at Nearest
      map.minFilter = LinearFilter
      map.magFilter = LinearFilter
      map.colorSpace = NoColorSpace
      map.needsUpdate = true

      for (const meshName of meshNames) {
        if (!maps[meshName]) {
          maps[meshName] = {}
        }
        maps[meshName].aomap = map
      }
    })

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
    loadedLightmaps,
    loadedAmbientOcclusion,
    withLightmap,
    withAmbientOcclusion,
    matcaps,
    loadedMatcaps,
    loadedReflexes,
    glassReflexes
  ])

  return meshMaps
}

/** Attach a material to this array and it will change its uOpacity onLoad */
export const revealOpacityMaterials = new Set<
  ShaderMaterial | RawShaderMaterial
>()

const Bakes = () => {
  const bakes = useBakes()

  const scene = useThree((state) => state.scene)

  const setCanRunMainApp = useAppLoadingStore((state) => state.setCanRunMainApp)

  useEffect(() => {
    markCanvasBootStage("bakes-resolved")
  }, [])

  const mapMaterialsReady = useMesh((state) => state.mapMaterialsReady)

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
    setCanRunMainApp(true)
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
