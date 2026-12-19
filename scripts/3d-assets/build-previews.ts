/**
 * Builds the low-resolution "preview" tier the scene boots from.
 *
 * Usage:
 *   pnpm assets:previews
 *
 * The office reveals as soon as geometry and textures are on the GPU, so every
 * texture byte sits on the critical path. This script splits each texture into
 * a tiny stand-in that ships with the first frame and the original, which the
 * runtime streams in afterwards (src/components/map/texture-upgrade.ts):
 *
 * - `<model>-preview-<hash>.glb`: the source .glb with every embedded KTX2
 *   image swapped for a WebP of at most PREVIEW_SIZE px. The original KTX2
 *   payload is written, byte for byte, to /3d/textures/full/<model>/ and
 *   referenced from `images[i].extras.full`. Geometry is untouched.
 * - `bakes-preview-<hash>.json`: every lightmap as LIGHTMAP_SIZE px RGBE and
 *   every AO map as an AO_SIZE px JPEG, in a single request.
 *
 * Outputs are derived, committed, and tracked in
 * src/lib/3d-config/asset-previews.generated.json. Re-run after changing any
 * source model or bake; `pnpm assets:verify` fails if a preview is stale.
 */

import { createHash } from "node:crypto"
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { createRequire } from "node:module"
import { basename, dirname, join } from "node:path"

import sharp from "sharp"
import { DataUtils } from "three"

import type { AssetsBase } from "../../src/lib/3d-config/asset-manifest"

const PREVIEW_SIZE = 256
const LIGHTMAP_SIZE = 64
const AO_SIZE = 128

const MODELS = ["office", "officeItems", "outdoor", "outdoorCars"] as const

const MODELS_DIR = "public/3d/models"
const TEXTURES_DIR = "public/3d/textures"
const FULL_DIR = `${TEXTURES_DIR}/full`
const GENERATED = "src/lib/3d-config/asset-previews.generated.json"

const GLB_MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942
const pad4 = (n: number) => (n + 3) & ~3

// Basis transcoder_texture_format ids.
const RGBA32 = 13
const RGBA_HALF = 25

const sha8 = (data: Uint8Array) =>
  createHash("sha256").update(data).digest("hex").slice(0, 8)

const toPublicUrl = (path: string) => path.replace(/^public/, "")

interface BasisFile {
  isValid(): boolean
  getWidth(): number
  getHeight(): number
  getHasAlpha(): boolean
  startTranscoding(): boolean
  getImageTranscodedSizeInBytes(
    level: number,
    layer: number,
    face: number,
    format: number
  ): number
  transcodeImage(
    dst: Uint8Array,
    level: number,
    layer: number,
    face: number,
    format: number,
    flags: number,
    rowPitch: number,
    rows: number
  ): boolean
  close(): void
  delete(): void
}

interface BasisModule {
  initializeBasis(): void
  KTX2File: new (data: Uint8Array) => BasisFile
}

// three ships the transcoder as a classic script inside an ESM package, so it
// can be neither imported nor required. Evaluate it the way a browser would.
async function loadBasis(): Promise<BasisModule> {
  const require = createRequire(import.meta.url)
  const script = require.resolve(
    "three/examples/jsm/libs/basis/basis_transcoder.js"
  )
  const factory = new Function(
    "require",
    "__filename",
    "__dirname",
    `${readFileSync(script, "utf8")};return BASIS`
  )(require, script, dirname(script)) as (options: {
    wasmBinary: Uint8Array
  }) => Promise<BasisModule>

  const basis = await factory({
    wasmBinary: new Uint8Array(readFileSync(script.replace(/\.js$/, ".wasm")))
  })
  basis.initializeBasis()
  return basis
}

function transcode(basis: BasisModule, ktx2: Uint8Array, format: number) {
  const file = new basis.KTX2File(ktx2)
  try {
    if (!file.isValid()) throw new Error("not a valid KTX2 file")
    if (!file.startTranscoding()) throw new Error("startTranscoding failed")

    const width = file.getWidth()
    const height = file.getHeight()
    const data = new Uint8Array(
      file.getImageTranscodedSizeInBytes(0, 0, 0, format)
    )
    if (!file.transcodeImage(data, 0, 0, 0, format, 0, -1, -1)) {
      throw new Error("transcodeImage failed")
    }
    return { width, height, hasAlpha: file.getHasAlpha(), data }
  } finally {
    file.close()
    file.delete()
  }
}

/* -------------------------------- models -------------------------------- */

function readGlb(path: string) {
  const glb = readFileSync(path)
  if (glb.readUInt32LE(0) !== GLB_MAGIC) throw new Error(`${path}: not a .glb`)

  let offset = 12
  let json: any = null
  let bin: Buffer | null = null
  while (offset < glb.length) {
    const length = glb.readUInt32LE(offset)
    const type = glb.readUInt32LE(offset + 4)
    const body = glb.subarray(offset + 8, offset + 8 + length)
    if (type === CHUNK_JSON) json = JSON.parse(body.toString("utf8"))
    else if (type === CHUNK_BIN) bin = body
    offset += 8 + pad4(length)
  }
  if (!json || !bin) throw new Error(`${path}: missing JSON or BIN chunk`)
  return { json, bin }
}

function writeGlb(json: any, views: Uint8Array[]) {
  let binLength = 0
  json.bufferViews.forEach((view: any, index: number) => {
    view.byteOffset = binLength
    view.byteLength = views[index].length
    binLength = pad4(binLength + views[index].length)
  })
  json.buffers = [{ byteLength: binLength }]

  const jsonBytes = Buffer.from(JSON.stringify(json), "utf8")
  const jsonLength = pad4(jsonBytes.length)
  const out = Buffer.alloc(12 + 8 + jsonLength + 8 + binLength)

  out.writeUInt32LE(GLB_MAGIC, 0)
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(out.length, 8)

  out.writeUInt32LE(jsonLength, 12)
  out.writeUInt32LE(CHUNK_JSON, 16)
  out.fill(0x20, 20, 20 + jsonLength)
  jsonBytes.copy(out, 20)

  const binStart = 20 + jsonLength
  out.writeUInt32LE(binLength, binStart)
  out.writeUInt32LE(CHUNK_BIN, binStart + 4)
  json.bufferViews.forEach((view: any, index: number) => {
    out.set(views[index], binStart + 8 + view.byteOffset)
  })

  return out
}

async function buildModelPreview(
  basis: BasisModule,
  key: string,
  source: string
) {
  const { json, bin } = readGlb(`public${source}`)
  if (json.buffers.length !== 1) {
    throw new Error(`${source}: expected a single embedded buffer`)
  }

  const views: Uint8Array[] = json.bufferViews.map((view: any) =>
    bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)
  )

  const fullDir = join(FULL_DIR, key)
  mkdirSync(fullDir, { recursive: true })

  let fullBytes = 0
  let previewBytes = 0
  let count = 0

  for (const [index, image] of (json.images ?? []).entries()) {
    if (image.mimeType !== "image/ktx2" || image.bufferView === undefined) {
      continue
    }

    const original = views[image.bufferView]
    const { width, height, hasAlpha, data } = transcode(basis, original, RGBA32)

    let pipeline = sharp(data, { raw: { width, height, channels: 4 } })
    if (!hasAlpha) pipeline = pipeline.removeAlpha()
    const preview = await pipeline
      .resize(PREVIEW_SIZE, PREVIEW_SIZE, {
        fit: "inside",
        withoutEnlargement: true
      })
      .webp({ quality: 80, alphaQuality: 90, effort: 6 })
      .toBuffer()

    const stem = String(image.name ?? `image${index}`).replace(
      /[^A-Za-z0-9_]+/g,
      "_"
    )
    const fullPath = join(fullDir, `${stem}-${sha8(original)}.ktx2`)
    writeFileSync(fullPath, original)

    views[image.bufferView] = preview
    image.mimeType = "image/webp"
    image.extras = { ...image.extras, full: toPublicUrl(fullPath) }

    for (const texture of json.textures ?? []) {
      if (texture.extensions?.KHR_texture_basisu?.source !== index) continue
      delete texture.extensions.KHR_texture_basisu
      texture.extensions.EXT_texture_webp = { source: index }
      texture.source = index
    }

    fullBytes += original.length
    previewBytes += preview.length
    count++
  }

  const dropBasis = (list?: string[]) =>
    list?.filter((name) => name !== "KHR_texture_basisu")
  json.extensionsUsed = [
    ...new Set([...(dropBasis(json.extensionsUsed) ?? []), "EXT_texture_webp"])
  ]
  if (json.extensionsRequired) {
    json.extensionsRequired = dropBasis(json.extensionsRequired)
    if (json.extensionsRequired.length === 0) delete json.extensionsRequired
  }

  const glb = writeGlb(json, views)
  const stem = basename(source).replace(/-[a-f0-9]{8}\.glb$/, "")
  const outPath = join(MODELS_DIR, `${stem}-preview-${sha8(glb)}.glb`)
  writeFileSync(outPath, glb)

  const kb = (bytes: number) => `${Math.round(bytes / 1024)} kB`
  console.log(
    `  ${key}: ${count} textures, ${kb(fullBytes)} → ${kb(previewBytes)}; ` +
      `${kb(statSize(`public${source}`))} → ${kb(glb.length)} (${basename(outPath)})`
  )

  return { source, url: toPublicUrl(outPath) }
}

const statSize = (path: string) => readFileSync(path).length

/* --------------------------------- bakes -------------------------------- */

// Radiance RGBE: the lightmaps span ~0.01 to ~800, far outside 8 bits per
// channel, but a shared exponent keeps every texel within 1% in four bytes.
function toRgbe(r: number, g: number, b: number, out: Uint8Array, at: number) {
  const max = Math.max(r, g, b)
  if (max < 1e-32) {
    out[at] = out[at + 1] = out[at + 2] = out[at + 3] = 0
    return
  }
  const exponent = Math.ceil(Math.log2(max))
  const scale = 256 / 2 ** exponent
  out[at] = Math.min(255, Math.floor(r * scale))
  out[at + 1] = Math.min(255, Math.floor(g * scale))
  out[at + 2] = Math.min(255, Math.floor(b * scale))
  out[at + 3] = exponent + 128
}

function lightmapPreview(basis: BasisModule, path: string) {
  const { width, height, data } = transcode(
    basis,
    new Uint8Array(readFileSync(path)),
    RGBA_HALF
  )
  const texels = new Uint16Array(
    data.buffer,
    data.byteOffset,
    width * height * 4
  )

  const factor = Math.max(1, Math.round(width / LIGHTMAP_SIZE))
  const outWidth = width / factor
  const outHeight = height / factor
  if (!Number.isInteger(outWidth) || !Number.isInteger(outHeight)) {
    throw new Error(`${path}: ${width}x${height} is not divisible by ${factor}`)
  }

  const rgbe = new Uint8Array(outWidth * outHeight * 4)
  const area = factor * factor

  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const at = ((y * factor + dy) * width + x * factor + dx) * 4
          r += DataUtils.fromHalfFloat(texels[at])
          g += DataUtils.fromHalfFloat(texels[at + 1])
          b += DataUtils.fromHalfFloat(texels[at + 2])
        }
      }
      toRgbe(r / area, g / area, b / area, rgbe, (y * outWidth + x) * 4)
    }
  }

  return {
    width: outWidth,
    height: outHeight,
    rgbe: Buffer.from(rgbe).toString("base64")
  }
}

async function aoPreview(path: string) {
  const jpeg = await sharp(path)
    .resize(AO_SIZE, AO_SIZE, { fit: "inside", withoutEnlargement: true })
    .grayscale()
    .jpeg({ quality: 70, mozjpeg: true })
    .toBuffer()
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`
}

type Bakes = AssetsBase["bakes"]

export const bakesSourceKey = (bakes: Bakes) =>
  sha8(
    new TextEncoder().encode(
      bakes
        .flatMap((bake) => [bake.lightmap, bake.ambientOcclusion])
        .filter(Boolean)
        .join("\n")
    )
  )

async function buildBakesPreview(basis: BasisModule, bakes: Bakes) {
  const lightmaps: Record<string, unknown> = {}
  const ambientOcclusion: Record<string, string> = {}

  for (const bake of bakes) {
    if (bake.lightmap) {
      lightmaps[bake.lightmap] = lightmapPreview(
        basis,
        `public${bake.lightmap}`
      )
    }
    if (bake.ambientOcclusion) {
      ambientOcclusion[bake.ambientOcclusion] = await aoPreview(
        `public${bake.ambientOcclusion}`
      )
    }
  }

  const body = Buffer.from(JSON.stringify({ lightmaps, ambientOcclusion }))
  const outPath = join(TEXTURES_DIR, `bakes-preview-${sha8(body)}.json`)
  writeFileSync(outPath, body)

  console.log(
    `  bakes: ${Object.keys(lightmaps).length} lightmaps, ` +
      `${Object.keys(ambientOcclusion).length} AO maps → ` +
      `${Math.round(body.length / 1024)} kB (${basename(outPath)})`
  )

  return { source: bakesSourceKey(bakes), url: toPublicUrl(outPath) }
}

/* --------------------------------- main --------------------------------- */

function clean() {
  rmSync(FULL_DIR, { recursive: true, force: true })
  for (const file of readdirSync(MODELS_DIR)) {
    if (/-preview-[a-f0-9]{8}\.glb$/.test(file)) rmSync(join(MODELS_DIR, file))
  }
  for (const file of readdirSync(TEXTURES_DIR)) {
    if (/^bakes-preview-[a-f0-9]{8}\.json$/.test(file)) {
      rmSync(join(TEXTURES_DIR, file))
    }
  }
}

// The manifest reads this script's output, so adding a model to MODELS would
// otherwise fail on the manifest import before the preview could be built.
function ensureGeneratedEntries() {
  const generated = existsSync(GENERATED)
    ? JSON.parse(readFileSync(GENERATED, "utf8"))
    : {}
  generated.models ??= {}
  generated.bakes ??= { source: "", url: "" }
  for (const key of MODELS) generated.models[key] ??= { source: "", url: "" }
  writeFileSync(GENERATED, `${JSON.stringify(generated, null, 2)}\n`)
}

async function main() {
  ensureGeneratedEntries()
  const { ASSETS_BASE } = await import("../../src/lib/3d-config/asset-manifest")

  const basis = await loadBasis()
  clean()

  console.log("Building previews:")
  const models: Record<string, { source: string; url: string }> = {}
  for (const key of MODELS) {
    models[key] = await buildModelPreview(basis, key, ASSETS_BASE[key])
  }
  const bakes = await buildBakesPreview(basis, ASSETS_BASE.bakes)

  writeFileSync(GENERATED, `${JSON.stringify({ models, bakes }, null, 2)}\n`)
  console.log(`\n✓ Wrote ${GENERATED}`)
}

// Imported by verify.ts for `bakesSourceKey`; only build when run directly.
if (process.argv[1]?.endsWith("build-previews.ts")) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
