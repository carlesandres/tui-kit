/**
 * Draws one story in OpenTUI's test renderer, for both `renderStory` and the capture command, so a
 * test draws a story exactly as its picture is drawn. Not exported from the package.
 */
import type { KeyEvent } from "@opentui/core"
import { createTestRenderer, type KeyInput, type TestRendererSetup } from "@opentui/core/testing"
import { act } from "react"
import type {
	KeyModifiers,
	MountedStory,
	MountOptions,
	PlayTools,
	Size,
	Story,
	StoryContext,
} from "./story.ts"

export interface OpenOptions extends MountOptions {
	/** The story's own size when missing. */
	readonly size?: Size
	/** Destroys the renderer when it aborts, even while `setup` or `play` is still running. */
	readonly signal?: AbortSignal
}

export interface OpenedStory extends TestRendererSetup, PlayTools {
	readonly context: StoryContext
	/** Throws the error the story hit while drawing, if nothing has thrown it yet. */
	check(): void
	/** Resolves once the screen has nothing left to draw; rejects if that takes past `deadline`. */
	settle(deadline: number): Promise<void>
	/** Destroys the renderer, then throws an error the story hit that was never thrown. */
	dispose(): Promise<void>
}

/** The background the renderer draws on, where a story sets none. */
export const terminalBackground = "#000000"

/** OpenTUI's key names, as `KeyEvent.name` has them, and what a terminal sends for each. */
const keys: Record<string, KeyInput> = {
	escape: "ESCAPE",
	return: "RETURN",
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
 * Draws `story` filling a test renderer of its size and runs its `play`. It rejects with the story's
 * own error if its setup, drawing or play throws, after destroying the renderer.
 */
export const openStory = async <Props>(
	story: Story<Props>,
	{ size = story.size, signal, ...mountOptions }: OpenOptions = {},
): Promise<OpenedStory> => {
	inTest.IS_REACT_ACT_ENVIRONMENT = true
	const setup = await createTestRenderer({
		...size,
		exitOnCtrlC: false,
		// Nothing from the machine it runs on: no remote-session guess, no environment variables.
		remote: false,
		forwardEnvKeys: [],
		environment: {},
		backgroundColor: terminalBackground,
	})
	let mounted: MountedStory | undefined
	// Errors already thrown to the caller, which `check` and `dispose` never throw again.
	const thrown = new Set<unknown>()
	const pending = (): { error: unknown } | undefined => {
		try {
			mounted?.check()
		} catch (error) {
			if (!thrown.has(error)) return { error }
		}
		return undefined
	}
	const check = () => {
		const failure = pending()
		if (!failure) return
		thrown.add(failure.error)
		throw failure.error
	}

	let disposed = false
	const destroy = async () => {
		if (disposed) return
		disposed = true
		try {
			await act(async () => mounted?.unmount())
		} finally {
			await setup.dispose()
		}
	}
	// A story stopped in the middle of its setup or play: it is unmounted at once, without waiting,
	// and nothing more is reported for it.
	signal?.addEventListener(
		"abort",
		() => {
			if (disposed) return
			disposed = true
			try {
				act(() => mounted?.unmount())
			} catch {}
			void setup.dispose().catch(() => {})
		},
		{ once: true },
	)
	const dispose = async () => {
		await destroy()
		check()
	}
	const draw = async () => {
		await act(() => setup.renderOnce())
		check()
	}

	const press = async (key: string, modifiers?: KeyModifiers) => {
		const input = keys[key] ?? ([...key].length === 1 ? key : undefined)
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

	const { renderer } = setup
	const idle = () => {
		const { isRunning, isRendering, hasScheduledRender } = renderer.getSchedulerState()
		return !isRunning && !isRendering && !hasScheduledRender
	}
	// Waits for OpenTUI's own signal that nothing is left to draw, and for React to finish what that
	// drawing started, until both are done. The timer only bounds the wait: it never ends it early.
	const settle = async (deadline: number) => {
		for (check(); !idle(); check()) {
			const left = deadline - performance.now()
			if (left <= 0) throw new Error("tuibook: the screen never stopped changing")
			let timer: ReturnType<typeof setTimeout> | undefined
			await act(async () => {
				await Promise.race([
					renderer.idle(),
					new Promise((resolve) => {
						timer = setTimeout(resolve, left)
					}),
				])
			})
			clearTimeout(timer)
		}
	}

	try {
		signal?.throwIfAborted()
		mounted = await act(() => story.mount(renderer, mountOptions))
		if (signal?.aborted) {
			// Stopped while `setup` ran: take down what it went on to draw.
			act(() => mounted?.unmount())
			throw signal.reason
		}
		await draw()
		await mounted.play({ press, type, text })
	} catch (error) {
		// The story's own error is the one to report, whatever destroying the renderer throws.
		await destroy().catch(() => {})
		throw error
	}
	return {
		...setup,
		context: mounted.context,
		check,
		settle,
		press,
		type,
		text,
		dispose,
		[Symbol.asyncDispose]: dispose,
	}
}
