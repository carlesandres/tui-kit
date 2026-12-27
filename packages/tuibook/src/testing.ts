/**
 * `tuibook/testing`: draws a story inside `bun test`, in OpenTUI's test renderer.
 *
 *   await using screen = await renderStory(TitleInBorder, { theme: "dark" })
 *   await screen.press("escape")
 *   expect(screen.text()).not.toContain("Rename")
 */
import type { KeyEvent } from "@opentui/core"
import { createTestRenderer, type KeyInput, type TestRendererSetup } from "@opentui/core/testing"
import { act } from "react"
import type { KeyModifiers, MountedStory, PlayTools, Size, Story, StoryContext } from "./story.ts"

export type { KeyModifiers, PlayTools, Size, Story, StoryContext } from "./story.ts"

export interface RenderStoryOptions {
	/** One of the config's themes; the story's own when missing. */
	readonly theme?: string
	/** The story's own size when missing. */
	readonly size?: Size
}

/** OpenTUI's test tools for the drawn story, plus `press`, `type` and `text`. */
export interface RenderedStory extends TestRendererSetup, PlayTools {
	/** What the story was drawn with: its id, title, name, theme and size. */
	readonly context: StoryContext
}

/** OpenTUI's key names, as `KeyEvent.name` has them, and what a terminal sends for each. */
const keys: Record<string, KeyInput> = {
	escape: "ESCAPE",
	return: "RETURN",
	enter: "RETURN",
	tab: "TAB",
	backspace: "BACKSPACE",
	delete: "DELETE",
	home: "HOME",
	end: "END",
	up: "ARROW_UP",
	down: "ARROW_DOWN",
	left: "ARROW_LEFT",
	right: "ARROW_RIGHT",
	pageup: "\u001b[5~",
	pagedown: "\u001b[6~",
	space: " ",
	...Object.fromEntries(
		Array.from({ length: 12 }, (_, n) => [`f${n + 1}`, `F${n + 1}` as KeyInput]),
	),
}

/** A key that doesn't reach the screen within this time fails `press`, instead of the whole test. */
const keyTimeoutMs = 1000

// React's act() works only when told that it runs in a test, as OpenTUI's own testRender does.
const inTest = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

/**
 * Draws `story` filling an OpenTUI test renderer of its size, runs its `play`, and resolves once the
 * screen has settled. It rejects with the story's own error if its setup, drawing or play throws.
 */
export const renderStory = async <Props>(
	story: Story<Props>,
	{ theme, size = story.size }: RenderStoryOptions = {},
): Promise<RenderedStory> => {
	inTest.IS_REACT_ACT_ENVIRONMENT = true
	const setup = await createTestRenderer({ ...size, exitOnCtrlC: false })
	let mounted: MountedStory | undefined
	const dispose = async () => {
		await act(async () => mounted?.unmount())
		await setup.dispose()
	}
	const draw = async () => {
		await act(() => setup.renderOnce())
		mounted?.check()
	}

	const press = async (key: string, modifiers?: KeyModifiers) => {
		const input = keys[key] ?? (key.length === 1 ? key : undefined)
		if (input === undefined) throw new Error(`tuibook: press() has no key named "${key}"`)
		const { keyInput } = setup.renderer
		let listener: ((event: KeyEvent) => void) | undefined
		let timer: ReturnType<typeof setTimeout> | undefined
		// The key arrives once OpenTUI has parsed it: a lone Esc only after the parser's timeout.
		const arrived = new Promise<void>((resolve, reject) => {
			listener = () => resolve()
			timer = setTimeout(
				() => reject(new Error(`tuibook: the key "${key}" never reached the screen`)),
				keyTimeoutMs,
			)
			keyInput.prependOnceListener("keypress", listener)
		})
		try {
			await act(async () => {
				setup.mockInput.pressKey(input, modifiers)
				await arrived
			})
		} finally {
			clearTimeout(timer)
			if (listener) keyInput.off("keypress", listener)
		}
		await draw()
	}
	const type = async (text: string) => {
		for (const character of text) await press(character === "\n" ? "return" : character)
	}
	const text = () =>
		setup
			.captureCharFrame()
			.replace(/\n$/, "")
			.split("\n")
			.map((row) => row.trimEnd())
			.join("\n")

	try {
		mounted = await act(() => story.mount(setup.renderer, theme === undefined ? {} : { theme }))
		await draw()
		await mounted.play({ press, type, text })
	} catch (error) {
		await dispose()
		throw error
	}
	return {
		...setup,
		context: mounted.context,
		press,
		type,
		text,
		dispose,
		[Symbol.asyncDispose]: dispose,
	}
}
