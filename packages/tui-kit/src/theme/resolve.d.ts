/** Types for resolve.js, opencode's resolver without effect. See that file. */
import type { ResolvedTheme, ThemeDocument } from "@opencode/theme/tui"
import type { Tone } from "./types.ts"

export declare const OPENCODE_THEME_VERSION: string

/** The theme's tokens in one of its tones. A theme with only one tone uses it for both. */
export declare function resolveThemeDocument(document: ThemeDocument, tone: Tone): ResolvedTheme

/** The tones a theme has: light, dark or both. */
export declare function themeModes(document: ThemeDocument): readonly Tone[]

/** The name lists opencode's schema defines, written out; resolve.test.ts compares them with opencode's. */
export declare const literals: {
	readonly HueStep: { readonly literals: readonly number[] }
	readonly ActionVariant: { readonly literals: readonly string[] }
	readonly ActionState: { readonly literals: readonly string[] }
}
