import { createPortal, useThree } from "@react-three/fiber"
import { memo, useEffect, useMemo, useRef } from "react"
import {
  HalfFloatType,
  LinearSRGBColorSpace,
  NearestFilter,
  NoToneMapping,
  OrthographicCamera,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget
} from "three"

import { useAppLoadingStore } from "@/components/loading/app-loading-handler"
import { useNavigationStore } from "@/components/navigation-handler/navigation-store"
import { useFrameCallback } from "@/hooks/use-pausable-time"
import { createBloomMaterial } from "@/shaders/material-bloom"
import { createPostProcessingMaterial } from "@/shaders/material-postprocessing"
import { doubleFbo } from "@/utils/double-fbo"

import { BloomPass } from "./bloom-pass"
import { PostProcessing } from "./post-processing"

const bloomSize = (width: number, height: number) =>
  new Vector2(
    Math.max(1, Math.ceil(width / 2)),
    Math.max(1, Math.ceil(height / 2))
  )

interface RendererProps {
  sceneChildren: React.ReactNode
}

export const cctvConfig = {
  renderTarget: doubleFbo(1024, 1024, {
    type: HalfFloatType,
    format: RGBAFormat,
    colorSpace: LinearSRGBColorSpace,
    minFilter: NearestFilter,
    magFilter: NearestFilter
  }),
  frameCounter: 0,
  framesPerUpdate: 16,
  camera: new PerspectiveCamera(30, 1, 0.1, 1000),
  shouldBakeCCTV: false
}

cctvConfig.camera.position.set(8.4, 3.85, -6.4)
cctvConfig.camera.lookAt(new Vector3(6.8, 3.2, -8.51))
cctvConfig.camera.fov = 100
cctvConfig.camera.aspect = 16 / 9
cctvConfig.camera.updateProjectionMatrix()

export const Renderer = memo(RendererInner)

function waitForFirstFrame(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const gpu = "fenceSync" in gl ? gl : null
  const fence = gpu?.fenceSync(gpu.SYNC_GPU_COMMANDS_COMPLETE, 0)
  let frame: number

  const checkFrame = () => {
    if (gpu && fence) {
      const status = gpu.clientWaitSync(fence, 0, 0)
      if (status === gpu.TIMEOUT_EXPIRED) {
        frame = requestAnimationFrame(checkFrame)
        return
      }
      gpu.deleteSync(fence)
    }

    // Drawing the TV feed renders the entire office from a second angle.
    // Keep that pass out of the first frame, even on a slow GPU.
    cctvConfig.shouldBakeCCTV = true
    useAppLoadingStore.getState().reportFirstFrame()
  }

  frame = requestAnimationFrame(checkFrame)
  return () => {
    cancelAnimationFrame(frame)
    if (gpu && fence && gpu.isSync(fence)) gpu.deleteSync(fence)
  }
}

function RendererInner({ sceneChildren }: RendererProps) {
  const warmup = useRef<"cold" | "compiling" | "ready">("cold")
  const cancelFirstFrame = useRef<(() => void) | null>(null)

  const mainTarget = useMemo(() => {
    return new WebGLRenderTarget(window.innerWidth, window.innerHeight, {
      type: HalfFloatType,
      format: RGBAFormat,
      colorSpace: LinearSRGBColorSpace,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: true
    })
  }, [])

  const bloomTarget = useMemo(() => {
    const { x, y } = bloomSize(window.innerWidth, window.innerHeight)
    return new WebGLRenderTarget(x, y, {
      type: HalfFloatType,
      format: RGBAFormat,
      colorSpace: LinearSRGBColorSpace,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false
    })
  }, [])

  const canRunMainApp = useAppLoadingStore((state) => state.canRunMainApp)

  const mainScene = useMemo(() => new Scene(), [])
  const bloomScene = useMemo(() => new Scene(), [])
  const postProcessingScene = useMemo(() => new Scene(), [])
  const bloomCameraRef = useRef<OrthographicCamera>(null)
  const postProcessingCameraRef = useRef<OrthographicCamera>(null)
  const mainCamera = useNavigationStore((state) => state.mainCamera)

  const postProcessingMaterial = useMemo(
    () => createPostProcessingMaterial(),
    []
  )
  const bloomMaterial = useMemo(
    () => createBloomMaterial(postProcessingMaterial.uniforms),
    [postProcessingMaterial]
  )

  useEffect(
    () => () => {
      cancelFirstFrame.current?.()
      cancelFirstFrame.current = null
      mainTarget.dispose()
      bloomTarget.dispose()
      postProcessingMaterial.dispose()
      bloomMaterial.dispose()
    },
    [mainTarget, bloomTarget, postProcessingMaterial, bloomMaterial]
  )

  const screenWidth = useThree((state) => state.size.width)
  const screenHeight = useThree((state) => state.size.height)
  const dpr = useThree((state) => state.viewport.dpr)

  const bloomResolution = useMemo(
    () => bloomSize(screenWidth, screenHeight),
    [screenWidth, screenHeight]
  )

  // Match the canvas's drawing-buffer density (dpr is already capped by the
  // Canvas: 1 on mobile, ≤2 on desktop). Sizing the target in CSS pixels
  // rendered the whole scene at 1x on retina displays and nearest-upscaled
  // it. The `resolution` uniform stays CSS-sized on purpose — the composite
  // shader's pixelation/dither block sizes are part of the art direction.
  useEffect(() => {
    mainTarget.setSize(screenWidth * dpr, screenHeight * dpr)
  }, [mainTarget, screenWidth, screenHeight, dpr])

  useEffect(() => {
    bloomTarget.setSize(bloomResolution.x, bloomResolution.y)
  }, [bloomTarget, bloomResolution])

  useFrameCallback(({ gl, invalidate }) => {
    if (
      !mainCamera ||
      !postProcessingCameraRef.current ||
      !bloomCameraRef.current ||
      !canRunMainApp
    )
      return

    // Split shader setup from the first draw. On supporting phones Three.js
    // polls the driver instead of waiting for compilation inside the draw.
    if (warmup.current === "cold") {
      if (
        screenWidth < 1024 &&
        gl.extensions.has("KHR_parallel_shader_compile")
      ) {
        warmup.current = "compiling"
        // Match each pass's actual output. The final screen shader would
        // otherwise compile synchronously on the first frame.
        gl.outputColorSpace = SRGBColorSpace
        const screen = gl.compileAsync(
          postProcessingScene,
          postProcessingCameraRef.current
        )
        gl.outputColorSpace = LinearSRGBColorSpace
        const office = gl.compileAsync(mainScene, mainCamera)
        const resume = () => {
          warmup.current = "ready"
          invalidate()
        }
        // A failed warmup can still take the normal render path.
        Promise.all([screen, office]).then(resume, resume)
        return
      }
      warmup.current = "ready"
    }
    if (
      warmup.current === "compiling" &&
      !useAppLoadingStore.getState().canvasBootTimedOut
    )
      return

    // main render
    gl.outputColorSpace = LinearSRGBColorSpace
    gl.toneMapping = NoToneMapping
    gl.setRenderTarget(mainTarget)
    gl.render(mainScene, mainCamera)

    // 404 scene on tv
    if (cctvConfig.shouldBakeCCTV) {
      gl.setRenderTarget(cctvConfig.renderTarget.write)
      gl.render(mainScene, cctvConfig.camera)
      cctvConfig.renderTarget.swap()
      cctvConfig.shouldBakeCCTV = false
    }

    // bloom — skipped where the post shader won't read it (uActiveBloom is 0
    // on mobile), which drops one of the three per-frame passes
    const { uActiveBloom, uBloomStrength, uBloomTexture } =
      postProcessingMaterial.uniforms
    if (uActiveBloom.value > 0 && uBloomStrength.value > 0.001) {
      uBloomTexture.value = bloomTarget.texture
      gl.setRenderTarget(bloomTarget)
      gl.render(bloomScene, bloomCameraRef.current)
    } else {
      uBloomTexture.value = null
    }

    // post processing
    gl.outputColorSpace = SRGBColorSpace
    gl.toneMapping = NoToneMapping
    gl.setRenderTarget(null)
    gl.render(postProcessingScene, postProcessingCameraRef.current)

    if (!cancelFirstFrame.current) {
      cancelFirstFrame.current = waitForFirstFrame(gl.getContext())
    }
  }, 1)

  return (
    <>
      {createPortal(sceneChildren, mainScene)}
      {createPortal(
        <BloomPass material={bloomMaterial} cameraRef={bloomCameraRef} />,
        bloomScene
      )}
      {createPortal(
        <PostProcessing
          material={postProcessingMaterial}
          mainTexture={mainTarget.texture}
          bloomResolution={bloomResolution}
          cameraRef={postProcessingCameraRef}
        />,
        postProcessingScene
      )}
    </>
  )
}
