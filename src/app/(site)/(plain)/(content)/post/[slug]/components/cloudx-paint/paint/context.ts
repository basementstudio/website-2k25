const cpu =
  typeof navigator !== "undefined" && /firefox/i.test(navigator.userAgent)

export function context2d(
  element: HTMLCanvasElement,
  options: CanvasRenderingContext2DSettings = {}
) {
  return element.getContext(
    "2d",
    cpu ? { ...options, willReadFrequently: true } : options
  )
}
