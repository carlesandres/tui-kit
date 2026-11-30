import {
	EMPHASES,
	MODES,
	SURFACE_FIELDS,
	TEXT_STYLE_FIELDS,
	THEME_SCHEMA,
	type Color,
	type Emphasis,
	type Mode,
	type SurfaceTokens,
	type TextStyleTokens,
	type Theme,
} from "./tokens.ts";

/** A variation of a complete theme: `extends` names the base, and every other token is optional. */
export type ThemeExtension = { readonly extends: Theme } & {
	readonly [K in keyof Theme]?: Theme[K] extends SurfaceTokens | TextStyleTokens ? Partial<Theme[K]> : Theme[K];
};

export type ThemeInput = Theme | ThemeExtension;

export interface ThemeIssue {
	readonly kind: "missing" | "unknown" | "malformed";
	/** The token's name as a path, such as `panel.muted`. */
	readonly token: string;
	/** For an unknown token, the token that was probably meant. */
	readonly suggestion?: string;
	readonly message: string;
}

/** Thrown by `defineTheme` with every problem found, not only the first. */
export class ThemeError extends Error {
	readonly issues: readonly ThemeIssue[];

	constructor(issues: readonly ThemeIssue[]) {
		super(["Invalid theme:", ...issues.map((issue) => `  - ${issue.message}`)].join("\n"));
		this.name = "ThemeError";
		this.issues = issues;
	}
}

/**
 * Accepts a theme only when it is complete, either directly or by extending a complete theme.
 * Missing, unknown and malformed tokens are reported by name in a `ThemeError`.
 */
export function defineTheme(input: ThemeInput): Theme {
	if (!isRecord(input)) {
		throw new ThemeError([malformed("theme", "an object", input)]);
	}
	if (!("extends" in input)) {
		return validate(input, ["extends"]);
	}
	const { extends: base, ...changes } = input;
	if (!isRecord(base)) {
		throw new ThemeError([malformed("extends", "a complete theme", base)]);
	}
	if ("extends" in base) {
		const message = 'malformed token "extends": expected a complete theme, got an extension (pass it through defineTheme first)';
		throw new ThemeError([{ kind: "malformed", token: "extends", message }]);
	}
	return validate(mergeOver(base, changes), []);
}

/** Applies a partial theme over a base, one level deep, so a surface can change a single field. */
function mergeOver(base: Record<string, unknown>, changes: Record<string, unknown>): Record<string, unknown> {
	const merged: Record<string, unknown> = { ...base };
	for (const [key, value] of Object.entries(changes)) {
		if (value === undefined) continue;
		const baseValue = base[key];
		merged[key] = isRecord(baseValue) && isRecord(value) ? { ...baseValue, ...value } : value;
	}
	return merged;
}

function validate(record: Record<string, unknown>, extraTopLevelNames: readonly string[]): Theme {
	const issues: ThemeIssue[] = [];
	const tokenNames = Object.keys(THEME_SCHEMA);

	for (const key of Object.keys(record)) {
		if (!Object.hasOwn(THEME_SCHEMA, key)) {
			issues.push(unknown(key, suggest(key, [...tokenNames, ...extraTopLevelNames])));
		}
	}

	for (const [key, kind] of Object.entries(THEME_SCHEMA)) {
		const value = record[key];
		if (value === undefined) {
			issues.push({ kind: "missing", token: key, message: `missing token "${key}"` });
			continue;
		}
		switch (kind) {
			case "mode":
				if (!isMode(value)) issues.push(malformed(key, `"dark" or "light"`, value));
				break;
			case "color":
				checkColor(issues, key, value);
				break;
			case "surface":
				checkGroup(issues, key, value, SURFACE_FIELDS, (path, field) => checkColor(issues, path, field));
				break;
			case "textStyle":
				checkGroup(issues, key, value, TEXT_STYLE_FIELDS, (path, field, name) =>
					name === "color" ? checkColor(issues, path, field) : checkEmphasis(issues, path, field),
				);
				break;
		}
	}

	if (issues.length > 0) throw new ThemeError(issues);
	return freeze(record as unknown as Theme);
}

function checkGroup(
	issues: ThemeIssue[],
	key: string,
	value: unknown,
	fields: readonly string[],
	checkField: (path: string, field: unknown, name: string) => void,
): void {
	if (!isRecord(value)) {
		issues.push(malformed(key, `an object with ${fields.join(", ")}`, value));
		return;
	}
	for (const name of Object.keys(value)) {
		if (!fields.includes(name)) {
			const hint = FIELD_ALIASES[name];
			const suggestion = hint !== undefined && fields.includes(hint) ? hint : suggest(name, fields);
			issues.push(unknown(`${key}.${name}`, suggestion === undefined ? undefined : `${key}.${suggestion}`));
		}
	}
	for (const name of fields) {
		const path = `${key}.${name}`;
		const field = value[name];
		if (field === undefined) {
			issues.push({ kind: "missing", token: path, message: `missing token "${path}"` });
		} else {
			checkField(path, field, name);
		}
	}
}

/** Names people are likely to reach for, mapped to the field they mean. */
const FIELD_ALIASES: Readonly<Record<string, string>> = {
	background: "bg",
	foreground: "text",
	fg: "text",
	mutedText: "muted",
	colour: "color",
};

const HEX_COLOR = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;

function checkColor(issues: ThemeIssue[], path: string, value: unknown): void {
	if (!isColor(value)) {
		issues.push(malformed(path, `a hex colour such as "#1e2128", or "#00000080" with transparency`, value));
	}
}

function checkEmphasis(issues: ThemeIssue[], path: string, value: unknown): void {
	if (!Array.isArray(value)) {
		issues.push(malformed(path, `a list of emphasis (${EMPHASES.join(", ")}), possibly empty`, value));
		return;
	}
	for (const entry of value) {
		if (!isEmphasis(entry)) {
			const hint = typeof entry === "string" ? suggest(entry, EMPHASES) : undefined;
			const advice = hint === undefined ? `use one of ${EMPHASES.join(", ")}` : `did you mean "${hint}"?`;
			issues.push({
				kind: "malformed",
				token: path,
				message: `malformed token "${path}": unknown emphasis ${show(entry)} (${advice})`,
			});
		}
	}
}

/** The closest name within a small edit distance, ignoring case; used for "did you mean" hints. */
function suggest(name: string, candidates: readonly string[]): string | undefined {
	const lower = name.toLowerCase();
	let best: string | undefined;
	let bestDistance = Math.max(1, Math.floor(name.length / 3)) + 1;
	for (const candidate of candidates) {
		const distance = editDistance(lower, candidate.toLowerCase());
		if (distance < bestDistance) {
			best = candidate;
			bestDistance = distance;
		}
	}
	return best;
}

function editDistance(a: string, b: string): number {
	let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
	for (let i = 1; i <= a.length; i++) {
		const current = [i];
		for (let j = 1; j <= b.length; j++) {
			const substitution = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
			current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, substitution);
		}
		previous = current;
	}
	return previous[b.length] ?? 0;
}

function unknown(token: string, suggestion: string | undefined): ThemeIssue {
	const message = `unknown token "${token}"`;
	return suggestion === undefined
		? { kind: "unknown", token, message }
		: { kind: "unknown", token, suggestion, message: `${message} (did you mean "${suggestion}"?)` };
}

function malformed(token: string, expected: string, got: unknown): ThemeIssue {
	return { kind: "malformed", token, message: `malformed token "${token}": expected ${expected}, got ${show(got)}` };
}

function show(value: unknown): string {
	if (typeof value === "string") return JSON.stringify(value);
	if (Array.isArray(value)) return "a list";
	if (isRecord(value)) return "an object";
	return String(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMode(value: unknown): value is Mode {
	return (MODES as readonly unknown[]).includes(value);
}

function isColor(value: unknown): value is Color {
	return typeof value === "string" && HEX_COLOR.test(value);
}

function isEmphasis(value: unknown): value is Emphasis {
	return (EMPHASES as readonly unknown[]).includes(value);
}

/** Copies only known tokens and freezes the result, so a theme cannot change after it is defined. */
function freeze(theme: Theme): Theme {
	const surface = (tokens: SurfaceTokens): SurfaceTokens =>
		Object.freeze({ bg: tokens.bg, text: tokens.text, muted: tokens.muted });
	const textStyle = (tokens: TextStyleTokens): TextStyleTokens =>
		Object.freeze({ color: tokens.color, emphasis: Object.freeze([...tokens.emphasis]) });
	return Object.freeze({
		mode: theme.mode,
		background: surface(theme.background),
		panel: surface(theme.panel),
		overlay: surface(theme.overlay),
		selection: surface(theme.selection),
		primary: surface(theme.primary),
		accent: theme.accent,
		success: theme.success,
		warning: theme.warning,
		error: theme.error,
		title: textStyle(theme.title),
		strong: textStyle(theme.strong),
		border: theme.border,
		borderStrong: theme.borderStrong,
		scrim: theme.scrim,
	});
}
