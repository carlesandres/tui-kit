import { describe, expect, test } from "bun:test"
import { getThemeDefinition } from "../src/theme/registry.ts"
import { colors, dialogColors, setActiveTheme } from "../src/theme/colors.ts"
import { corner, frameRows, TestDialog, type TestDialogProps } from "./dialog-page.tsx"
import { render, rows, type Screen, update } from "./render.tsx"

setActiveTheme(getThemeDefinition("nord")!, "dark")

const lines = (count: number) =>
	Array.from({ length: count }, (_, at) => (
		<text key={at} fg={dialogColors().text.base} wrapMode="none">{`Line ${at + 1}`}</text>
	))

/** A screen with a one-row header and footer, each with a line between it and the page. */
const Framed = (props: TestDialogProps & { readonly count: number }) => {
	const { count, ...dialog } = props
	return (
		<box width="100%" height="100%" flexDirection="column" backgroundColor={colors.background.base}>
			<text fg={colors.text.base}>Header</text>
			<box border={["bottom"]} borderStyle="single" borderColor={colors.border.base} height={1} />
			<box flexGrow={1} />
			<box border={["top"]} borderStyle="single" borderColor={colors.border.base} height={1} />
			<text fg={colors.text.base}>Footer</text>
			<TestDialog {...dialog}>{lines(count)}</TestDialog>
		</box>
	)
}

/** The rows the frame takes, top border and bottom border included. */
const span = (screen: Screen) => {
	const top = corner(screen).y
	return { top, bottom: top + frameRows(screen).length - 1 }
}

const SIZES = [
	[40, 14],
	[80, 24],
	[200, 60],
] as const

describe("the height limit", () => {
	for (const titlePosition of ["inside", "border"] as const)
		for (const [width, height] of SIZES) {
			test(`${width}x${height}, title ${titlePosition}: long content is cut, title and hints stay`, async () => {
				const screen = await render(
					<Framed count={100} titlePosition={titlePosition} width={Math.min(40, width - 4)} />,
					{ width, height },
				)
				const frame = frameRows(screen)
				const { top, bottom } = span(screen)
				// Two free rows between the terminal's edges and the frame, so no border sits on the
				// header's line (row 1) or the footer's (the second to last).
				expect(top).toBe(2)
				expect(bottom).toBe(height - 3)
				expect(frame.join("\n")).toContain("Rename")
				expect(frame.at(-2)).toContain("enter rename")
				const firstContent = titlePosition === "inside" ? 3 : 1
				expect(frame[firstContent]).toContain("Line 1 ")
				const shown = frame.filter((row) => row.includes("Line ")).length
				expect(shown).toBe(height - 4 - (titlePosition === "inside" ? 6 : 4))
				expect(frame.join("\n")).not.toContain(`Line ${shown + 1} `)
			})

			test(`${width}x${height}, title ${titlePosition}: short content keeps its own height`, async () => {
				const screen = await render(
					<Framed count={3} titlePosition={titlePosition} width={Math.min(40, width - 4)} />,
					{ width, height },
				)
				expect(frameRows(screen)).toHaveLength(3 + (titlePosition === "inside" ? 6 : 4))
				const { top, bottom } = span(screen)
				expect(top).toBeGreaterThanOrEqual(2)
				expect(bottom).toBeLessThanOrEqual(height - 3)
			})
		}

	test("applies to a height the app asks for, and leaves a smaller one as asked", async () => {
		const tall = await render(<Framed count={3} height={50} />)
		expect(span(tall)).toEqual({ top: 2, bottom: 21 })
		const small = await render(<Framed count={3} height={12} />)
		expect(frameRows(small)).toHaveLength(12)
	})

	test("the app can change the margin", async () => {
		const none = await render(<Framed count={100} marginY={0} />)
		expect(span(none)).toEqual({ top: 0, bottom: 23 })
		const four = await render(<Framed count={100} marginY={4} />)
		expect(span(four)).toEqual({ top: 4, bottom: 19 })
	})

	test("follows a live resize while open", async () => {
		const screen = await render(<Framed count={100} />)
		expect(span(screen)).toEqual({ top: 2, bottom: 21 })
		await update(screen, () => screen.resize(80, 14))
		expect(span(screen)).toEqual({ top: 2, bottom: 11 })
		expect(frameRows(screen).at(-2)).toContain("enter rename")
		await update(screen, () => screen.resize(80, 40))
		expect(span(screen)).toEqual({ top: 2, bottom: 37 })
		await update(screen, () => screen.resize(80, 24))
		expect(span(screen)).toEqual({ top: 2, bottom: 21 })
	})

	test("short content stays as tall as it is through a resize", async () => {
		const screen = await render(<Framed count={3} />)
		await update(screen, () => screen.resize(60, 16))
		expect(frameRows(screen)).toHaveLength(9)
		expect(rows(screen).join("\n")).toContain("Line 3")
	})
})

describe("a very short terminal", () => {
	test("the margin gives way before the title, the hints or the first row of content", async () => {
		for (const height of [7, 8, 10]) {
			const screen = await render(<Framed count={100} width={30} />, { width: 40, height })
			const frame = frameRows(screen)
			expect(frame).toHaveLength(7)
			expect(frame[1]).toContain("Rename")
			expect(frame[3]).toContain("Line 1 ")
			expect(frame[5]).toContain("enter rename")
			const { top, bottom } = span(screen)
			expect(top).toBeGreaterThanOrEqual(0)
			expect(bottom).toBeLessThan(height)
		}
	})

	test("with the title in the border, it needs two rows fewer", async () => {
		for (const height of [5, 6, 8]) {
			const screen = await render(<Framed count={100} width={30} titlePosition="border" />, {
				width: 40,
				height,
			})
			const frame = frameRows(screen)
			expect(frame).toHaveLength(5)
			expect(frame[0]).toContain("Rename")
			expect(frame[1]).toContain("Line 1 ")
			expect(frame[3]).toContain("enter rename")
		}
	})
})

test("a snapshot of long content under a header and a footer, at 80x24", async () => {
	const screen = await render(<Framed count={100} />)
	expect(screen.captureCharFrame()).toMatchSnapshot()
})
