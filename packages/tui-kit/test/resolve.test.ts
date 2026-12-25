/**
 * src/theme/resolve.js is opencode's resolver without effect. This checks that it gives exactly what
 * opencode's own resolveThemeDocument gives, for every bundled theme in both tones: every colour, and
 * what each function in the result returns.
 */
import { RGBA } from "@opentui/core"
import * as opencode from "@opencode/theme/tui"
import { describe, expect, test } from "bun:test"
import pkg from "../package.json" with { type: "json" }
import { themeDefinitions } from "../src/theme/registry.ts"
import {
	literals,
	OPENCODE_THEME_VERSION,
	resolveThemeDocument,
	themeModes,
} from "../src/theme/resolve.js"

const tones = ["dark", "light"] as const
const stateNames = [...literals.ActionState.literals, "none"]
// When several states are set, the first in opencode's order wins.
const statePairs = literals.ActionState.literals.flatMap((first) =>
	literals.ActionState.literals.map((second) => ({ [first]: true, [second]: true })),
)

/** A plain copy of a resolved theme: colours as numbers, and each function's answers instead of it. */
const snapshot = (value: unknown, path: string, depth = 0): unknown => {
	if (value instanceof RGBA) return [...value.toInts(), value.a]
	if (Array.isArray(value)) return value.map((item, i) => snapshot(item, `${path}[${i}]`, depth))
	if (value === null || typeof value !== "object") return value
	const theme = value as opencode.ResolvedTheme
	const result: Record<string, unknown> = {}
	for (const [key, item] of Object.entries(value)) {
		if (typeof item !== "function") {
			result[key] = snapshot(item, `${path}.${key}`, depth)
			continue
		}
		if (key === "surface")
			result[key] =
				depth === 0
					? Object.fromEntries(
							(["dialog", "dialog.footer"] as const).map((name) => [
								name,
								snapshot(theme.surface(name), `${path}.surface(${name})`, 1),
							]),
						)
					: "surface"
		else if (key === "state")
			result[key] = [...stateNames.map((state) => ({ [state]: true })), ...statePairs].map(
				(states) => snapshot((item as (s: object) => unknown)(states), `${path}.state`, depth),
			)
		else if (key === "increase" || key === "decrease" || key === "source")
			result[key] = hueAnswers(theme, key)
		else throw new Error(`${path}.${key} is a function this test doesn't know`)
	}
	return result
}

/** What `increase`, `decrease` and `source` give for every colour in every hue, and one outside them. */
const hueAnswers = (theme: opencode.ResolvedTheme, key: "increase" | "decrease" | "source") =>
	[...Object.values(theme.hue).flatMap((scale) => Object.values(scale)), theme.text.base].map(
		(color) =>
			key === "source"
				? (theme.source(color) ?? null)
				: [2, undefined, Number.NaN, -20].map((amount) =>
						snapshot(theme[key](color, amount), key, 1),
					),
	)

describe("resolveThemeDocument", () => {
	test.each(
		themeDefinitions.flatMap(({ id, document }) =>
			tones.map((tone) => [id, tone, document] as const),
		),
	)("%s in its %s tone matches opencode's", (_id, tone, document) => {
		const ours = resolveThemeDocument(document, tone)
		expect(snapshot(ours, "theme")).toEqual(
			snapshot(opencode.resolveThemeDocument(document, tone), "theme"),
		)
		expect(ours.background.base).toBeInstanceOf(RGBA)
	})
})

describe("parts no bundled theme uses", () => {
	const tokyonight = themeDefinitions.find(({ id }) => id === "tokyonight")!.document
	const changed = (base: object) => {
		const document = JSON.parse(JSON.stringify(tokyonight)) as typeof tokyonight
		// In every part, so that no tone overrides the change.
		for (const part of [document.base, document.dark, document.light])
			if (part) Object.assign(part, base)
		return document
	}

	test.each(tones)("a theme's own find colours, %s", (tone) => {
		const find = {
			text: { current: "$text.base" },
			background: { match: "$background.base", current: "$hue.accent.300" },
		}
		const document = changed({ find })
		expect(snapshot(resolveThemeDocument(document, tone), "theme")).toEqual(
			snapshot(opencode.resolveThemeDocument(document, tone), "theme"),
		)
	})

	test("a broken reference fails with opencode's message", () => {
		const document = changed({ border: { base: "$text.nothing" } })
		const message = (resolve: () => unknown): string => {
			try {
				resolve()
				return "no error"
			} catch (error) {
				return (error as Error).message
			}
		}
		const ours = message(() => resolveThemeDocument(document, "dark"))
		expect(ours).not.toBe("no error")
		expect(ours).toBe(message(() => opencode.resolveThemeDocument(document, "dark")))
	})
})

describe("themeModes", () => {
	test.each(themeDefinitions.map(({ id, document }) => [id, document] as const))(
		"%s",
		(_id, document) => {
			expect(themeModes(document)).toEqual(opencode.themeModes(document))
		},
	)
})

describe("the copied name lists", () => {
	test("equal opencode's", () => {
		expect(literals.HueStep.literals).toEqual(opencode.HueStep.literals)
		expect(literals.ActionVariant.literals).toEqual(opencode.ActionVariant.literals)
		expect(literals.ActionState.literals).toEqual(opencode.ActionState.literals)
	})
	test("come from the @opencode/theme release the kit is tested with", () => {
		expect(pkg.devDependencies["@opencode/theme"]).toBe(OPENCODE_THEME_VERSION)
		expect(pkg.peerDependencies["@opencode/theme"]).toBe(OPENCODE_THEME_VERSION)
	})
})
