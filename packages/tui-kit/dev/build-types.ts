/**
 * Writes the type declaration files (.d.ts) that the package ships, into dist/types/, so that apps
 * type-check against them instead of the kit's source under their own settings. tsc writes them for
 * the TypeScript files; the JavaScript files have hand-written ones beside them in src/, which are
 * copied. `npm pack` runs this through `prepack`, and dev/check-pack.ts runs it before packing.
 */
import { cpSync, rmSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const out = join(root, "dist/types")

rmSync(join(root, "dist"), { recursive: true, force: true })
const tsc = Bun.spawnSync([process.execPath, "run", "tsc", "-p", "tsconfig.types.json"], {
	cwd: root,
	stdout: "inherit",
	stderr: "inherit",
})
if (tsc.exitCode !== 0) process.exit(tsc.exitCode)
for (const file of new Bun.Glob("**/*.d.ts").scanSync(join(root, "src")))
	cpSync(join(root, "src", file), join(out, file))
console.log("Wrote the type files in dist/types/.")
