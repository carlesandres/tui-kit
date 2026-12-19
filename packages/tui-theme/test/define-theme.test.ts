import { describe, expect, test } from "bun:test";
import { defaultDark, defineTheme, ThemeError, type Theme, type ThemeInput, type ThemeIssue } from "../src/index.ts";

/** A plain, writable copy of a complete theme, to break on purpose. */
function completeTheme(): Record<string, any> {
	return structuredClone(defaultDark) as Record<string, any>;
}

/** Runs `defineTheme` on input the type system would reject, and returns the issues it reports. */
function issuesFor(input: unknown): ThemeIssue[] {
	try {
		defineTheme(input as ThemeInput);
	} catch (error) {
		expect(error).toBeInstanceOf(ThemeError);
		return [...(error as ThemeError).issues];
	}
	throw new Error("expected defineTheme to reject the theme");
}

describe("defineTheme accepts", () => {
	test("a complete theme, unchanged", () => {
		const theme: Theme = {
			mode: "light",
			background: { bg: "#000001", text: "#000002", mutedText: "#000003" },
			panel: { bg: "#000004", text: "#000005", mutedText: "#000006" },
			overlay: { bg: "#000007", text: "#000008", mutedText: "#000009" },
			muted: { bg: "#000010", text: "#000011", mutedText: "#000012" },
			selection: { bg: "#000013", text: "#000014", mutedText: "#000015" },
			primary: { bg: "#000016", text: "#000017", mutedText: "#000018" },
			accent: "#000019",
			success: "#000020",
			warning: "#000021",
			error: "#000022",
			title: ["bold", "underline"],
			strong: ["italic"],
			border: "#000023",
			borderStrong: "#000024",
			scrim: "#00002580",
		};
		expect(defineTheme(theme)).toEqual(theme);
	});

	test("an extension of a complete theme, changing only some tokens", () => {
		const theme = defineTheme({
			extends: defaultDark,
			accent: "#ffaa00",
			panel: { bg: "#202020" },
			title: ["underline"],
		});

		expect(theme.accent).toBe("#ffaa00");
		expect(theme.panel).toEqual({ ...defaultDark.panel, bg: "#202020" });
		expect(theme.title).toEqual(["underline"]);
		expect(theme.overlay).toEqual(defaultDark.overlay);
		expect(theme.mode).toBe("dark");
	});

	test("upper-case hex, and a translucent scrim", () => {
		const theme = defineTheme({ extends: defaultDark, accent: "#FFAA00", scrim: "#00000080" });
		expect(theme.accent).toBe("#FFAA00");
		expect(theme.scrim).toBe("#00000080");
	});

	test("and returns a theme that cannot be changed afterwards", () => {
		const theme = defineTheme({ extends: defaultDark });
		expect(Object.isFrozen(theme)).toBe(true);
		expect(Object.isFrozen(theme.panel)).toBe(true);
		expect(Object.isFrozen(theme.title)).toBe(true);
		expect(Object.isFrozen(theme.strong)).toBe(true);
	});
});

describe("defineTheme rejects", () => {
	test("missing tokens, by name", () => {
		const theme = completeTheme();
		delete theme.panel.mutedText;
		delete theme.scrim;

		expect(issuesFor(theme)).toEqual([
			{ kind: "missing", token: "panel.mutedText", message: 'missing token "panel.mutedText"' },
			{ kind: "missing", token: "scrim", message: 'missing token "scrim"' },
		]);
	});

	test("unknown tokens, with a did-you-mean hint", () => {
		const theme = completeTheme();
		theme.panel.mutedTxt = "#ffffff";
		theme.borderstrong = "#ffffff";

		const issues = issuesFor(theme);
		expect(issues).toContainEqual({
			kind: "unknown",
			token: "panel.mutedTxt",
			suggestion: "panel.mutedText",
			message: 'unknown token "panel.mutedTxt" (did you mean "panel.mutedText"?)',
		});
		expect(issues).toContainEqual({
			kind: "unknown",
			token: "borderstrong",
			suggestion: "borderStrong",
			message: 'unknown token "borderstrong" (did you mean "borderStrong"?)',
		});
	});

	test("the field names a theme author is likely to try, pointing at the real one", () => {
		const theme = completeTheme();
		theme.panel.background = theme.panel.bg;
		delete theme.panel.bg;
		theme.panel.muted = theme.panel.mutedText;
		delete theme.panel.mutedText;

		const issues = issuesFor(theme);
		expect(issues).toContainEqual(expect.objectContaining({ token: "panel.background", suggestion: "panel.bg" }));
		expect(issues).toContainEqual(expect.objectContaining({ token: "panel.muted", suggestion: "panel.mutedText" }));
		expect(issues).toContainEqual(expect.objectContaining({ kind: "missing", token: "panel.bg" }));
	});

	test("an unknown token with nothing close to it, without a hint", () => {
		const issues = issuesFor({ ...completeTheme(), sparkle: "#ffffff" });
		expect(issues).toEqual([{ kind: "unknown", token: "sparkle", message: 'unknown token "sparkle"' }]);
	});

	test("unknown tokens in an extension too", () => {
		const issues = issuesFor({ extends: defaultDark, sucess: "#00ff00" });
		expect(issues).toEqual([expect.objectContaining({ kind: "unknown", token: "sucess", suggestion: "success" })]);
	});

	test("a misspelt `extends`, suggesting it", () => {
		const issues = issuesFor({ extend: defaultDark, accent: "#ffaa00" });
		expect(issues).toContainEqual(expect.objectContaining({ kind: "unknown", token: "extend", suggestion: "extends" }));
	});

	test.each([
		["a named colour", "blue"],
		["short hex", "#fff"],
		["hex without #", "ffaa00"],
		["a non-hex digit", "#ffaa0g"],
		["a number", 0xffaa00],
	])("a malformed colour (%s), by name", (_label, value) => {
		const issues = issuesFor({ extends: defaultDark, accent: value });
		expect(issues).toEqual([expect.objectContaining({ kind: "malformed", token: "accent" })]);
		expect(issues[0]?.message).toStartWith('malformed token "accent": expected a hex colour');
	});

	test("a malformed colour inside any surface, by its full name", () => {
		const theme = completeTheme();
		const surfaces = ["background", "panel", "overlay", "muted", "selection", "primary"];
		for (const surface of surfaces) theme[surface].text = "white";

		expect(issuesFor(theme)).toEqual(
			surfaces.map((surface) => expect.objectContaining({ kind: "malformed", token: `${surface}.text` })),
		);
	});

	test("a surface that is not an object", () => {
		const issues = issuesFor({ extends: defaultDark, panel: "#1e2128" });
		expect(issues).toEqual([
			{
				kind: "malformed",
				token: "panel",
				message: 'malformed token "panel": expected an object with bg, text, mutedText, got "#1e2128"',
			},
		]);
	});

	test("a mode other than dark or light", () => {
		const issues = issuesFor({ extends: defaultDark, mode: "dim" });
		expect(issues).toEqual([expect.objectContaining({ kind: "malformed", token: "mode" })]);
	});

	test("unknown emphasis, with a hint", () => {
		const issues = issuesFor({ extends: defaultDark, strong: ["bolt"] });
		expect(issues).toEqual([
			{
				kind: "malformed",
				token: "strong",
				message: 'malformed token "strong": unknown emphasis "bolt" (did you mean "bold"?)',
			},
		]);
	});

	test("emphasis that is not a list", () => {
		const issues = issuesFor({ extends: defaultDark, title: "bold" });
		expect(issues).toEqual([expect.objectContaining({ kind: "malformed", token: "title" })]);
	});

	test("an extension of something that is not a theme", () => {
		expect(issuesFor({ extends: undefined, accent: "#ffaa00" })).toEqual([
			expect.objectContaining({ kind: "malformed", token: "extends" }),
		]);
	});

	test("an extension of an extension, asking for a complete theme", () => {
		expect(issuesFor({ extends: { extends: defaultDark }, accent: "#ffaa00" })).toEqual([
			{
				kind: "malformed",
				token: "extends",
				message: 'malformed token "extends": expected a complete theme, got an extension (pass it through defineTheme first)',
			},
		]);
	});

	test("an extension of an incomplete theme, naming what the base lacks", () => {
		const base = completeTheme();
		delete base.warning;
		expect(issuesFor({ extends: base })).toEqual([expect.objectContaining({ kind: "missing", token: "warning" })]);
	});

	test("every problem at once, listed in the error message", () => {
		const theme = completeTheme();
		delete theme.error;
		theme.accent = "red";
		theme.pannel = theme.panel;

		const error = (() => {
			try {
				defineTheme(theme as ThemeInput);
			} catch (caught) {
				return caught as ThemeError;
			}
			throw new Error("expected defineTheme to reject the theme");
		})();
		expect(error.issues).toHaveLength(3);
		expect(error.message).toContain('unknown token "pannel" (did you mean "panel"?)');
		expect(error.message).toContain('missing token "error"');
		expect(error.message).toContain('malformed token "accent"');
	});
});
