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

/**
 * A kind of area that content sits on. Each surface defines its own background, text and muted text.
 *
 * A component takes the text and the fill of one cell from the same surface.
 */
export interface SurfaceTokens {
	/** The fill of the area. */
	readonly bg: Color;
	/** Normal text on this fill. */
	readonly text: Color;
	/** Less important text on this fill, such as a hint or a description. */
	readonly mutedText: Color;
}

/** A complete set of values for every token, in one mode. */
export interface Theme {
	/** Whether the theme is dark or light. */
	readonly mode: Mode;

	/** The base fill of the app, behind everything. */
	readonly background: SurfaceTokens;
	/** A raised area inside the app, such as a pane or sidebar. */
	readonly panel: SurfaceTokens;
	/** A floating area over the app, such as a dialog or menu. */
	readonly overlay: SurfaceTokens;
	/**
	 * A quiet fill that sets an area apart without a border, such as a table header, status bar, input field,
	 * key hint, or the selected row of a list that does not have focus.
	 */
	readonly muted: SurfaceTokens;
	/** The item the keyboard is on, such as the selected row or focused option. */
	readonly selection: SurfaceTokens;
	/** The main action, such as the default button. */
	readonly primary: SurfaceTokens;

	/**
	 * Links, the outline of the focused pane or input, the active marker.
	 * Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface.
	 */
	readonly accent: Color;
	/**
	 * Text, glyphs and lines for a good result.
	 * Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface.
	 */
	readonly success: Color;
	/**
	 * Text, glyphs and lines for something that needs care.
	 * Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface.
	 */
	readonly warning: Color;
	/**
	 * Text, glyphs and lines for a failure.
	 * Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface.
	 */
	readonly error: Color;

	/** Emphasis for a heading. Its colour is the `text` of the surface it sits on. */
	readonly title: readonly Emphasis[];
	/** Emphasis for important text inside a row or sentence. Its colour is the `text` of the surface it sits on. */
	readonly strong: readonly Emphasis[];

	/** Quiet lines, such as separators and the outline of a panel; may be low contrast. */
	readonly border: Color;
	/** Lines that must be seen, such as the outline of an input or dialog. */
	readonly borderStrong: Color;

	/** The dimmed backdrop behind an overlay; the only token that may be translucent. */
	readonly scrim: Color;
}

/** What kind of value each top-level key of a theme holds. The single source for validation. */
export const THEME_SCHEMA = {
	mode: "mode",
	background: "surface",
	panel: "surface",
	overlay: "surface",
	muted: "surface",
	selection: "surface",
	primary: "surface",
	accent: "color",
	success: "color",
	warning: "color",
	error: "color",
	title: "emphasis",
	strong: "emphasis",
	border: "color",
	borderStrong: "color",
	scrim: "color",
} as const satisfies Record<keyof Theme, "mode" | "surface" | "color" | "emphasis">;

export const SURFACE_FIELDS = ["bg", "text", "mutedText"] as const satisfies readonly (keyof SurfaceTokens)[];
export const MODES = ["dark", "light"] as const satisfies readonly Mode[];
export const EMPHASES = ["bold", "dim", "italic", "underline"] as const satisfies readonly Emphasis[];
