import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"

import {
  enqueueUpgrade,
  setUpgradesPaused,
  UPGRADE_PRIORITY
} from "./upgrade-queue"

test("hiding the scene suspends queued upgrades and preserves priority on return", async () => {
  const started: string[] = []
  const enqueue = (name: keyof typeof UPGRADE_PRIORITY) =>
    enqueueUpgrade(UPGRADE_PRIORITY[name], async () => {
      started.push(name)
    })

  const background = enqueue("offscreen")
  setUpgradesPaused(true)
  const lighting = enqueue("lighting")
  await delay(10)
  assert.deepEqual(started, [])

  setUpgradesPaused(false)
  await Promise.all([background, lighting])
  assert.deepEqual(started, ["lighting", "offscreen"])
})
