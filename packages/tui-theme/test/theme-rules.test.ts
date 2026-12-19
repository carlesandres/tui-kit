import { describe, expect, test } from "bun:test";
import { defaultDark, defaultLight, defineTheme, type Theme } from "../src/index.ts";

// Every official theme must pass the seven theme rules. A new official theme is checked by adding it here.
const OFFICIAL_THEMES: Record<string, Theme> = { defaultDark, defaultLight };

// Written out by hand on purpose: this list is the spec of the token list, independent of the source.
const TOKEN_NAMES = [
	"mode",
	"background.bg", "background.text", "background.mutedText",
	"panel.bg", "panel.text", "panel.mutedText",
	"overlay.bg", "overlay.text", "overlay.mutedText",
	"muted.bg", "muted.text", "muted.mutedText",
	"selection.bg", "selection.text", "selection.mutedText",
	"primary.bg", "primary.text", "primary.mutedText",
	"accent", "success", "warning", "error",
	"title", "strong",
	"border", "borderStrong",
	"scrim",
].sort();

const SURFACES = ["background", "panel", "overlay", "muted", "selection", "primary"] as const;
// The surfaces accents, the strong border and the selection band are drawn on or next to.
const BASE_SURFACES = ["background", "panel", "overlay", "muted"] as const;
const ACCENTS = ["accent", "success", "warning", "error"] as const;

describe.each(Object.entries(OFFICIAL_THEMES))("official theme %s", (_name, theme) => {
	test("1. is complete with nothing extra", () => {
		expect(tokenPaths(theme).sort()).toEqual(TOKEN_NAMES);
		expect(() => defineTheme(theme)).not.toThrow();
	});

	test("2. declares dark or light", () => {
		expect(["dark", "light"]).toContain(theme.mode);
	});

	test("3. text and muted text are at least 4.5:1 on their own surface", () => {
		const failures = SURFACES.flatMap((surface) => {
			const { bg, text, mutedText } = theme[surface];
			return [lowContrast(`${surface}.text`, text, bg, 4.5), lowContrast(`${surface}.mutedText`, mutedText, bg, 4.5)];
		});
		expect(failures.flat()).toEqual([]);
	});

	test("4. each accent is at least 4.5:1 on background, panel, overlay and muted", () => {
		const failures = ACCENTS.flatMap((accent) =>
			BASE_SURFACES.map((surface) => lowContrast(`${accent} on ${surface}`, theme[accent], theme[surface].bg, 4.5)),
		);
		expect(failures.flat()).toEqual([]);
	});

	test("5. the strong border is at least 3:1 against the surfaces it sits on", () => {
		const failures = BASE_SURFACES.map((surface) =>
			lowContrast(`borderStrong on ${surface}`, theme.borderStrong, theme[surface].bg, 3),
		);
		expect(failures.flat()).toEqual([]);
	});

	test("6. all colours are solid except scrim", () => {
		const translucent = colorTokens(theme).filter(([path, color]) => path !== "scrim" && !isSolid(color));
		expect(translucent).toEqual([]);
	});

	test("7. the selection background is at least 3:1 against background, panel, overlay and muted", () => {
		const failures = BASE_SURFACES.map((surface) =>
			lowContrast(`selection.bg against ${surface}.bg`, theme.selection.bg, theme[surface].bg, 3),
		);
		expect(failures.flat()).toEqual([]);
	});
});

function tokenPaths(value: object, prefix = ""): string[] {
	return Object.entries(value).flatMap(([key, child]) =>
		typeof child === "object" && child !== null && !Array.isArray(child)
			? tokenPaths(child, `${prefix}${key}.`)
			: [`${prefix}${key}`],
	);
}

function colorTokens(theme: Theme): [string, string][] {
	const all = (value: object, prefix = ""): [string, unknown][] =>
		Object.entries(value).flatMap(([key, child]): [string, unknown][] =>
			typeof child === "object" && child !== null && !Array.isArray(child)
				? all(child, `${prefix}${key}.`)
				: [[`${prefix}${key}`, child]],
		);
	return all(theme).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].startsWith("#"));
}

function isSolid(color: string): boolean {
	return color.length === 7 || color.slice(7).toLowerCase() === "ff";
}

/** An empty list when the pair is readable enough, otherwise one line naming the pair and its ratio. */
function lowContrast(label: string, foreground: string, background: string, minimum: number): string[] {
	const ratio = contrast(foreground, background);
	return ratio >= minimum ? [] : [`${label} is ${ratio.toFixed(2)}:1, needs ${minimum}:1`];
}

/** WCAG 2 contrast ratio between two solid hex colours. */
function contrast(a: string, b: string): number {
	const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
	return (lighter + 0.05) / (darker + 0.05);
}

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((start) => {
		const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
		return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	}) as [number, number, number];
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
