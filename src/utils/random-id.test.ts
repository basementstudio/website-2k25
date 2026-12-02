import assert from "node:assert/strict"
import { test } from "node:test"

import { randomId } from "./random-id"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const withCrypto = (value: unknown, fn: () => void) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto")
  Object.defineProperty(globalThis, "crypto", {
    value,
    configurable: true,
    writable: true
  })
  try {
    fn()
  } finally {
    if (original) Object.defineProperty(globalThis, "crypto", original)
  }
}

test("uses crypto.randomUUID when available", () => {
  const id = randomId()
  assert.match(id, UUID_RE)
  assert.notEqual(id, randomId())
})

test("falls back to getRandomValues when randomUUID is missing", () => {
  const real = globalThis.crypto
  withCrypto({ getRandomValues: real.getRandomValues.bind(real) }, () => {
    const id = randomId()
    assert.match(id, UUID_RE)
    assert.notEqual(id, randomId())
  })
})

test("falls back to Math.random when crypto is unavailable", () => {
  withCrypto(undefined, () => {
    const id = randomId()
    assert.ok(id.length > 0)
    assert.notEqual(id, randomId())
  })
})
