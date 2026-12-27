/**
 * Packs tuibook as npm would publish it and checks the tarball from outside the repo, as a project
 * sees it: the files it holds and its dependencies, then a throwaway project that installs it,
 * loads `tuibook/react` and `tuibook/testing` with Bun, type-checks them against the type files
 * under stricter settings than tuibook's, fails to import plain `tuibook`, and runs the installed
 * `tuibook` command on a story, as a user would.
 *
 *   bun run pack:check                      # pack, check it all, then delete the tarball
 *   bun run pack:check --out <dir>          # pack into <dir> and check its files only
 *   bun run pack:check --tarball <file>     # check a packed tarball: its files, then the project
 *
 * The options are the same as packages/tui-kit/dev/check-pack.ts, so a release can pack, record
 * the tarball's hash, and only then let the throwaway project install packages that no lockfile
 * pins. It packs with `--ignore-scripts`, as a release publishes, so it writes the type files first.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, resolve } from "node:path"
import { parseArgs } from "node:util"
import book from "../package.json" with { type: "json" }
import workspace from "../../../package.json" with { type: "json" }

const root = resolve(import.meta.dir, "..")
const { values } = parseArgs({ options: { out: { type: "string" }, tarball: { type: "string" } } })

const fail = (message: string): never => {
	console.error(`pack:check: ${message}`)
	process.exit(1)
}

const run = (
	command: string[],
	cwd: string,
	env: Record<string, string | undefined> = process.env,
): string => {
	const start = () => {
		try {
			return Bun.spawnSync(command, { cwd, env, stderr: "pipe", stdout: "pipe" })
		} catch (error) {
			return fail(`\`${command.join(" ")}\` didn't start in ${cwd}: ${String(error)}`)
		}
	}
	const result = start()
	const output = `${result.stdout.toString()}${result.stderr.toString()}`
	if (result.exitCode !== 0) fail(`\`${command.join(" ")}\` failed in ${cwd}:\n${output}`)
	return output
}

const pack = (out: string): string => {
	run([process.execPath, "run", "types"], root)
	mkdirSync(out, { recursive: true })
	const packed = JSON.parse(
		run(["npm", "pack", "--ignore-scripts", "--json", "--pack-destination", out], root),
	) as { filename: string }[]
	return join(out, packed[0]!.filename)
}

const out = values.out ? resolve(values.out) : mkdtempSync(join(tmpdir(), "tuibook-pack-"))
const tarball = values.tarball ? resolve(values.tarball) : pack(out)

// The tarball's files: src, the type files, README and licence, and nothing else.
const files = run(["tar", "-tzf", tarball], root)
	.split("\n")
	.filter((line) => line.startsWith("package/") && !line.endsWith("/"))
	.map((line) => line.slice("package/".length))
	.sort()
const scan = (folder: string) => [...new Bun.Glob(`${folder}/**/*`).scanSync({ cwd: root })]
const expected = [...scan("src"), ...scan("dist/types"), "LICENSE", "README.md", "package.json"]
const missing = expected.filter((file) => !files.includes(file))
const extra = files.filter((file) => !expected.includes(file))
if (missing.length > 0 || extra.length > 0)
	fail(`the tarball's files are wrong. Missing: ${missing.join(", ")}. Extra: ${extra.join(", ")}`)
for (const file of ["dist/types/react.d.ts", "dist/types/testing.d.ts"])
	if (!files.includes(file)) fail(`the tarball has no ${file}`)

// Only peer dependencies: OpenTUI, its React renderer and React, which the project chooses.
const manifest = JSON.parse(run(["tar", "-xOzf", tarball, "package/package.json"], root)) as {
	dependencies?: unknown
	peerDependencies?: Record<string, string>
}
if (manifest.dependencies !== undefined) fail("the package has regular dependencies")
const peers = Object.keys(manifest.peerDependencies ?? {}).sort()
if (peers.join() !== "@opentui/core,@opentui/react,react")
	fail(`the package's peer dependencies are ${peers.join(", ")}`)
console.log(`${tarball}: ${files.length} files, as expected, and peer dependencies only.`)
if (values.out) process.exit(0)

// A throwaway project outside the repo, with the peer dependencies at the versions tuibook tests.
const app = mkdtempSync(join(tmpdir(), "tuibook-app-"))
const {
	"@opentui/core": opentui,
	"@opentui/react": opentuiReact,
	react,
	"@types/react": reactTypes,
} = book.devDependencies
const write = (file: string, text: string) => writeFileSync(join(app, file), `${text.trim()}\n`)
write(
	"package.json",
	JSON.stringify({
		name: "tuibook-pack-check",
		private: true,
		type: "module",
		dependencies: {
			tuibook: `file:${tarball}`,
			"@opentui/core": opentui,
			"@opentui/react": opentuiReact,
			react,
		},
		devDependencies: {
			"@types/bun": workspace.devDependencies["@types/bun"],
			"@types/react": reactTypes,
			typescript: workspace.devDependencies.typescript,
		},
	}),
)
write("bunfig.toml", "[install]\nexact = true\nminimumReleaseAge = 604800")
// Stricter than tuibook's tsconfig.base.json, and without allowImportingTsExtensions.
const compilerOptions = {
	target: "ES2022",
	module: "NodeNext",
	moduleResolution: "NodeNext",
	lib: ["ES2022"],
	jsx: "react-jsx",
	jsxImportSource: "@opentui/react",
	types: ["bun"],
	strict: true,
	exactOptionalPropertyTypes: true,
	noUncheckedIndexedAccess: true,
	noUnusedLocals: true,
	noUnusedParameters: true,
	noImplicitOverride: true,
	noImplicitReturns: true,
	noPropertyAccessFromIndexSignature: true,
	noFallthroughCasesInSwitch: true,
	verbatimModuleSyntax: true,
	isolatedModules: true,
	skipLibCheck: true,
	noEmit: true,
}
write("tsconfig.json", JSON.stringify({ compilerOptions, include: ["app.ts"] }))
write("tsconfig.plain.json", JSON.stringify({ compilerOptions, include: ["plain.ts"] }))
write(
	"app.ts",
	`
import * as story from "tuibook/react"
import * as testing from "tuibook/testing"

console.log(JSON.stringify({ react: typeof story, testing: typeof testing }))
`,
)
write("plain.ts", `import * as book from "tuibook"\n\nconsole.log(book)`)
run([process.execPath, "install", "--ignore-scripts"], app)
const installed = (pattern: string) => [...new Bun.Glob(pattern).scanSync({ cwd: app })]
const opentuis = installed("**/node_modules/@opentui/core/package.json")
if (opentuis.length !== 1)
	fail(`the project installed ${opentuis.length} copies of OpenTUI: ${opentuis}`)
const unwanted = [
	...installed("**/node_modules/@carlesandres/*/package.json"),
	...installed("**/node_modules/@opencode/*/package.json"),
]
if (unwanted.length > 0) fail(`installing tuibook also installed ${unwanted.join(", ")}`)

// Both imports load with Bun, and plain `tuibook` doesn't.
const result = JSON.parse(run([process.execPath, "app.ts"], app)) as Record<string, unknown>
if (result["react"] !== "object" || result["testing"] !== "object")
	fail(`the imports gave ${JSON.stringify(result)}`)
const plain = Bun.spawnSync([process.execPath, "plain.ts"], { cwd: app, stderr: "pipe" })
if (plain.exitCode === 0 || !plain.stderr.toString().includes("Cannot find package 'tuibook'"))
	fail(`Bun did not refuse plain tuibook:\n${plain.stderr.toString()}`)
console.log("Bun loaded tuibook/react and tuibook/testing, and refused plain tuibook.")

// Both type-check, and tuibook's types come from its .d.ts files, never from its source.
const tsc = join(app, "node_modules/.bin/tsc")
const bookFiles = run([tsc, "-p", ".", "--listFiles"], app)
	.split("\n")
	.filter((file) => file.includes("node_modules/tuibook/"))
const fromSource = bookFiles.filter((file) => !file.includes("/dist/types/"))
if (fromSource.length > 0) fail(`tsc read tuibook's source: ${fromSource.join(", ")}`)
for (const file of ["react.d.ts", "testing.d.ts"])
	if (!bookFiles.some((read) => read.endsWith(`/dist/types/${file}`)))
		fail(`tsc did not read dist/types/${file}`)
const libErrors = Bun.spawnSync([tsc, "-p", ".", "--skipLibCheck", "false"], { cwd: app })
	.stdout.toString()
	.split("\n")
	.filter((line) => line.startsWith("node_modules/tuibook/"))
if (libErrors.length > 0) fail(`tuibook's type files have errors:\n${libErrors.join("\n")}`)
const plainTypes = Bun.spawnSync([tsc, "-p", "tsconfig.plain.json"], { cwd: app })
if (!plainTypes.stdout.toString().includes("error TS2307: Cannot find module 'tuibook'"))
	fail(`tsc did not refuse plain tuibook:\n${plainTypes.stdout.toString()}`)
console.log(
	`tsc passed, reading tuibook's types only from ${bookFiles.length} files in dist/types/, and refused plain tuibook.`,
)

// The installed command, run through its link in node_modules/.bin, saves a story and then checks it.
write(
	"stories.config.tsx",
	`import { defineConfig } from "tuibook/react"\n\nexport default defineConfig({ stories: "*.stories.tsx" })`,
)
write(
	"hello.stories.tsx",
	`
/** @jsxImportSource @opentui/react */
import config from "./stories.config.tsx"

export const Plain = config.meta({ render: () => <text>Hello</text> }).story()
`,
)
const bin = join(app, "node_modules/.bin/tuibook")
if (!existsSync(bin)) fail("installing tuibook gave no tuibook command")
// The Bun running this goes first on PATH, for the command's `#!/usr/bin/env bun` line.
const command = (...args: string[]) =>
	run([bin, ...args], app, {
		...process.env,
		PATH: `${dirname(process.execPath)}${delimiter}${process.env["PATH"] ?? ""}`,
	})
if (!command("capture").includes("Saved 1 story and 1 docs page in docs/stories."))
	fail("tuibook capture didn't save the story and its docs page")
if (!readFileSync(join(app, "docs/stories/hello--plain.txt"), "utf8").startsWith("Hello"))
	fail("the story's text copy doesn't show its text")
command("capture", "--check")
console.log("The installed tuibook command saved a story and its docs page, and --check passed.")

rmSync(app, { recursive: true, force: true })
if (!values.tarball) rmSync(out, { recursive: true, force: true })
