import type { ResolvedTheme } from "@opencode/theme/tui"
import { resolveThemeDocument } from "./resolve.js"
import type { ThemeDefinition, Tone } from "./types.ts"

let themeSet = false

/**
 * The active theme, as opencode's V2 tokens. Components import `colors` and read tokens directly;
 * `setActiveTheme` changes it in place, so the reference stays the same (no Provider or context).
 *
 * The app sets its starting theme with `setActiveTheme` when its own theme module loads, before
 * anything reads a token. Until then `colors` is empty, and reading a token from it fails.
 */
export const colors: ResolvedTheme = Object.create(
	new Proxy(Object.prototype, {
		// `colors` inherits from this, so only a name it doesn't hold reaches here. Once a theme is
		// set, every token is its own property, and reading one costs what it did before. Until
		// then, anything that looks for a name on `colors` fails too, such as JSON.stringify
		// (`toJSON`) or awaiting it (`then`).
		get(target, key, receiver) {
			if (!themeSet && typeof key === "string" && !(key in target))
				throw new Error(
					`colors.${key} was read before any theme was set. Call setActiveTheme first, when the app's theme module loads.`,
				)
			return Reflect.get(target, key, receiver)
		},
	}),
) as ResolvedTheme

export const setActiveTheme = (definition: ThemeDefinition, tone: Tone): void => {
	Object.assign(colors, resolveThemeDocument(definition.document, tone))
	themeSet = true
}

/** The active theme's tokens for anything that floats over the page. Its background is opaque. */
export const dialogColors = (): ResolvedTheme => colors.surface("dialog")
