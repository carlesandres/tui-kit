import { readdirSync } from "node:fs"
import type { RGBA } from "@opentui/core"
import { parseThemeDocument, type ResolvedTheme } from "@opencode/theme/tui"
import { describe, expect, test } from "bun:test"
import { colors, dialogColors, setActiveTheme } from "../src/theme/colors.ts"
import { getThemeDefinition, isThemeId, themeDefinitions } from "../src/theme/registry.ts"
import { resolveThemeDocument } from "../src/theme/resolve.js"
import { themeFiles } from "../src/theme/theme-files.js"

const tones = ["dark", "light"] as const

const luminance = (color: RGBA): number => {
	const [r, g, b] = color.toInts().map((value) => {
		const channel = value / 255
		return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

const contrastRatio = (a: RGBA, b: RGBA): number => {
	const [l1, l2] = [luminance(a), luminance(b)]
	return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

const forEachTheme = (check: (theme: ResolvedTheme, label: string) => void): void => {
	for (const { id, document } of themeDefinitions)
		for (const tone of tones) check(resolveThemeDocument(document, tone), `${id}:${tone}`)
}

describe("registry", () => {
	test("ships 33 themes, each a valid V2 file", () => {
		expect(themeDefinitions).toHaveLength(33)
		for (const { id, document } of themeDefinitions)
			expect(() => parseThemeDocument(document, id), id).not.toThrow()
	})
	test("lists every file in themes-v2 once, in theme-files.js and in registry.ts", () => {
		const files = readdirSync(new URL("../src/theme/themes-v2/", import.meta.url))
		const ids = files.map((file) => file.replace(/\.json$/, "")).sort()
		expect(Object.keys(themeFiles).sort()).toEqual(ids)
		expect(themeDefinitions.map(({ id }) => id).sort()).toEqual(ids)
	})
	test("isThemeId narrows known ids", () => {
		expect(isThemeId("nord")).toBe(true)
		expect(isThemeId("opencode")).toBe(true)
		expect(isThemeId("does-not-exist")).toBe(false)
		expect(isThemeId(42)).toBe(false)
	})
	test("getThemeDefinition returns the definition or undefined", () => {
		expect(getThemeDefinition("nord")?.id).toBe("nord")
		expect(getThemeDefinition("nope")).toBeUndefined()
	})

	test("bundled themes have distinct, readable selection chrome", () => {
		forEachTheme((theme, label) => {
			for (const surface of [theme, theme.surface("dialog")]) {
				const fill = surface.background.action.primary.focused
				const text = surface.text.action.primary.focused
				expect(fill.a, `${label} selected row fill`).toBe(1)
				expect(fill.equals(surface.background.base), `${label} selected row fill`).toBe(false)
				// The theme picks both colours; solarized's dark mode is the lowest, at 3.57.
				expect(contrastRatio(text, fill), `${label} selected row contrast`).toBeGreaterThan(3)
			}
		})
	})

	test("dialogs are never see-through, even where the page is", () => {
		forEachTheme((theme, label) => {
			expect(theme.surface("dialog").background.base.a, label).toBe(1)
		})
		expect(
			resolveThemeDocument(getThemeDefinition("lucent-orng")!.document, "dark").background.base.a,
		).toBe(0)
	})
})

describe("before setActiveTheme", () => {
	// `colors` is shared by every test file, so this runs in a Bun of its own, where no theme is set.
	const script = `
		import { colors, dialogColors, setActiveTheme } from "./src/theme/colors.ts"
		import { getThemeDefinition } from "./src/theme/registry.ts"
		const errorOf = (read) => { try { read(); return "no error" } catch (error) { return error.message } }
		const before = colors
		const read = errorOf(() => colors.text.base)
		const dialog = errorOf(() => dialogColors())
		setActiveTheme(getThemeDefinition("nord"), "dark")
		console.log(JSON.stringify({
			read, dialog, same: before === colors, after: colors.text.base.toInts(),
		}))
	`
	const run = () => {
		const result = Bun.spawnSync([process.execPath, "-e", script], {
			cwd: new URL("..", import.meta.url).pathname,
		})
		expect(result.stderr.toString()).toBe("")
		return JSON.parse(result.stdout.toString()) as Record<string, unknown>
	}

	test("reading a token, or calling dialogColors(), says to call setActiveTheme first", () => {
		const { read, dialog } = run()
		for (const message of [read, dialog]) expect(message).toContain("Call setActiveTheme")
		expect(read).toContain("colors.text")
		expect(dialog).toContain("colors.surface")
	})

	test("then works as before, on the same object", () => {
		const { same, after } = run()
		expect(same).toBe(true)
		expect(after).toEqual(
			resolveThemeDocument(getThemeDefinition("nord")!.document, "dark").text.base.toInts(),
		)
	})
})

describe("setActiveTheme", () => {
	test("changes the singleton in place; the reference stays the same", () => {
		const ref = colors
		setActiveTheme(getThemeDefinition("opencode")!, "dark")
		const opencodeBg = colors.background.base

		setActiveTheme(getThemeDefinition("nord")!, "dark")
		expect(colors).toBe(ref)
		expect(colors.background.base.equals(opencodeBg)).toBe(false)
	})

	test("tone changes the page and dialogs", () => {
		const nord = getThemeDefinition("nord")!
		const read = () => [colors.background.base, dialogColors().background.base]
		setActiveTheme(nord, "dark")
		const dark = read()
		setActiveTheme(nord, "light")
		for (const [i, color] of read().entries()) expect(color.equals(dark[i])).toBe(false)
	})

	test("a theme with one mode uses it for both tones", () => {
		const aura = getThemeDefinition("aura")!
		setActiveTheme(aura, "light")
		expect(
			colors.background.base.equals(resolveThemeDocument(aura.document, "dark").background.base),
		).toBe(true)
	})

	test("keeps see-through colours see-through", () => {
		setActiveTheme(getThemeDefinition("cursor")!, "dark")
		expect(colors.text.muted.a).toBeLessThan(1)
		expect(colors.border.base.a).toBeLessThan(1)
	})

	test("dialogColors are the dialog surface of the active theme", () => {
		setActiveTheme(getThemeDefinition("tokyonight")!, "dark")
		expect(dialogColors()).toBe(colors.surface("dialog"))
	})
})
