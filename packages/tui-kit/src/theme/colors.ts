import type { ResolvedTheme } from "@opencode/theme/tui"
import { resolveThemeDocument } from "./resolve.js"
import type { ThemeDefinition, Tone } from "./types.ts"

/**
 * The active theme, as opencode's V2 tokens. Components import `colors` and read tokens directly;
 * `setActiveTheme` changes it in place, so the reference stays the same (no Provider or context).
 *
 * The app sets its starting theme with `setActiveTheme` when its own theme module loads, before
 * anything reads a token. Until then `colors` is empty.
 */
export const colors: ResolvedTheme = {} as ResolvedTheme

export const setActiveTheme = (definition: ThemeDefinition, tone: Tone): void => {
	Object.assign(colors, resolveThemeDocument(definition.document, tone))
}

/** The active theme's tokens for anything that floats over the page. Its background is opaque. */
export const dialogColors = (): ResolvedTheme => colors.surface("dialog")
