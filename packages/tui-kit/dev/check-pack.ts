/**
 * Packs the kit as npm would publish it and checks the tarball from outside the repo, as an app sees
 * it: the files it holds, then a throwaway app that installs it, runs it with Bun, draws the dialog
 * and closes it with Esc, type-checks against its type files under stricter settings than the
 * kit's, and loads the lint rule.
 *
 *   bun run pack:check                      # pack, check it all, then delete the tarball
 *   bun run pack:check --out <dir>          # pack into <dir> and check its files only
 *   bun run pack:check --tarball <file>     # check a packed tarball: its files, then the app
 *
 * The release packs with `--out`, records the tarball's hash, and only then checks it with
 * `--tarball`: the throwaway app installs packages that no lockfile pins, and their code must not
 * be able to change the tarball unnoticed. It packs with `--ignore-scripts`, as the release
 * publishes, so it writes the type files first.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"
import kit from "../package.json" with { type: "json" }
import workspace from "../../../package.json" with { type: "json" }

const root = resolve(import.meta.dir, "..")
const { values } = parseArgs({ options: { out: { type: "string" }, tarball: { type: "string" } } })

const fail = (message: string): never => {
	console.error(`pack:check: ${message}`)
	process.exit(1)
}

const run = (command: string[], cwd: string): string => {
	const result = Bun.spawnSync(command, { cwd, stderr: "pipe", stdout: "pipe" })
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

const out = values.out ? resolve(values.out) : mkdtempSync(join(tmpdir(), "tui-kit-pack-"))
const tarball = values.tarball ? resolve(values.tarball) : pack(out)

// The tarball's files: src, the type files, README and licences, and nothing else.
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
for (const file of [
	"dist/types/index.d.ts",
	"dist/types/dialog/Dialog.d.ts",
	"dist/types/text/truncate-text.d.ts",
	"src/theme/LICENSE-OPENCODE",
])
	if (!files.includes(file)) fail(`the tarball has no ${file}`)
console.log(`${tarball}: ${files.length} files, as expected.`)
if (values.out) process.exit(0)

// A throwaway app outside the repo, set up as the kit's README tells apps to.
const app = mkdtempSync(join(tmpdir(), "tui-kit-app-"))
const opentui = kit.devDependencies["@opentui/core"]
const { react, "@opentui/react": opentuiReact, "@types/react": reactTypes } = kit.devDependencies
const write = (file: string, text: string) => writeFileSync(join(app, file), `${text.trim()}\n`)
write(
	"package.json",
	JSON.stringify({
		name: "tui-kit-pack-check",
		private: true,
		type: "module",
		dependencies: {
			"@carlesandres/tui-kit": `file:${tarball}`,
			"@opentui/core": opentui,
			"@opentui/react": opentuiReact,
			react,
		},
		devDependencies: {
			"@types/bun": workspace.devDependencies["@types/bun"],
			"@types/react": reactTypes,
			typescript: workspace.devDependencies.typescript,
		},
		// @opencode/theme pins its own OpenTUI; the README tells apps to override it.
		overrides: { "@opentui/core": opentui },
	}),
)
write("bunfig.toml", "[install]\nexact = true\nminimumReleaseAge = 604800")
// Stricter than the kit's tsconfig.base.json, and without allowImportingTsExtensions.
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
write("tsconfig.json", JSON.stringify({ compilerOptions, include: ["app.tsx"] }))
write(
	"app.tsx",
	`
import type { RGBA } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { createRoot } from "@opentui/react"
import {
	colors,
	Dialog,
	dialogColors,
	getThemeDefinition,
	setActiveTheme,
	truncateText,
	type ResolvedTheme,
	type ThemeDocument,
} from "@carlesandres/tui-kit"

const errorOf = (read: () => unknown): string => {
	try {
		read()
		return "no error"
	} catch (error) {
		return error instanceof Error ? error.message : String(error)
	}
}
const before = errorOf(() => colors.text.base)
const nord = getThemeDefinition("nord")
if (nord === undefined) throw new Error("no nord theme")
const document: ThemeDocument = nord.document
setActiveTheme({ ...nord, document }, "dark")
const text: RGBA = colors.text.base
const dialog: ResolvedTheme = dialogColors()

const screen = await createTestRenderer({ width: 40, height: 12 })
let closed = false
createRoot(screen.renderer).render(
	<box width="100%" height="100%">
		<Dialog
			title="Pack check"
			detail="a detail too long to fit"
			width={30}
			hints={<text>esc close</text>}
			onClose={() => {
				closed = true
			}}
		>
			<text>{truncateText("content that is too long", 12)}</text>
		</Dialog>
	</box>,
)
await Bun.sleep(20)
await screen.renderOnce()
const drawn = screen.captureCharFrame()
screen.mockInput.pressKey("ESCAPE")
await Bun.sleep(100)
screen.renderer.destroy()
console.log(
	JSON.stringify({
		before,
		text: text.toInts(),
		dialog: dialog.background.base.a,
		drawn: ["Pack check · a detail t…", "content tha…", "esc close"].every((part) => drawn.includes(part)),
		closed,
	}),
)
process.exit(0)
`,
)
write("lint-me.ts", `export const x = { fg: "red" }\nexport const cfg = "prod"`)
write(
	".oxlintrc.json",
	JSON.stringify({
		jsPlugins: ["@carlesandres/tui-kit/lint/oxlint-theme-colors.mjs"],
		overrides: [{ files: ["*.ts"], rules: { "theme/no-hard-coded-color": "error" } }],
	}),
)
mkdirSync(join(app, ".git")) // so oxlint treats the folder as its own project
run([process.execPath, "install", "--ignore-scripts"], app)
const opentuis = [
	...new Bun.Glob("**/node_modules/@opentui/core/package.json").scanSync({ cwd: app }),
]
if (opentuis.length !== 1)
	fail(`the app installed ${opentuis.length} copies of OpenTUI: ${opentuis}`)

// It runs with Bun.
const result = JSON.parse(run([process.execPath, "app.tsx"], app)) as Record<string, unknown>
if (!String(result["before"]).includes("Call setActiveTheme first"))
	fail(`reading colors before setActiveTheme said: ${String(result["before"])}`)
if (result["dialog"] !== 1) fail(`the dialog background is not opaque: ${String(result["dialog"])}`)
if (result["drawn"] !== true) fail("the dialog did not draw its title, detail, content and hints")
if (result["closed"] !== true) fail("Esc did not close the dialog")
console.log(`The app ran with Bun: ${JSON.stringify(result)}`)

// It type-checks, and the kit's types come from its .d.ts files, never from its source.
const tsc = join(app, "node_modules/.bin/tsc")
const kitFiles = run([tsc, "-p", ".", "--listFiles"], app)
	.split("\n")
	.filter((file) => file.includes("node_modules/@carlesandres/tui-kit/"))
const fromSource = kitFiles.filter((file) => !file.includes("/dist/types/"))
if (fromSource.length > 0) fail(`tsc read the kit's source: ${fromSource.join(", ")}`)
if (!kitFiles.some((file) => file.endsWith("/dist/types/index.d.ts")))
	fail("tsc did not read dist/types/index.d.ts")
// The kit's own type files also pass without skipLibCheck; OpenTUI's don't, so only the kit's count.
const libErrors = Bun.spawnSync([tsc, "-p", ".", "--skipLibCheck", "false"], { cwd: app })
	.stdout.toString()
	.split("\n")
	.filter((line) => line.startsWith("node_modules/@carlesandres/tui-kit/"))
if (libErrors.length > 0) fail(`the kit's type files have errors:\n${libErrors.join("\n")}`)
console.log(
	`tsc passed, reading the kit's types only from ${kitFiles.length} files in dist/types/.`,
)

// The lint rule loads by its package path and reports the colour, not `cfg`.
const lint = Bun.spawnSync(
	[
		join(root, "node_modules/.bin/oxlint"),
		"-c",
		".oxlintrc.json",
		"--format",
		"json",
		"lint-me.ts",
	],
	{ cwd: app },
)
const { diagnostics } = JSON.parse(lint.stdout.toString()) as {
	diagnostics: { code: string; labels: { span: { line: number } }[] }[]
}
const lines = diagnostics
	.filter(({ code }) => code.includes("no-hard-coded-color"))
	.map(({ labels }) => labels[0]?.span.line)
if (lines.join() !== "1") fail(`the lint rule reported lines [${lines.join()}], not [1]`)
console.log("The lint rule loaded from the package and reported the colour only.")

rmSync(app, { recursive: true, force: true })
if (!values.tarball) rmSync(out, { recursive: true, force: true })
