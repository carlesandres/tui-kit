/**
 * Writes the type declaration files (.d.ts) that the package ships, into dist/types/, so that
 * projects type-check against them instead of tuibook's source under their own settings. `npm pack`
 * runs this through `prepack`, and dev/check-pack.ts runs it before packing.
 */
import { rmSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")

rmSync(join(root, "dist"), { recursive: true, force: true })
const tsc = Bun.spawnSync([process.execPath, "run", "tsc", "-p", "tsconfig.types.json"], {
	cwd: root,
	stdout: "inherit",
	stderr: "inherit",
})
if (tsc.exitCode !== 0) process.exit(tsc.exitCode)
console.log("Wrote the type files in dist/types/.")
