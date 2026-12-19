"use client"

import { useThree } from "@react-three/fiber"
import { memo, Suspense, useEffect, useMemo, useRef } from "react"
import { Mesh, MeshStandardMaterial, Object3D } from "three"
import * as THREE from "three"

import { ArcadeBoard } from "@/components/arcade-board"
import { ArcadeScreen } from "@/components/arcade-screen"
import { useAssets } from "@/components/assets-provider"
import { LedLeaderboard } from "@/components/basketball/led-leaderboard"
import { LedScoreboard } from "@/components/basketball/led-scoreboard"
import { Net } from "@/components/basketball/net"
import { BlogDoor } from "@/components/blog-door"
import { ChristmasTree } from "@/components/christmas-tree"
import {
  CITY_POSITION,
  CITY_SCALE,
  CitySkyline
} from "@/components/city-skyline"
import { Clock } from "@/components/clock"
import { Godrays } from "@/components/godrays"
import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { LockedDoor } from "@/components/locked-door"
import { useNavigationStore } from "@/components/navigation-handler/navigation-store"
import { OutdoorCars } from "@/components/outdoor-cars"
import { cctvConfig } from "@/components/postprocessing/renderer"
import { RoutingElement } from "@/components/routing-element/routing-element"
import {
  createSceneVideoTexture,
  trackSceneVideo
} from "@/components/scene/scene-videos"
import { Sky } from "@/components/sky"
import { SpeakerHover } from "@/components/speaker-hover"
import { Weather } from "@/components/weather"
import { useMesh } from "@/hooks/use-mesh"
import { markCanvasBootStage } from "@/lib/canvas-boot"
import { createGlobalShaderMaterial } from "@/shaders/material-global-shader"
import { createNotFoundMaterial } from "@/shaders/material-not-found"

import { extractMeshes } from "./extract-meshes"
import { upgradePreviewTextures } from "./texture-upgrade"
import { useFrameLoop } from "./use-frame-loop"
import { useLoader } from "./use-loader"

export const Map = memo(() => {
  const { inspectables, videos, matcaps, glassMaterials, doubleSideElements } =
    useAssets()

  const {
    previewTextures,
    office,
    officeItems,
    outdoor,
    godrays,
    outdoorCars,
    basketballNet,
    routingElements
  } = useLoader()

  useFrameLoop()

  const scene = useThree((state) => state.scene)
  const gl = useThree((state) => state.gl)
  const defaultCamera = useThree((state) => state.camera)
  const firstFrameReady = useAppLoadingStore((state) => state.firstFrameReady)

  useEffect(() => {
    if (!firstFrameReady) return

    upgradePreviewTextures({
      previews: previewTextures,
      scene,
      camera: useNavigationStore.getState().mainCamera ?? defaultCamera,
      gl
    })
    // One-shot: `firstFrameReady` only ever goes false -> true.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstFrameReady])

  const isBasketball = useNavigationStore(
    (state) => state.currentScene?.name === "basketball"
  )
  const hoop = useMesh((state) => state.basketball.hoop)
  const tabs = useNavigationStore((state) => state.currentScene?.tabs)

  const routingMeshes = useMemo(() => {
    const meshes: Record<string, Mesh> = {}
    routingElements?.traverse((child) => {
      if (child instanceof Mesh) {
        meshes[child.name] = child
      }
    })
    return meshes
  }, [routingElements])

  const alreadyTraversed = useRef(false)

  useEffect(() => {
    if (alreadyTraversed.current) return

    if (
      office &&
      officeItems &&
      routingElements &&
      outdoor &&
      outdoorCars &&
      godrays &&
      basketballNet
    ) {
      const traverse = (
        child: Object3D,
        overrides?: { FOG?: boolean; GODRAY?: boolean; OUTDOOR?: boolean }
      ) => {
        if (child.name === "SM_TvScreen_4" && "isMesh" in child) {
          const meshChild = child as Mesh
          const texture = cctvConfig.renderTarget.read.texture

          const diffuseUniform = { value: texture }

          cctvConfig.renderTarget.onSwap(() => {
            diffuseUniform.value = cctvConfig.renderTarget.read.texture
          })

          meshChild.material = createNotFoundMaterial(diffuseUniform)

          return
        }

        if ("isMesh" in child) {
          const meshChild = child as Mesh

          if (meshChild.name !== "SM_ArcadeLab_Screen") {
            meshChild.raycast = () => null
          }

          const alreadyReplaced = meshChild.userData.hasGlobalMaterial
          if (alreadyReplaced) return

          const currentMaterial = meshChild.material as MeshStandardMaterial

          const withVideo = videos.find(
            (video) => video.mesh === meshChild.name
          )
          const withMatcap = matcaps?.find((m) => m.mesh === meshChild.name)
          const isGlass = glassMaterials.includes(currentMaterial.name)
          const isCity = meshChild.name === "TX_Building"
          const isDaylight = meshChild.name === "DL_ScreenB"

          currentMaterial.side = doubleSideElements.includes(meshChild.name)
            ? THREE.DoubleSide
            : THREE.FrontSide

          if (withVideo) {
            const videoTexture = createSceneVideoTexture(withVideo.url)

            currentMaterial.map = videoTexture
            currentMaterial.map.flipY = false
            currentMaterial.emissiveMap = videoTexture
            currentMaterial.emissiveIntensity = withVideo.intensity
          }

          if (currentMaterial.map) {
            currentMaterial.map.generateMipmaps = false
            currentMaterial.map.magFilter = THREE.NearestFilter
            currentMaterial.map.minFilter = THREE.NearestFilter
          }

          const CONFIG = {
            GLASS: isGlass,
            LIGHT: false,
            GODRAY: overrides?.GODRAY,
            FOG: overrides?.FOG,
            MATCAP: withMatcap !== undefined,
            VIDEO: withVideo !== undefined,
            OUTDOOR: overrides?.OUTDOOR,
            CITY: isCity,
            DAYLIGHT: isDaylight
          }

          const newMaterials = Array.isArray(currentMaterial)
            ? currentMaterial.map((material) =>
                createGlobalShaderMaterial(material, CONFIG)
              )
            : createGlobalShaderMaterial(currentMaterial, CONFIG)

          if (isGlass) {
            Array.isArray(newMaterials)
              ? newMaterials.forEach((material) => {
                  material.depthWrite = false
                })
              : (newMaterials.depthWrite = false)
          }

          meshChild.material = newMaterials

          if (
            !Array.isArray(newMaterials) &&
            currentMaterial.map instanceof THREE.VideoTexture
          ) {
            newMaterials.onBeforeRender = trackSceneVideo
          }

          if (
            meshChild.name === "SM_Glass_Dust" &&
            !Array.isArray(newMaterials)
          ) {
            newMaterials.uniforms.opacity.value =
              (newMaterials.uniforms.opacity.value as number) * 0.5
          }

          if (isCity && !Array.isArray(newMaterials)) {
            meshChild.position.set(...CITY_POSITION)
            meshChild.scale.setX(CITY_SCALE.x)
            meshChild.scale.setY(CITY_SCALE.y)
            useMesh.setState({
              city: { material: newMaterials, mesh: meshChild }
            })
          }

          meshChild.userData.hasGlobalMaterial = true
        }
      }

      alreadyTraversed.current = true

      // One material swap per mesh across seven scene graphs — run per-graph
      // with a yield in between so it lands as several short tasks instead of
      // one uninterruptible long task right after the GLTFs decode.
      const steps = [
        () => office.traverse((child) => traverse(child)),
        () => officeItems.traverse((child) => traverse(child)),
        () =>
          routingElements.traverse((child) => traverse(child, { FOG: false })),
        () =>
          outdoor.traverse((child) =>
            traverse(child, { FOG: false, OUTDOOR: true })
          ),
        () =>
          outdoorCars.traverse((child) =>
            traverse(child, { FOG: false, OUTDOOR: true })
          ),
        () => godrays.traverse((child) => traverse(child, { GODRAY: true })),
        () => {
          extractMeshes({
            office,
            officeItems,
            godrays,
            outdoorCars,
            basketballNet,
            inspectables
          })

          markCanvasBootStage("map-ready")
          useMesh.setState({ mapMaterialsReady: true })
        }
      ]

      const runSteps = async () => {
        for (const step of steps) {
          step()
          await new Promise((resolve) => setTimeout(resolve, 0))
        }
      }

      runSteps()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    office,
    officeItems,
    routingElements,
    outdoor,
    outdoorCars,
    godrays,
    basketballNet
  ])

  return (
    <group>
      <primitive object={office} />
      <primitive object={officeItems} />
      <primitive object={outdoor} />

      {/*Godrays */}
      <Godrays />

      {/*Homepage */}
      <SpeakerHover />

      {/*Arcade */}
      <Suspense fallback={null}>
        <ArcadeScreen />
      </Suspense>
      <Suspense fallback={null}>
        <ArcadeBoard />
      </Suspense>

      {/*Blog */}
      <BlogDoor />
      <LockedDoor />

      {/*Services */}
      <Sky />
      {/* A backdrop outside the windows must not hold the office back. */}
      <Suspense fallback={null}>
        <CitySkyline />
      </Suspense>
      <Weather />
      <OutdoorCars />
      <ChristmasTree />
      <Clock />

      {/* Basketball */}
      {hoop && <primitive object={hoop} />}
      <Net />
      {isBasketball && <LedScoreboard />}
      {isBasketball && <LedLeaderboard />}

      {/* Routing */}
      {tabs?.map((tab) => {
        const node = routingMeshes[tab.tabClickableName]
        if (!node) return null

        const isLabGroup =
          node.name === "LaboratoryHome_HoverA" ||
          node.name === "LaboratoryHome_HoverB"
        const groupName = isLabGroup ? "laboratory-home" : undefined

        return (
          <RoutingElement
            key={node.name}
            node={node}
            route={tab.tabRoute ?? ""}
            hoverName={tab.tabHoverName ?? node.name}
            groupName={groupName}
          />
        )
      })}
    </group>
  )
})

Map.displayName = "Map"
