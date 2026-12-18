/**
 * An exact colour as hex: `#rrggbb` for a solid colour, `#rrggbbaa` when it needs transparency.
 *
 * Kept as its own type so terminal palette colours (such as "the terminal's own blue") can join it later
 * without changing the shape of a theme.
 */
export type Color = `#${string}`;

export type Mode = "dark" | "light";

/** Bold, dim, italic or underline applied to text. */
export type Emphasis = "bold" | "dim" | "italic" | "underline";

/** A kind of area that content sits on. Each surface defines its own background, text and muted text. */
export interface SurfaceTokens {
	readonly bg: Color;
	readonly text: Color;
	readonly muted: Color;
}

/** A text style carries a colour plus emphasis, so emphasis lives in the theme and not in a component. */
export interface TextStyleTokens {
	readonly color: Color;
	readonly emphasis: readonly Emphasis[];
}

/** A complete set of values for every token, in one mode. */
export interface Theme {
	readonly mode: Mode;

	readonly background: SurfaceTokens;
	readonly panel: SurfaceTokens;
	readonly overlay: SurfaceTokens;
	readonly selection: SurfaceTokens;
	readonly primary: SurfaceTokens;

	/** Accents may be used on any surface except `selection` and `primary`. */
	readonly accent: Color;
	readonly success: Color;
	readonly warning: Color;
	readonly error: Color;

	readonly title: TextStyleTokens;
	readonly strong: TextStyleTokens;

	readonly border: Color;
	readonly borderStrong: Color;

	/** The dimmed backdrop drawn behind an overlay; the only token that may be translucent. */
	readonly scrim: Color;
}

/** What kind of value each top-level key of a theme holds. The single source for validation. */
export const THEME_SCHEMA = {
	mode: "mode",
	background: "surface",
	panel: "surface",
	overlay: "surface",
	selection: "surface",
	primary: "surface",
	accent: "color",
	success: "color",
	warning: "color",
	error: "color",
	title: "textStyle",
	strong: "textStyle",
	border: "color",
	borderStrong: "color",
	scrim: "color",
} as const satisfies Record<keyof Theme, "mode" | "surface" | "color" | "textStyle">;

export const SURFACE_FIELDS = ["bg", "text", "muted"] as const satisfies readonly (keyof SurfaceTokens)[];
export const TEXT_STYLE_FIELDS = ["color", "emphasis"] as const satisfies readonly (keyof TextStyleTokens)[];
export const MODES = ["dark", "light"] as const satisfies readonly Mode[];
export const EMPHASES = ["bold", "dim", "italic", "underline"] as const satisfies readonly Emphasis[];
