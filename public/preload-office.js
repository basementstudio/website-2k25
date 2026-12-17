;(() => {
  if (navigator.connection?.saveData || window.basementWebGL2Ready) return

  const { office, items } = document.currentScript.dataset
  if (!office || !items) return

  try {
    const gl = document.createElement("canvas").getContext("webgl2")
    if (!gl) return
    gl.getExtension("WEBGL_lose_context")?.loseContext()
  } catch {
    return
  }

  window.basementWebGL2Ready = true

  for (const href of [office, items]) {
    const link = document.createElement("link")
    link.rel = "preload"
    link.as = "fetch"
    link.crossOrigin = "anonymous"
    link.fetchPriority = "low"
    link.href = href
    document.head.append(link)
  }
})()
