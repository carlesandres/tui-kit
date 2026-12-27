import { MouseButtons } from "@opentui/core/testing"
import { describe, expect, test } from "bun:test"
import { getThemeDefinition } from "../src/theme/registry.ts"
import { setActiveTheme } from "../src/theme/colors.ts"
import { corner, frameRows, Page } from "./dialog-page.tsx"
import { render, rows, type Screen, update } from "./render.tsx"

setActiveTheme(getThemeDefinition("nord")!, "dark")

/** Drags the mouse from one cell to another, as a user selecting text does, and returns the text selected. */
const drag = async (screen: Screen, from: [number, number], to: [number, number]) => {
	await update(screen, () =>
		screen.mockMouse.drag(...from, ...to, MouseButtons.LEFT, { delayMs: 0 }),
	)
	const selected = screen.renderer.getSelection()?.getSelectedText() ?? ""
	await update(screen, () => screen.renderer.clearSelection())
	return selected
}

/** The screen row of the title, and the columns from the corner to the last cell of the frame. */
const titleRow = (screen: Screen, titlePosition: "inside" | "border") => {
	const { x, y } = corner(screen)
	return {
		y: titlePosition === "border" ? y : y + 1,
		left: x,
		right: x + frameRows(screen)[0]!.length - 1,
	}
}

for (const titlePosition of ["inside", "border"] as const)
	describe(`with the title ${titlePosition}`, () => {
		test("dragging over the title, the separator, the detail or the spaces around it selects nothing", async () => {
			const screen = await render(<Page titlePosition={titlePosition} />)
			const { y, left, right } = titleRow(screen, titlePosition)
			expect(rows(screen)[y]).toContain("Rename · notes/2026/weekly-review…")
			// Start the drag on every cell of the row, so it begins on each part of the title in turn.
			for (let x = left; x <= right; x++) {
				expect(await drag(screen, [x, y], [right, y])).toBe("")
				expect(await drag(screen, [x, y], [left, y])).toBe("")
			}
		})

		test("text the app passes as content or hints can still be selected", async () => {
			const screen = await render(<Page titlePosition={titlePosition} />)
			const all = rows(screen)
			const content = all.findIndex((row) => row.includes("New name"))
			const hints = all.findIndex((row) => row.includes("enter rename"))
			const start = all[content]!.indexOf("New name")
			expect(await drag(screen, [start, content], [start + 7, content])).toBe("New name")
			const hintsStart = all[hints]!.indexOf("enter rename")
			expect(await drag(screen, [hintsStart, hints], [hintsStart + 11, hints])).toBe("enter rename")
		})

		test("a drag from the content up over the title selects only the content", async () => {
			const screen = await render(<Page titlePosition={titlePosition} />)
			const all = rows(screen)
			const content = all.findIndex((row) => row.includes("New name"))
			const end = all[content]!.indexOf("New name") + 7
			const { y, left } = titleRow(screen, titlePosition)
			expect(await drag(screen, [end, content], [left + 1, y])).toBe("New name")
		})
	})
