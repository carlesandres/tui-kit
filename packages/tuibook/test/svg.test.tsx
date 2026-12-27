/** @jsxImportSource @opentui/react */
import { type CapturedFrame, type CapturedSpan, RGBA, TextAttributes } from "@opentui/core"
import { describe, expect, test } from "bun:test"
import { captureStory } from "../src/capture.ts"
import { defineConfig } from "../src/react.tsx"
import { escapeXml, frameToSvg, terminal } from "../src/svg.ts"

const white = RGBA.fromHex("#ffffff")
const black = RGBA.fromHex("#000000")

/** A one-row screen of `cols` cells from spans, each given as its text and optional colours. */
const row = (
	cols: number,
	...spans: (Partial<CapturedSpan> & { text: string })[]
): CapturedFrame => ({
	cols,
	rows: 1,
	cursor: [0, 0],
	lines: [
		{
			spans: spans.map((span) => ({
				fg: white,
				bg: black,
				attributes: 0,
				width: Bun.stringWidth(span.text),
				...span,
			})),
		},
	],
})

/** Each `<text>` element's column, width in cells and content, as the SVG has them. */
const runs = (svg: string) =>
	[...svg.matchAll(/<text x="(\d+)" y="\d+" textLength="(\d+)"[^>]*>([^<]*)<\/text>/g)].map(
		([, x, length, text]) => ({ column: Number(x) / 10, cells: Number(length) / 10, text }),
	)

/**
 * The SVG is made only of the elements tuibook writes, and every `&` starts an entity: so nothing
 * in a story's text became markup.
 */
const onlyOwnMarkup = (svg: string) => {
	const outside = svg.replace(/<\/?(svg|title|g|rect|path|text)( [^<>]*)?\/?>/g, "")
	expect(outside).not.toMatch(/[<>]/)
	expect(svg).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/)
}

describe("text", () => {
	test("each run starts on its column and is exactly as wide as its cells", () => {
		const svg = frameToSvg(row(20, { text: "Hello there" }, { text: "  ok" }))
		expect(runs(svg)).toEqual([
			{ column: 0, cells: 5, text: "Hello" },
			{ column: 6, cells: 5, text: "there" },
			{ column: 13, cells: 2, text: "ok" },
		])
		expect(svg).toContain('lengthAdjust="spacingAndGlyphs"')
	})

	test("a wide character or an emoji gets a run of its own, two cells wide", () => {
		const svg = frameToSvg(row(12, { text: "a中文😀b👍🏽c" }))
		expect(runs(svg)).toEqual([
			{ column: 0, cells: 1, text: "a" },
			{ column: 1, cells: 2, text: "中" },
			{ column: 3, cells: 2, text: "文" },
			{ column: 5, cells: 2, text: "😀" },
			{ column: 7, cells: 1, text: "b" },
			{ column: 8, cells: 2, text: "👍🏽" },
			{ column: 10, cells: 1, text: "c" },
		])
	})

	test("<, & and quotes are escaped, and text can't add markup", () => {
		const evil = `</text><script>alert("x")</script><text x='0'>&amp; ]]> <!--`
		const svg = frameToSvg(row(80, { text: evil }), { title: `</title><script>1</script>` })
		onlyOwnMarkup(svg)
		expect(svg).not.toContain("<script")
		expect(svg).toContain("&lt;/text&gt;&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;")
		expect(svg).toContain("<title>&lt;/title&gt;&lt;script&gt;1&lt;/script&gt;</title>")
	})

	test("right-to-left text keeps the terminal's left-to-right order of cells", () => {
		const svg = frameToSvg(row(10, { text: "שלום" }))
		expect(svg).toMatch(/<text [^>]*direction="ltr" unicode-bidi="bidi-override"[^>]*>שלום<\/text>/)
	})

	test("characters XML can't hold become U+FFFD", () => {
		expect(escapeXml("a\u0000b\u001bc\u007fd\ud800e￿f")).toBe("a�b�c�d�e�f")
		expect(escapeXml("😀 é 中")).toBe("😀 é 中")
	})

	test("bold, italic and dim show; hidden text doesn't", () => {
		const svg = frameToSvg(
			row(
				20,
				{ text: "bold", attributes: TextAttributes.BOLD },
				{ text: "it", attributes: TextAttributes.ITALIC },
				{ text: "dim", attributes: TextAttributes.DIM },
				{ text: "secret", attributes: TextAttributes.HIDDEN },
			),
		)
		expect(svg).toMatch(/font-weight="bold"[^>]*>bold</)
		expect(svg).toMatch(/font-style="italic"[^>]*>it</)
		expect(svg).toMatch(/fill="#808080"[^>]*>dim</)
		expect(svg).not.toContain("secret")
	})
})

describe("colours", () => {
	test("colours left to the terminal: its dark background, light text and the standard 16", () => {
		const svg = frameToSvg(
			row(
				10,
				{ text: "d", fg: RGBA.defaultForeground(), bg: RGBA.defaultBackground() },
				{ text: "r", fg: RGBA.fromIndex(1), bg: RGBA.fromIndex(4) },
				{ text: "w", fg: RGBA.fromIndex(15, "#123456") },
			),
		)
		expect(svg).toMatch(new RegExp(`fill="${terminal.foreground}"[^>]*>d<`))
		expect(svg).toMatch(/fill="#800000"[^>]*>r</)
		expect(svg).toContain('<rect x="10" y="0" width="10" height="20" fill="#000080"/>')
		// A palette the terminal reported doesn't change the picture.
		expect(svg).toMatch(/fill="#ffffff"[^>]*>w</)
		expect(svg).toContain(`fill="${terminal.background}"/>`)
	})

	test("a see-through colour is mixed over the background, and inverse swaps the two", () => {
		const svg = frameToSvg(
			row(
				10,
				{ text: "a", bg: RGBA.fromInts(255, 0, 0, 128) },
				{ text: "b", attributes: TextAttributes.INVERSE },
			),
		)
		expect(svg).toContain('width="10" height="20" fill="#800000"/>')
		expect(svg).toMatch(/fill="#000000"[^>]*>b</)
		expect(svg).toContain('<rect x="10" y="0" width="10" height="20" fill="#ffffff"/>')
	})
})

describe("lines and blocks", () => {
	test("box-drawing characters are rectangles, joined into one per line, with no text", async () => {
		const story = defineConfig({ stories: "*.stories.tsx", size: { width: 6, height: 3 } })
			.meta({ render: () => <box border flexGrow={1} /> })
			.story()
		const { svg, text } = await captureStory(story)
		expect(text).toBe("┌────┐\n│    │\n└────┘\n")
		expect(runs(svg)).toEqual([])
		const lines = [...svg.matchAll(/<rect [^>]*fill="#ffffff"\/>/g)].map(([rect]) => rect)
		// Top, left, right and bottom: each one rectangle from edge to edge of its cells.
		expect(lines).toEqual([
			'<rect x="5" y="10" width="51" height="1" fill="#ffffff"/>',
			'<rect x="5" y="10" width="1" height="41" fill="#ffffff"/>',
			'<rect x="55" y="10" width="1" height="41" fill="#ffffff"/>',
			'<rect x="5" y="50" width="51" height="1" fill="#ffffff"/>',
		])
	})

	test("heavy, double and rounded borders, and blocks, are shapes too", () => {
		const svg = frameToSvg(row(12, { text: "━┃═║╔╝╭╯█▀▌░" }))
		expect(runs(svg)).toEqual([])
		expect(svg).toContain('<path d="M') // the rounded corners
		expect(svg).toContain('<rect x="80" y="0" width="10" height="20" fill="#ffffff"/>') // █
		expect(svg).toContain('<rect x="110" y="0" width="10" height="20" fill="#404040"/>') // ░
	})
})

test("the same screen gives the same bytes", () => {
	const frame = () => row(30, { text: "Same <screen> 中 😀 ─│┼", fg: RGBA.fromIndex(3) })
	expect(frameToSvg(frame())).toBe(frameToSvg(frame()))
})
