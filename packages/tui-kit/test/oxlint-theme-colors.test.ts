/**
 * The lint rule that keeps colours out of an app's terminal interface. This runs oxlint with the rule
 * on small files. Each app tests which of its folders its own `.oxlintrc.json` covers.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"

const plugin = resolve(import.meta.dir, "../src/lint/oxlint-theme-colors.mjs")
const oxlint = resolve(import.meta.dir, "../node_modules/.bin/oxlint")

const BAD = {
	"a hex string": `export const x = "#1a1b26"`,
	"a short hex string": `export const x = "#fff"`,
	"hex in a template": "export const x = (a: string) => `#1a1b26${a}`",
	"a CSS colour function": `export const x = "rgba(0, 0, 0, 0.5)"`,
	"an escape code": `export const x = "\\u001b[31mred"`,
	"RGBA from numbers": `import { RGBA } from "@opentui/core"\nexport const x = RGBA.fromInts(0, 0, 0, 150)`,
	"RGBA from hex without #": `import { RGBA } from "@opentui/core"\nexport const x = RGBA.fromHex("ffffff")`,
	"a colour given to a text helper": `import { fg } from "@opentui/core"\nexport const x = fg("red")("x")`,
	"a colour chosen for a text helper": `import { bg } from "@opentui/core"\nexport const x = (a: boolean) => bg(a ? "red" : "transparent")("x")`,
	"a named colour in a style": `export const x = { fg: "red" }`,
	"a named colour prop": `export const x = <box borderColor="white" />`,
	"a named colour behind a condition": `export const x = (a: boolean) => ({ selectedColor: a ? "red" : undefined })`,
	"a fallback colour": `export const x = (a?: string) => ({ textColor: a ?? "white" })`,
	"a default parameter": `export const x = ({ fg = "gray" }) => fg`,
	"a colour helper": `import { red } from "@opentui/core"\nexport const x = red("x")`,
	"a colour named bg": `export const bg = "black"`,
	"a colour named color": `export const color = "red"`,
	"a colour named colour": `export const colour = "red"`,
	"a colour in a selectionBg key": `export const x = { selectionBg: "blue" }`,
	"a colour in a camelCase Fg key": `export const x = { headerFg: "white" }`,
	"a colour in a camelCase key ending in BG": `export const x = { selectionBG: "blue" }`,
	"a colour named headerFG": `export const headerFG = "white"`,
	"a colour named FG": `export const FG = "red"`,
	"a colour named SELECTION_BG": `export const SELECTION_BG = "blue"`,
	"a colour named BORDER_COLOR": `export const BORDER_COLOR = "gray"`,
}

/** Names that only end in the letters fg or bg, holding text that is not a colour. */
const NOT_COLOR_NAMES = {
	cfg: `export const cfg = "prod"`,
	dbg: `export const dbg = "on"`,
	"a camelCase name ending in cfg": `export const appCfg = "prod"`,
	"a constant ending in CFG": `export const APP_CFG = "prod"`,
}

const GOOD = `
import { RGBA } from "@opentui/core"
import { colors } from "./theme/colors.ts"
// See #145 and #1a1b26.
const { r, g, b } = colors.background.base
export const scrim = RGBA.fromValues(r, g, b, 0.5)
export const x = <input backgroundColor="transparent" textColor={colors.text.base} />
export const bold = "\\u001b[1mhouse\\u001b[0m"
export const heading = "# Title"
`

let dir: string
const flagged = new Map<string, number>()

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), "tui-kit-color-lint-"))
	// Its own repo, so that a temp folder inside an ignored one is still linted.
	mkdirSync(join(dir, ".git"))
	const config = { jsPlugins: [plugin], rules: { "theme/no-hard-coded-color": "error" } }
	writeFileSync(join(dir, ".oxlintrc.json"), JSON.stringify(config))
	Object.values(BAD).forEach((code, i) => writeFileSync(join(dir, `bad-${i}.tsx`), code))
	writeFileSync(join(dir, "good.tsx"), GOOD)
	Object.values(NOT_COLOR_NAMES).forEach((code, i) =>
		writeFileSync(join(dir, `name-${i}.tsx`), code),
	)
	const result = Bun.spawnSync([oxlint, "-c", ".oxlintrc.json", "--format", "json", "."], {
		cwd: dir,
	})
	const { diagnostics } = JSON.parse(result.stdout.toString()) as {
		diagnostics: { code: string; filename: string }[]
	}
	for (const { code, filename } of diagnostics)
		if (code.includes("no-hard-coded-color"))
			flagged.set(filename, (flagged.get(filename) ?? 0) + 1)
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("theme/no-hard-coded-color", () => {
	test.each(Object.keys(BAD).map((name, i) => [name, i] as const))("fails on %s", (_name, i) => {
		expect(flagged.get(`bad-${i}.tsx`)).toBe(1)
	})
	test("accepts theme tokens, transparency, comments and text that is not a colour", () => {
		expect(flagged.get("good.tsx")).toBeUndefined()
	})
	test.each(Object.keys(NOT_COLOR_NAMES).map((name, i) => [name, i] as const))(
		"accepts text in %s",
		(_name, i) => {
			expect(flagged.get(`name-${i}.tsx`)).toBeUndefined()
		},
	)
})
