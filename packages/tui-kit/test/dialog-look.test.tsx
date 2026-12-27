import { type RGBA, TextAttributes } from "@opentui/core"
import { describe, expect, test } from "bun:test"
import { useState } from "react"
import { getThemeDefinition } from "../src/theme/registry.ts"
import { colors, dialogColors, setActiveTheme } from "../src/theme/colors.ts"
import type { Tone } from "../src/theme/types.ts"
import { corner, frameRows, Page } from "./dialog-page.tsx"
import { cellAt, render, update } from "./render.tsx"

const useTheme = (id: string, tone: Tone) => setActiveTheme(getThemeDefinition(id)!, tone)
useTheme("nord", "dark")

const same = (a: RGBA, b: RGBA) => expect(a.toInts()).toEqual(b.toInts())

describe("the look", () => {
	test("dims the page and puts the title, detail, rules and hints inside the frame", async () => {
		const screen = await render(<Page />)
		expect(screen.captureCharFrame()).toMatchSnapshot()
	})

	test("takes every colour from the theme's dialog tokens, over the page dimmed", async () => {
		const screen = await render(<Page />)
		const frame = screen.captureSpans()
		const dialog = dialogColors()
		const { x, y } = corner(screen)
		const border = cellAt(frame, x, y)
		same(border.fg, dialog.border.base)
		same(border.bg, dialog.background.base)
		const title = cellAt(frame, x + 3, y + 1)
		expect(title.text).toBe("R")
		same(title.fg, dialog.text.base)
		expect(title.attributes & TextAttributes.BOLD).toBe(TextAttributes.BOLD)
		same(cellAt(frame, x + 10, y + 1).fg, dialog.text.muted) // the · between title and detail
		same(cellAt(frame, x + 12, y + 1).fg, dialog.text.base) // the detail
		same(cellAt(frame, x + 3, y + 2).fg, dialog.border.base) // the rule
		same(cellAt(frame, x + 3, y + 3).bg, dialog.background.base)
		same(cellAt(frame, x + 3, y + 5).fg, dialog.text.muted) // the hints
		// The page behind keeps its background, and its text fades towards it.
		const behind = cellAt(frame, 0, 0)
		expect(behind.text).toBe("T")
		same(behind.bg, colors.background.base)
		expect(behind.fg.toInts()).not.toEqual(colors.text.base.toInts())
		const distance = (a: RGBA, b: RGBA) =>
			a.toInts().reduce((sum, value, i) => sum + Math.abs(value - b.toInts()[i]!), 0)
		expect(distance(behind.fg, colors.background.base)).toBeLessThan(
			distance(colors.text.base, colors.background.base),
		)
	})

	test("dims with the dialog's background where a theme leaves the page see-through", async () => {
		useTheme("lucent-orng", "dark")
		try {
			expect(colors.background.base.a).toBe(0)
			const screen = await render(<Page />)
			const behind = cellAt(screen.captureSpans(), 0, 0)
			// The test renderer lays the dim layer over nothing, so it shows the dialog's background at
			// the layer's opacity.
			const dialog = dialogColors().background.base.toInts()
			const shown = behind.bg.toInts()
			for (const channel of [0, 1, 2])
				expect(Math.abs(shown[channel]! - (dialog[channel]! * 150) / 255)).toBeLessThanOrEqual(1)
		} finally {
			useTheme("nord", "dark")
		}
	})

	test("follows a theme change while it is open, in a light tone too", async () => {
		let redraw = () => {}
		const App = () => {
			const [, setCount] = useState(0)
			redraw = () => setCount((count) => count + 1)
			return <Page />
		}
		const screen = await render(<App />)
		const before = dialogColors().border.base
		try {
			await update(screen, () => {
				useTheme("github", "light")
				redraw()
			})
			const { x, y } = corner(screen)
			const frame = screen.captureSpans()
			const dialog = dialogColors()
			expect(dialog.border.base.toInts()).not.toEqual(before.toInts())
			same(cellAt(frame, x, y).fg, dialog.border.base)
			same(cellAt(frame, x + 3, y + 3).bg, dialog.background.base)
			same(cellAt(frame, x + 3, y + 1).fg, dialog.text.base)
		} finally {
			useTheme("nord", "dark")
		}
	})
})

describe("sizes", () => {
	test("on a narrow terminal, shortens the detail to the room the title leaves", async () => {
		const screen = await render(<Page width={26} />, { width: 30, height: 12 })
		const frame = frameRows(screen)
		expect(frame[1]).toBe("│  Rename · notes/2026…  │")
		expect(new Set(frame.map((row) => Bun.stringWidth(row)))).toEqual(new Set([26]))
	})

	test("shortens the title too when even it doesn't fit, and drops the detail", async () => {
		const screen = await render(<Page width={10} />, { width: 12, height: 10 })
		expect(frameRows(screen)[1]).toBe("│  Ren…  │")
	})

	test("on a wide terminal, shows the whole detail, centred", async () => {
		const screen = await render(<Page width={80} />, { width: 120, height: 40 })
		const frame = frameRows(screen)
		expect(frame[1]).toContain("Rename · notes/2026/weekly-review.md")
		expect(new Set(frame.map((row) => Bun.stringWidth(row)))).toEqual(new Set([80]))
		expect(corner(screen)).toEqual({ x: 20, y: 17 })
	})

	test("is exactly as tall as asked, the content taking the extra rows", async () => {
		const screen = await render(<Page height={12} />)
		const frame = frameRows(screen)
		expect(frame).toHaveLength(12)
		expect(frame.at(-2)).toContain("enter rename")
		expect(frame.at(-3)).toContain("────")
	})
})
