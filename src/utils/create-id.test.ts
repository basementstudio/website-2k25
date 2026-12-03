import assert from "node:assert/strict"
import { test } from "node:test"

import { createId } from "./create-id"

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

test("returns a UUID v4 when crypto.randomUUID is available", () => {
  assert.match(createId(), UUID_V4)
})

test("falls back when crypto.randomUUID is missing (insecure context)", () => {
  const original = globalThis.crypto.randomUUID
  Object.defineProperty(globalThis.crypto, "randomUUID", {
    value: undefined,
    configurable: true,
    writable: true
  })
  try {
    const ids = new Set(Array.from({ length: 1000 }, () => createId()))
    assert.equal(ids.size, 1000)
    for (const id of ids) assert.match(id, UUID_V4)
  } finally {
    Object.defineProperty(globalThis.crypto, "randomUUID", {
      value: original,
      configurable: true,
      writable: true
    })
  }
})
