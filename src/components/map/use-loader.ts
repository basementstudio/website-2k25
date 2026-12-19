import { useMemo } from "react"
import { Mesh } from "three"
import { GLTF } from "three/examples/jsm/Addons.js"

import { useAssets } from "@/components/assets-provider"
import { useKTX2GLTF } from "@/hooks/use-ktx2-gltf"

import { collectPreviewTextures } from "./texture-upgrade"

type GLTFResult = GLTF & {
  nodes: { [key: string]: Mesh }
}

export const useLoader = () => {
  const {
    previews: {
      officeItems: officeItemsUrl,
      office: officeUrl,
      outdoor: outdoorUrl,
      outdoorCars: outdoorCarsUrl
    },
    godrays: godraysUrl,
    basketballNet: basketballNetUrl,
    routingElements: routingElementsUrl
  } = useAssets()

  const [
    office,
    officeItems,
    outdoor,
    godrays,
    outdoorCars,
    basketballNet,
    routingElements
  ] = useKTX2GLTF<GLTFResult>([
    officeUrl,
    officeItemsUrl,
    outdoorUrl,
    godraysUrl,
    outdoorCarsUrl,
    basketballNetUrl,
    routingElementsUrl
  ])

  const previewTextures = useMemo(
    () => collectPreviewTextures([office, officeItems, outdoor, outdoorCars]),
    [office, officeItems, outdoor, outdoorCars]
  )

  return {
    previewTextures,
    office: office.scene,
    officeItems: officeItems.scene,
    outdoor: outdoor.scene,
    godrays: godrays.scene,
    outdoorCars: outdoorCars.scene,
    basketballNet: basketballNet.scene,
    routingElements: routingElements.scene
  }
}
