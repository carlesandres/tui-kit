import { type RGBA, TextAttributes } from "@opentui/core"
import { describe, expect, test } from "bun:test"
import { getThemeDefinition } from "../src/theme/registry.ts"
import { dialogColors, setActiveTheme } from "../src/theme/colors.ts"
import { corner, frameRows, Page } from "./dialog-page.tsx"
import { cellAt, render } from "./render.tsx"

setActiveTheme(getThemeDefinition("nord")!, "dark")

const same = (a: RGBA, b: RGBA) => expect(a.toInts()).toEqual(b.toInts())
const widths = (frame: string[]) => new Set(frame.map((row) => Bun.stringWidth(row)))

describe("the title in the top border", () => {
	test("sets the title and detail into the border, with no title row or rule under it", async () => {
		const screen = await render(<Page titlePosition="border" />)
		expect(screen.captureCharFrame()).toMatchSnapshot()
		expect(frameRows(screen)).toEqual([
			"┌─ Rename · notes/2026/weekly-review… ─┐",
			"│  New name                            │",
			"│  ──────────────────────────────────  │",
			"│  enter rename  esc cancel            │",
			"└──────────────────────────────────────┘",
		])
	})

	test("draws the title as inside the frame: bold, then a muted ·, on the dialog's background", async () => {
		const screen = await render(<Page titlePosition="border" />)
		const frame = screen.captureSpans()
		const dialog = dialogColors()
		const { x, y } = corner(screen)
		same(cellAt(frame, x + 1, y).fg, dialog.border.base) // the ─ before the title
		const space = cellAt(frame, x + 2, y)
		expect(space.text).toBe(" ")
		same(space.bg, dialog.background.base)
		const title = cellAt(frame, x + 3, y)
		expect(title.text).toBe("R")
		same(title.fg, dialog.text.base)
		expect(title.attributes & TextAttributes.BOLD).toBe(TextAttributes.BOLD)
		same(cellAt(frame, x + 10, y).fg, dialog.text.muted) // the ·
		const detail = cellAt(frame, x + 12, y)
		same(detail.fg, dialog.text.base)
		expect(detail.attributes & TextAttributes.BOLD).toBe(0)
	})

	test("on a narrow terminal, shortens the detail, then the title, inside the corners", async () => {
		const narrow = await render(<Page titlePosition="border" width={26} />, {
			width: 30,
			height: 12,
		})
		expect(frameRows(narrow)[0]).toBe("┌─ Rename · notes/2026… ─┐")
		expect(widths(frameRows(narrow))).toEqual(new Set([26]))
		const tiny = await render(<Page titlePosition="border" width={10} />, { width: 12, height: 10 })
		expect(frameRows(tiny)[0]).toBe("┌─ Ren… ─┐")
	})

	test("on a wide terminal, shows the whole detail", async () => {
		const screen = await render(<Page titlePosition="border" width={80} />, {
			width: 200,
			height: 60,
		})
		const frame = frameRows(screen)
		expect(frame[0]).toStartWith("┌─ Rename · notes/2026/weekly-review.md ─")
		expect(frame[0]).toEndWith("──┐")
		expect(widths(frame)).toEqual(new Set([80]))
	})

	test("with no room for any title, leaves the border whole", async () => {
		const screen = await render(<Page titlePosition="border" width={6} />, {
			width: 10,
			height: 10,
		})
		expect(frameRows(screen)[0]).toBe("┌────┐")
	})
})

describe("wide characters in the title and detail", () => {
	// Two cells each, so at some widths a character would cross the edge if it weren't dropped.
	const title = "週の振り返り"
	const detail = "メモ/2026/日本語のノート.md"
	for (const titlePosition of ["inside", "border"] as const)
		test(`never run past the corners, with the title ${titlePosition}`, async () => {
			for (let width = 7; width <= 48; width++) {
				const screen = await render(
					<Page title={title} detail={detail} titlePosition={titlePosition} width={width} />,
					{ width: 50, height: 16 },
				)
				const frame = frameRows(screen)
				expect(widths(frame)).toEqual(new Set([width]))
				const titleRow = titlePosition === "border" ? frame[0]! : frame[1]!
				if (titlePosition === "border") {
					expect(titleRow).toStartWith("┌─")
					expect(titleRow).toEndWith("─┐")
				} else expect(titleRow).toEndWith("  │")
				expect(titleRow).toContain(width >= 9 ? "週" : "")
			}
		})
})

describe("hints aligned to the right", () => {
	test("end at the content's right edge, with the title inside or in the border", async () => {
		const inside = await render(<Page hintsAlignment="right" />)
		expect(frameRows(inside).at(-2)).toBe("│            enter rename  esc cancel  │")
		const border = await render(<Page hintsAlignment="right" titlePosition="border" />)
		expect(frameRows(border).at(-2)).toBe("│            enter rename  esc cancel  │")
	})

	test("stay on the left by default", async () => {
		const screen = await render(<Page />)
		expect(frameRows(screen).at(-2)).toBe("│  enter rename  esc cancel            │")
	})

	test("at narrow and wide sizes", async () => {
		const narrow = await render(<Page hintsAlignment="right" width={30} />, {
			width: 40,
			height: 14,
		})
		expect(frameRows(narrow).at(-2)).toBe("│  enter rename  esc cancel  │")
		const wide = await render(<Page hintsAlignment="right" width={80} />, {
			width: 200,
			height: 60,
		})
		expect(frameRows(wide).at(-2)).toEndWith("enter rename  esc cancel  │")
		expect(frameRows(wide).at(-2)).toStartWith(`│${" ".repeat(50)}`)
	})
})
