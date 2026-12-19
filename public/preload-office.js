;(() => {
  if (navigator.connection?.saveData || window.basementWebGL2Ready) return

  let urls
  try {
    urls = JSON.parse(document.currentScript.dataset.assets)

    const gl = document.createElement("canvas").getContext("webgl2")
    if (!gl) return
    gl.getExtension("WEBGL_lose_context")?.loseContext()
  } catch {
    return
  }

  window.basementWebGL2Ready = true

  for (const as of ["fetch", "image"]) {
    for (const href of urls[as]) {
      const link = document.createElement("link")
      link.rel = "preload"
      link.as = as
      link.crossOrigin = "anonymous"
      link.fetchPriority = "low"
      link.href = href
      document.head.append(link)
    }
  }
})()
