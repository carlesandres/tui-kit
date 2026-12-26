import { describe, expect, test } from "bun:test"
import { truncateText } from "../src/text/truncate-text.ts"
import { render } from "./render.tsx"

const graphemes = (text: string) =>
	[...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(
		({ segment }) => segment,
	)

const family = "👨‍👩‍👧"
const flag = "🇪🇸"
const thumb = "👍🏽"
const keycap = "1️⃣"
const heart = "❤️"
const samples = [
	"plain words",
	"日本語のテキスト",
	"한국어 문장",
	`${family}${family}${family}`,
	`go ${flag} ${thumb} ${keycap} ${heart}!`,
	"été café",
	"ﾊﾝｶｸ half-width",
	"mixed 日本 and 👍 here",
]

describe("truncateText", () => {
	test("leaves text that fits as it is", () => {
		expect(truncateText("hello", 5)).toBe("hello")
		expect(truncateText("日本", 4)).toBe("日本")
		expect(truncateText(family, 2)).toBe(family)
	})

	test("ends shortened text with …, without the spaces before it", () => {
		expect(truncateText("hello world", 8)).toBe("hello w…")
		expect(truncateText("hello world", 7)).toBe("hello…")
	})

	test("counts wide characters as two cells, and leaves a cell empty rather than split one", () => {
		expect(truncateText("日本語テキスト", 7)).toBe("日本語…")
		expect(truncateText("日本語テキスト", 6)).toBe("日本…")
		expect(truncateText("한국어 문장", 5)).toBe("한국…")
	})

	test("never splits an emoji made of several code points", () => {
		expect(truncateText(`${family}${family}x`, 4)).toBe(`${family}…`)
		expect(truncateText(`${flag}${flag}${flag}`, 5)).toBe(`${flag}${flag}…`)
		expect(truncateText(`${thumb}${keycap}${heart}`, 4)).toBe(`${thumb}…`)
		expect(truncateText("éééé", 3)).toBe("éé…")
	})

	test("keeps a suffix whole after the …", () => {
		expect(truncateText("Weekly review (part 2)", 15, " (part 2)")).toBe("Weekl… (part 2)")
		expect(truncateText("日本語テキスト", 7, "日")).toBe("日本…日")
	})

	test("leaves only … when even … and the suffix don't fit", () => {
		expect(truncateText("Weekly review (part 2)", 9, " (part 2)")).toBe("…")
	})

	test("at very small widths, gives … or nothing", () => {
		expect(truncateText("hello", 1)).toBe("…")
		expect(truncateText("hello", 2)).toBe("h…")
		expect(truncateText("日本", 1)).toBe("…")
		expect(truncateText("日本", 2)).toBe("…")
		expect(truncateText("日本語", 3)).toBe("日…")
		expect(truncateText(family, 1)).toBe("…")
		expect(truncateText("a", 1)).toBe("a")
		for (const width of [0, -1, Number.NaN]) expect(truncateText("hello", width)).toBe("")
		expect(truncateText("", 3)).toBe("")
	})

	test("never goes past the width, and always keeps whole characters from the start", () => {
		for (const text of samples)
			for (let width = 0; width <= 24; width++) {
				const fitted = truncateText(text, width)
				expect(Bun.stringWidth(fitted), `${text} at ${width}`).toBeLessThanOrEqual(width)
				const kept = fitted.endsWith("…") ? fitted.slice(0, -1) : fitted
				expect(graphemes(text).join("").startsWith(kept), `${text} at ${width}`).toBe(true)
				expect(graphemes(text).slice(0, graphemes(kept).length).join("")).toBe(kept)
			}
	})
})

// truncateText measures with Bun.stringWidth. This checks that it agrees with the cells OpenTUI
// draws, for the characters above and ones where other width libraries disagree (❤, ⚠, ©).
test("Bun.stringWidth agrees with the width OpenTUI draws", async () => {
	const texts = [...new Set([...samples.flatMap(graphemes), "❤", "⚠", "⚠️", "©", "→", "…", "·"])]
	const width = 20
	const screen = await render(
		<box>
			{texts.map((text) => (
				<text key={text} wrapMode="none">{`${text}|`}</text>
			))}
		</box>,
		{ width, height: texts.length },
	)
	const bar = "|".codePointAt(0)!
	const drawn = screen.renderer.currentRenderBuffer.withBuffers(({ char }) =>
		texts.map((_, row) => char.subarray(row * width, (row + 1) * width).indexOf(bar)),
	)
	expect(texts.map((text) => Bun.stringWidth(text))).toEqual(drawn)
})
