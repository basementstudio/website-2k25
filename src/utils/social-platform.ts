// The CMS platform field still says "Twitter"; the site brands it 𝕏.
const X_GLYPH = "𝕏"

const isXPlatform = (platform: string) =>
  platform === X_GLYPH || /twitter|^x$/i.test(platform)

export const displayPlatform = (platform: string) =>
  isXPlatform(platform) ? X_GLYPH : platform

export const findXProfileUrl = (
  socialNetworks?: ReadonlyArray<{ platform: string; url: string }> | null
) => socialNetworks?.find((network) => isXPlatform(network.platform))?.url

// 𝕏 is U+1D54F, which screen readers skip — HTML callers hide the glyph and
// expose this instead.
export const platformAriaLabel = (platform: string) =>
  displayPlatform(platform) === X_GLYPH ? "X (Twitter)" : platform
