// Inlined instead of three's WebGL.isWebGL2Available() to keep the Addons barrel
// out of the bundle. The probe context is released — contexts are a limited
// per-page resource.
export const isWebGL2Available = () => {
  const browser = window as Window & { basementWebGL2Ready?: boolean }
  if (browser.basementWebGL2Ready) return true

  try {
    const gl = document.createElement("canvas").getContext("webgl2")
    if (!gl) return false

    gl.getExtension("WEBGL_lose_context")?.loseContext()
    browser.basementWebGL2Ready = true
    return true
  } catch {
    return false
  }
}
