/**
 * Generates a unique id. Prefers `crypto.randomUUID`, but falls back when it is
 * unavailable (non-secure contexts, extensions/privacy tools overriding
 * `crypto`, embedded browsers) so callers never throw.
 * Not intended for security-sensitive use.
 */
export const randomId = (): string => {
  const c: Crypto | undefined =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined

  if (c && typeof c.randomUUID === "function") {
    return c.randomUUID()
  }

  if (c && typeof c.getRandomValues === "function") {
    const bytes = c.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
      .slice(6, 8)
      .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`
  }

  return `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2)}-${Math.random().toString(36).slice(2)}`
}
