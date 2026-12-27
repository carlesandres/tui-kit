/** Throwaway projects for tests that run the tuibook command, and the config they share. */
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll } from "bun:test"

const packageRoot = join(import.meta.dir, "..")
const cli = join(packageRoot, "src/cli.ts")
const react = join(packageRoot, "src/react.tsx")

const projects: string[] = []
afterAll(() => {
	for (const project of projects) rmSync(project, { recursive: true, force: true })
})

/**
 * A throwaway project outside the repo with these files, which import tuibook from its source and
 * OpenTUI and React from tuibook's own node_modules. `TUIBOOK` in a file becomes tuibook/react.
 */
export const project = (files: Record<string, string>): string => {
	const root = mkdtempSync(join(tmpdir(), "tuibook-capture-"))
	projects.push(root)
	symlinkSync(join(packageRoot, "node_modules"), join(root, "node_modules"))
	for (const [file, text] of Object.entries(files)) {
		mkdirSync(dirname(join(root, file)), { recursive: true })
		writeFileSync(join(root, file), text.replaceAll("TUIBOOK", react))
	}
	return root
}

/** Runs the tuibook command in `cwd`, with `env` added to this process's environment. */
export const runWith = (env: Record<string, string>, cwd: string, ...args: string[]) => {
	const result = Bun.spawnSync([process.execPath, cli, ...args], {
		cwd,
		stdout: "pipe",
		stderr: "pipe",
		env: { ...process.env, ...env },
	})
	return { code: result.exitCode, out: result.stdout.toString(), err: result.stderr.toString() }
}

export const run = (cwd: string, ...args: string[]) => runWith({}, cwd, ...args)

export const read = (root: string, file: string) => readFileSync(join(root, file), "utf8")
export const list = (folder: string) => readdirSync(folder).sort()

export const config = `
import { defineConfig } from "TUIBOOK"
export let theme = "unset"
export default defineConfig({
	stories: "src/**/*.stories.tsx",
	themes: ["dark", "light"],
	size: { width: 30, height: 3 },
	setup: (context) => { theme = context.theme ?? "none" },
})
`
