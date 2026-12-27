/** Draws React components in OpenTUI's test renderer, and presses keys as a terminal sends them. */
import type { CapturedFrame, CapturedSpan, KeyEvent } from "@opentui/core"
import { testRender } from "@opentui/react/test-utils"
import { afterEach } from "bun:test"
import { act, type ReactNode } from "react"

export type Screen = Awaited<ReturnType<typeof testRender>>

let open: Screen[] = []
afterEach(() => {
	for (const screen of open) act(() => screen.renderer.destroy())
	open = []
})

export const render = async (
	node: ReactNode,
	{ width = 80, height = 24, exitOnCtrlC = false } = {},
): Promise<Screen> => {
	const screen = await testRender(node, { width, height, exitOnCtrlC })
	open.push(screen)
	await act(() => screen.renderOnce())
	return screen
}

/** Runs `change` and draws the screen again, as one React update. */
export const update = async (screen: Screen, change: () => unknown): Promise<void> => {
	await act(async () => {
		await change()
		// The renderer reads the key from its input stream on a later turn of the event loop.
		await Bun.sleep(0)
	})
	await act(() => screen.renderOnce())
}

type Key = Parameters<Screen["mockInput"]["pressKey"]>[0]

export const press = async (screen: Screen, ...keys: Key[]): Promise<void> => {
	for (const key of keys) {
		await update(screen, () => screen.mockInput.pressKey(key))
		// A lone Esc waits for the parser's timeout, or the next key would read as alt+key.
		if (key === "ESCAPE") await update(screen, () => Bun.sleep(60))
	}
}

export const pressCtrl = (screen: Screen, key: string) =>
	update(screen, () => screen.mockInput.pressKey(key, { ctrl: true }))

/** A key as the tests write it down: `ctrl+c`, `escape`, `a`. */
export const keyName = (key: KeyEvent): string => (key.ctrl ? `ctrl+${key.name}` : key.name)

/** The cell at column `x` of row `y`, with its colours. */
export const cellAt = (frame: CapturedFrame, x: number, y: number): CapturedSpan => {
	let column = 0
	for (const span of frame.lines[y]?.spans ?? []) {
		const cells = [...span.text]
		if (x < column + cells.length) return { ...span, text: cells[x - column] ?? "", width: 1 }
		column += cells.length
	}
	throw new Error(`no cell at ${x},${y}`)
}

/** The screen's rows, without trailing spaces. */
export const rows = (screen: Screen): string[] =>
	screen
		.captureCharFrame()
		.split("\n")
		.map((row) => row.trimEnd())
