import assert from "node:assert/strict"
import { test } from "node:test"

import {
  AnimationClip,
  Bone,
  MeshBasicMaterial,
  NumberKeyframeTrack,
  Skeleton
} from "three"

import { InstancedBatchedSkinnedMesh } from "./instanced-skinned-mesh"

test("yielding between poses preserves animation samples and clip offsets", (t) => {
  const mesh = new InstancedBatchedSkinnedMesh({
    maxInstanceCount: 1,
    maxVertexCount: 3,
    maxIndexCount: 3,
    material: new MeshBasicMaterial()
  })
  const skeleton = new Skeleton([new Bone()])
  for (const speed of [1, 2]) {
    const track = new NumberKeyframeTrack(".position[x]", [0, 1], [0, speed])
    mesh.addAnimation(skeleton, new AnimationClip(String(speed), 1, [track]))
  }

  let time = 0
  t.mock.method(performance, "now", () => ++time)
  let yields = 0
  for (const _ of mesh.computeBoneTexture()) {
    assert.equal(mesh.boneTexture, null)
    yields++
  }

  assert.ok(yields > 1)
  const data = mesh.boneTexture!.image.data
  // At 25 fps the first frame of each clip samples 40 ms into the animation.
  for (const frame of [0, 6, 19, 23]) {
    for (const clip of [0, 1]) {
      const x = data[(clip * 25 + frame) * 16 + 12]
      assert.ok(Math.abs(x - ((frame + 1) * (clip + 1)) / 25) < 1e-6)
    }
  }
})
