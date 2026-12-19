import assert from "node:assert/strict"
import { afterEach, test } from "node:test"

import { ShaderMaterial } from "three"

import { syncSceneVideos, trackSceneVideo } from "./scene-videos"

afterEach(() => syncSceneVideos(true))

function screen() {
  const calls: string[] = []
  const image = {
    async play() {
      calls.push("play")
    },
    pause() {
      calls.push("pause")
    }
  }
  const map = { value: { isVideoTexture: true, image } }
  const material = new ShaderMaterial({ uniforms: { map } })
  return { calls, material, draw: () => trackSceneVideo.call(material) }
}

test("a video drawn multiple times plays once and pauses when culled", () => {
  const a = screen()
  const b = screen()
  a.draw()
  a.draw()
  b.draw()
  syncSceneVideos(false)
  b.draw()
  syncSceneVideos(false)
  assert.deepEqual(a.calls, ["play", "pause"])
  assert.deepEqual(b.calls, ["play"])
})

test("pausing clears pending draws and resuming waits for a new draw", () => {
  const video = screen()
  video.draw()
  syncSceneVideos(false)
  video.draw()
  syncSceneVideos(true)
  syncSceneVideos(false)
  assert.deepEqual(video.calls, ["play", "pause"])
  video.draw()
  syncSceneVideos(false)
  assert.deepEqual(video.calls, ["play", "pause", "play"])
})

test("switching the arcade to a render target stops the idle video", () => {
  const arcade = screen()
  arcade.draw()
  syncSceneVideos(false)
  arcade.material.uniforms.map.value = { isRenderTargetTexture: true }
  arcade.draw()
  syncSceneVideos(false)
  assert.deepEqual(arcade.calls, ["play", "pause"])
})
