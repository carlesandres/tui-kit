import { expect, test } from "bun:test"
import { markdownText, docsPage } from "../src/docs-page.ts"

test("every ASCII punctuation character is escaped, so text can't add markup", () => {
	expect(markdownText("# *Bold* _it_ `code` <b>x</b> [a](b) ![i](j) | ~~s~~ &amp; \\")).toBe(
		"\\# \\*Bold\\* \\_it\\_ \\`code\\` \\<b\\>x\\<\\/b\\> \\[a\\]\\(b\\) \\!\\[i\\]\\(j\\) \\| \\~\\~s\\~\\~ \\&amp\\; \\\\",
	)
})

test("an empty element goes before each . : @ and $ after other text, so GitHub finds no link, emoji or maths", () => {
	expect(markdownText("https://x.io www.x.io ada@x.io :smile: .start")).toBe(
		"https<span></span>\\:\\/\\/x<span></span>\\.io www<span></span>\\.x<span></span>\\.io ada<span></span>\\@x<span></span>\\.io \\:smile<span></span>\\: \\.start",
	)
})

test("a zero-width space goes before text that starts with $, so GitHub draws no maths", () => {
	expect(markdownText("$$x$$")).toBe("&#8203;\\$<span></span>\\$x<span></span>\\$<span></span>\\$")
	expect(markdownText("$x$ costs $5")).toBe("&#8203;\\$x<span></span>\\$ costs \\$5")
	expect(docsPage("$$x$$", [{ id: "x--y", name: "$y$", description: undefined }])).toBe(
		"# &#8203;\\$<span></span>\\$x<span></span>\\$<span></span>\\$\n\n## &#8203;\\$y<span></span>\\$\n\n![\\$\\$x\\$\\$\\: \\$y\\$](x--y.svg)\n",
	)
})

test("line breaks and runs of spaces become one space, and control characters U+FFFD", () => {
	expect(markdownText("  one\n\n    two\tthree\u0007  ")).toBe("one two three\ufffd")
})

test("a page has the title, then each story's name, description and picture", () => {
	expect(
		docsPage("Dialog", [
			{ id: "dialog--plain", name: "Plain", description: undefined },
			{
				id: "dialog--long-title",
				name: "Long Title",
				description: "The title is *too* long.\n\n    It is cut: see https://x.io.",
			},
			{ id: "dialog--über", name: "Über", description: "" },
		]),
	).toBe(
		[
			"# Dialog",
			"",
			"## Plain",
			"",
			"![Dialog\\: Plain](dialog--plain.svg)",
			"",
			"## Long Title",
			"",
			"The title is \\*too\\* long<span></span>\\.",
			"",
			"It is cut<span></span>\\: see https<span></span>\\:\\/\\/x<span></span>\\.io<span></span>\\.",
			"",
			"![Dialog\\: Long Title](dialog--long-title.svg)",
			"",
			"## Über",
			"",
			"![Dialog\\: Über](dialog--%C3%BCber.svg)",
			"",
		].join("\n"),
	)
})
