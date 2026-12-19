/**
 * Keeps public/basis-transcoder/ and public/draco/ in lockstep with the
 * installed three version.
 *
 * KTX2Loader fetches the transcoder at runtime from a URL, so the copy we serve
 * is not resolved through node_modules and nothing links the two. A `three`
 * upgrade therefore leaves the served transcoder untouched, and a mismatch is
 * invisible on any machine whose GPU skips the transcoder entirely — Apple GPUs
 * support the ASTC HDR profile, so KTX2Loader decodes UASTC HDR lightmaps
 * directly and never loads this file. Windows has no ASTC, goes through the
 * transcoder, and is where a stale copy surfaces as
 * `THREE.KTX2Loader: .transcodeImage failed.`
 *
 * Runs on postinstall. `--check` verifies without writing (for CI).
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

const require = createRequire(import.meta.url)

// The Draco decoder rides along for the same reason, and so the models that
// gate the first frame don't wait on a connection to a third-party host.
const TARGETS = [
  {
    dest: "public/basis-transcoder",
    src: dirname(
      require.resolve("three/examples/jsm/libs/basis/basis_transcoder.js")
    ),
    files: ["basis_transcoder.js", "basis_transcoder.wasm"]
  },
  {
    dest: "public/draco",
    src: dirname(
      require.resolve("three/examples/jsm/libs/draco/gltf/draco_decoder.js")
    ),
    files: ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"]
  }
]

const check = process.argv.includes("--check")
const stale: string[] = []

for (const { dest: destDir, src: srcDir, files } of TARGETS) {
  if (!existsSync(srcDir)) {
    console.error(`three's decoder not found at ${srcDir}`)
    process.exit(1)
  }

  for (const file of files) {
    const src = join(srcDir, file)
    const dest = join(destDir, file)

    const same =
      existsSync(dest) && readFileSync(dest).equals(readFileSync(src))
    if (same) continue

    if (check) {
      stale.push(dest)
    } else {
      mkdirSync(destDir, { recursive: true })
      copyFileSync(src, dest)
      console.log(`  synced ${dest}`)
    }
  }
}

if (stale.length > 0) {
  console.error(
    `\n✗ Decoders are out of sync with the installed three:\n` +
      stale.map((f) => `  - ${f}`).join("\n") +
      `\nRun \`pnpm basis:sync\`.`
  )
  process.exit(1)
}
