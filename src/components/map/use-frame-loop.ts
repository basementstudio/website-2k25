import { useFadeAnimation } from "@/components/inspectables/use-fade-animation"
import { useFrameCallback } from "@/hooks/use-pausable-time"
import { inspectionUniforms } from "@/shaders/material-global-shader"
import { cctvTime } from "@/shaders/material-not-found"

export const useFrameLoop = () => {
  const { fadeFactor, inspectingEnabled } = useFadeAnimation()

  useFrameCallback((_, delta) => {
    inspectionUniforms.inspectingEnabled.value = inspectingEnabled.current
    inspectionUniforms.fadeFactor.value = fadeFactor.current.get()
    cctvTime.value += delta
  })
}
