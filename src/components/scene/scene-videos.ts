import { type ShaderMaterial, VideoTexture } from "three"

export function createSceneVideoTexture(url: string) {
  const video = document.createElement("video")
  video.loop = true
  video.muted = true
  video.playsInline = true
  video.crossOrigin = "anonymous"
  video.src = url
  return new VideoTexture(video)
}

// The office shares one canvas across routes. Several meshes can use the
// same video, and the arcade can switch its map to a non-video texture.
const drawn = new Set<HTMLVideoElement>()
const playing = new Set<HTMLVideoElement>()

export function trackSceneVideo(this: ShaderMaterial) {
  const texture = this.uniforms.map.value
  if (texture?.isVideoTexture) drawn.add(texture.image)
}

export function syncSceneVideos(paused: boolean) {
  for (const video of playing) {
    if (paused || !drawn.has(video)) {
      video.pause()
      playing.delete(video)
    }
  }

  if (!paused) {
    for (const video of drawn) {
      if (playing.has(video)) continue
      playing.add(video)
      video.play().catch((error) => {
        // A camera move can pause the video before play() resolves.
        if (error.name !== "AbortError")
          console.warn("Video play failed:", error)
      })
    }
  }
  drawn.clear()
}
