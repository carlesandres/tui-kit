/** @jsxImportSource @opentui/react */
import { createTestRenderer } from "@opentui/core/testing"
import { useKeyboard, useRenderer } from "@opentui/react"
import { afterEach, describe, expect, spyOn, test } from "bun:test"
import { act, useEffect, useState } from "react"
import { type Decorator, defineConfig } from "../src/react.tsx"
import { nameFromExport, storyId, titleFromFile } from "../src/story.ts"
import { renderStory } from "../src/testing.ts"

interface GreetingProps {
	readonly name: string
	readonly tone: "plain" | "loud"
	readonly options?: { readonly mark?: string; readonly times?: number }
}

const Greeting = ({ name, tone, options = {} }: GreetingProps) => (
	<text>
		{`${tone === "loud" ? "HELLO" : "Hello"} ${name}${options.mark ?? ""}`.repeat(
			options.times ?? 1,
		)}
	</text>
)

/** Shows the name of every key it gets, in order. */
const Keys = () => {
	const [names, setNames] = useState<string[]>([])
	useKeyboard((key) =>
		setNames((before) => [
			...before,
			`${key.meta ? "meta+" : ""}${key.ctrl ? "ctrl+" : ""}${key.name}`,
		]),
	)
	return <text>{`keys: ${names.join(" ")}`}</text>
}

// React logs the errors a story's catcher catches; these tests throw them on purpose.
let quiet: ReturnType<typeof spyOn> | undefined
const silence = () => {
	quiet = spyOn(console, "error").mockImplementation(() => {})
}
afterEach(() => quiet?.mockRestore())

describe("names", () => {
	test("a title comes from the file name, a name from the export's", () => {
		expect(titleFromFile("src/dialog/dialog.stories.tsx")).toBe("Dialog")
		expect(titleFromFile("C:\\app\\shortcut-hints.stories.tsx")).toBe("Shortcut Hints")
		expect(titleFromFile("textInput.tsx")).toBe("Text Input")
		expect(nameFromExport("TitleInBorder")).toBe("Title In Border")
		expect(nameFromExport("HTTPError2")).toBe("HTTP Error2")
		expect(storyId("Dialog", "Title In Border")).toBe("dialog--title-in-border")
	})

	test("a tool that loads the file gives the story its file and export name", async () => {
		const meta = defineConfig({ stories: "*.stories.tsx" }).meta({ component: Keys })
		const story = meta.story()
		// A tool that mounts a story itself tells React that it runs in a test, as renderStory does.
		;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
		const setup = await createTestRenderer({ width: 20, height: 3 })
		const mounted = await act(() =>
			story.mount(setup.renderer, { file: "/app/dialog.stories.tsx", exportName: "TitleInBorder" }),
		)
		expect(mounted.context).toMatchObject({
			id: "dialog--title-in-border",
			title: "Dialog",
			name: "Title In Border",
		})
		await act(async () => mounted.unmount())
		await setup.dispose()
	})

	test("a test that only has the story gets placeholder names, and the story's own win", async () => {
		const config = defineConfig({ stories: "*.stories.tsx" })
		{
			await using screen = await renderStory(config.meta({ component: Keys }).story())
			expect(screen.context).toMatchObject({
				id: "untitled--unnamed",
				title: "Untitled",
				name: "Unnamed",
			})
		}
		const named = config.meta({ component: Keys, title: "Key List" }).story({ name: "Empty" })
		await using screen = await renderStory(named)
		expect(screen.context.id).toBe("key-list--empty")
	})
})

describe("the closest value wins", () => {
	const config = defineConfig({
		stories: "*.stories.tsx",
		themes: ["dark", "light", "high"],
		size: { width: 60, height: 10 },
	})

	test("args merge one level deep: the story's replace the file's, nested objects whole", async () => {
		const meta = config.meta({
			component: Greeting,
			args: { name: "Ada", options: { mark: "!", times: 2 } },
		})
		const story = meta.story({ args: { tone: "loud", options: { mark: "?" } } })
		expect(story.args).toEqual({ name: "Ada", tone: "loud", options: { mark: "?" } })
		await using screen = await renderStory(story)
		expect(screen.text().split("\n")[0]).toBe("HELLO Ada?")
	})

	test("size: the test's, then the story's, then the file's, then the config's, then 80 by 24", async () => {
		const sized = (width: number) => ({ width, height: 5 })
		const meta = config.meta({ component: Keys })
		const withFile = config.meta({ component: Keys, size: sized(50) })
		expect(meta.story().size).toEqual({ width: 60, height: 10 })
		expect(withFile.story().size).toEqual(sized(50))
		expect(withFile.story({ size: sized(40) }).size).toEqual(sized(40))
		const bare = defineConfig({ stories: "*.stories.tsx" }).meta({ component: Keys }).story()
		expect(bare.size).toEqual({ width: 80, height: 24 })

		await using screen = await renderStory(withFile.story({ size: sized(40) }), { size: sized(30) })
		expect(screen.context.size).toEqual(sized(30))
		expect(screen.renderer.width).toBe(30)
		expect(screen.text().split("\n")).toHaveLength(5)
	})

	test("theme: the test's, then the story's, then the file's, then the config's first", async () => {
		const meta = config.meta({ component: Keys })
		const withFile = config.meta({ component: Keys, theme: "light" })
		const themeOf = async (...args: Parameters<typeof renderStory>) => {
			await using screen = await renderStory(...args)
			return screen.context.theme
		}
		expect(await themeOf(meta.story())).toBe("dark")
		expect(await themeOf(withFile.story())).toBe("light")
		expect(await themeOf(withFile.story({ theme: "high" }))).toBe("high")
		expect(await themeOf(withFile.story({ theme: "high" }), { theme: "dark" })).toBe("dark")
	})

	test("a theme the config doesn't list fails, and with no themes it is undefined", async () => {
		const story = config.meta({ component: Keys }).story()
		await expect(renderStory(story, { theme: "dakr" })).rejects.toThrow(
			'no theme "dakr" in the config, which lists "dark", "light", "high"',
		)
		const none = defineConfig({ stories: "*.stories.tsx" }).meta({ component: Keys })
		{
			await using screen = await renderStory(none.story())
			expect(screen.context.theme).toBeUndefined()
		}
		await expect(renderStory(none.story({ theme: "dark" }))).rejects.toThrow("which lists none")
	})

	test("render: the story's, then the file's, then the component", async () => {
		const meta = config.meta({
			component: Greeting,
			args: { name: "Ada", tone: "plain" },
			render: ({ name }) => <text>{`file ${name}`}</text>,
		})
		const first = async (story: Parameters<typeof renderStory>[0]) => {
			await using screen = await renderStory(story)
			return screen.text().split("\n")[0]
		}
		expect(await first(meta.story())).toBe("file Ada")
		expect(
			await first(
				meta.story({
					render: ({ name }, { name: story }) => <text>{`${story} ${name}`}</text>,
					name: "Mine",
				}),
			),
		).toBe("Mine Ada")
		expect(
			await first(
				config.meta({ component: Greeting, args: { name: "Ada", tone: "plain" } }).story(),
			),
		).toBe("Hello Ada")
	})

	test("description: the story's, then the file's", () => {
		const meta = config.meta({ component: Keys, description: "The file." })
		expect(meta.story().description).toBe("The file.")
		expect(meta.story({ description: "The story." }).description).toBe("The story.")
		expect(config.meta({ component: Keys }).story().description).toBeUndefined()
	})
})

test("decorators nest: the config's outermost, the story's next to it, the first in a list innermost", async () => {
	const order: string[] = []
	const label =
		(name: string): Decorator =>
		(Story) => {
			order.push(name)
			return (
				<box flexDirection="row">
					<text>{`${name}>`}</text>
					<Story />
				</box>
			)
		}
	const config = defineConfig({ stories: "*.stories.tsx", decorators: [label("c1"), label("c2")] })
	const meta = config.meta({ component: Keys, decorators: [label("m1"), label("m2")] })
	await using screen = await renderStory(meta.story({ decorators: [label("s1"), label("s2")] }))
	expect(order).toEqual(["c2", "c1", "m2", "m1", "s2", "s1"])
	expect(screen.text().split("\n")[0]).toBe("c2>c1>m2>m1>s2>s1>keys:")
})

test("a decorator is drawn as a component: it can use hooks and gets the story's context", async () => {
	const Counting: Decorator = (Story, { theme, name }) => {
		const [count, setCount] = useState(0)
		useEffect(() => setCount(1), [])
		return (
			<box>
				<text>{`${name} in ${theme} drawn ${count}`}</text>
				<Story />
			</box>
		)
	}
	const config = defineConfig({ stories: "*.stories.tsx", themes: ["dark"] })
	const story = config.meta({ component: Keys }).story({ name: "Counted", decorators: [Counting] })
	await using screen = await renderStory(story)
	expect(screen.text().split("\n").slice(0, 2)).toEqual(["Counted in dark drawn 1", "keys:"])
})

test("setup runs before each story is drawn, and is awaited", async () => {
	const order: string[] = []
	const config = defineConfig({
		stories: "*.stories.tsx",
		themes: ["dark"],
		setup: async ({ id, theme }) => {
			// A setup that takes a while, such as one that loads a theme file.
			await new Promise((resolve) => setTimeout(resolve, 20))
			order.push(`setup ${id} ${theme}`)
		},
		decorators: [
			(Story) => {
				order.push("decorator")
				return <Story />
			},
		],
	})
	const Shown = () => {
		order.push("story")
		return <text>shown</text>
	}
	const story = config.meta({ component: Shown, title: "Set" }).story({ name: "Up" })
	{
		await using _ = await renderStory(story)
	}
	await using _again = await renderStory(story)
	expect(order).toEqual([
		"setup set--up dark",
		"decorator",
		"story",
		"setup set--up dark",
		"decorator",
		"story",
	])
})

test("the story fills the terminal, with no padding", async () => {
	const config = defineConfig({ stories: "*.stories.tsx", size: { width: 20, height: 4 } })
	const story = config.meta({ render: () => <box border flexGrow={1} /> }).story()
	await using screen = await renderStory(story)
	const side = `│${" ".repeat(18)}│`
	expect(screen.text().split("\n")).toEqual([
		`┌${"─".repeat(18)}┐`,
		side,
		side,
		`└${"─".repeat(18)}┘`,
	])
})

describe("an error inside a story rejects renderStory with that error", () => {
	const config = defineConfig({ stories: "*.stories.tsx" })

	test("in setup", async () => {
		const error = new Error("setup broke")
		const broken = defineConfig({
			stories: "*.stories.tsx",
			setup: () => {
				throw error
			},
		})
		await expect(renderStory(broken.meta({ component: Keys }).story())).rejects.toBe(error)
	})

	test("while drawing, instead of OpenTUI's red text", async () => {
		silence()
		const error = new Error("drawing broke")
		const Broken = () => {
			throw error
		}
		await expect(renderStory(config.meta({ component: Broken }).story())).rejects.toBe(error)
	})

	test("in a decorator's effect", async () => {
		silence()
		const error = new Error("effect broke")
		const Failing: Decorator = (Story) => {
			useEffect(() => {
				throw error
			}, [])
			return <Story />
		}
		await expect(
			renderStory(config.meta({ component: Keys }).story({ decorators: [Failing] })),
		).rejects.toBe(error)
	})

	test("in play", async () => {
		const error = new Error("play broke")
		const story = config.meta({ component: Keys }).story({
			play: async () => {
				throw error
			},
		})
		await expect(renderStory(story)).rejects.toBe(error)
	})

	test("while drawing a key that play pressed", async () => {
		silence()
		const error = new Error("key broke")
		const BreaksOnKey = () => {
			const [pressed, setPressed] = useState(false)
			useKeyboard(() => setPressed(true))
			if (pressed) throw error
			return <text>waiting</text>
		}
		let after = false
		const story = config.meta({ component: BreaksOnKey }).story({
			play: async ({ press }) => {
				await press("x")
				after = true
			},
		})
		await expect(renderStory(story)).rejects.toBe(error)
		expect(after).toBe(false)
	})

	test("and the renderer is destroyed", async () => {
		let renderer: ReturnType<typeof useRenderer> | undefined
		const Grabs = () => {
			renderer = useRenderer()
			return <text>grabbed</text>
		}
		const story = config.meta({ component: Grabs }).story({
			play: async () => {
				throw new Error("play broke")
			},
		})
		await expect(renderStory(story)).rejects.toThrow("play broke")
		expect(renderer?.isDestroyed).toBe(true)
	})
})

describe("an error a story hits after it was drawn", () => {
	const config = defineConfig({ stories: "*.stories.tsx" })

	/** A story that breaks when `breakLater` is called, from a timer, outside React. */
	const breaksLater = (error: Error) => {
		const broke = Promise.withResolvers<void>()
		let later = () => {}
		const BreaksLater = () => {
			const [broken, setBroken] = useState(false)
			useEffect(() => {
				later = () => setBroken(true)
			}, [])
			if (broken) {
				broke.resolve()
				throw error
			}
			return <text>fine so far</text>
		}
		return {
			story: config.meta({ component: BreaksLater }).story(),
			breakLater: async () => {
				setTimeout(() => later(), 0)
				// React draws it, and the catcher catches it, in the task that resolves this.
				await broke.promise
			},
		}
	}

	test("is thrown by dispose, which still destroys the renderer", async () => {
		silence()
		const error = new Error("timer broke")
		const { story, breakLater } = breaksLater(error)
		const screen = await renderStory(story)
		expect(screen.text().split("\n")[0]).toBe("fine so far")
		await breakLater()
		await expect(screen.dispose()).rejects.toBe(error)
		expect(screen.renderer.isDestroyed).toBe(true)
	})

	test("is thrown by the next press instead, and then not again by dispose", async () => {
		silence()
		const error = new Error("timer broke")
		const { story, breakLater } = breaksLater(error)
		const screen = await renderStory(story)
		await breakLater()
		await expect(screen.press("a")).rejects.toBe(error)
		await screen.dispose()
		expect(screen.renderer.isDestroyed).toBe(true)
	})

	test("dispose doesn't throw again an error a press already threw", async () => {
		silence()
		const error = new Error("key broke")
		const BreaksOnKey = () => {
			const [pressed, setPressed] = useState(false)
			useKeyboard(() => setPressed(true))
			if (pressed) throw error
			return <text>waiting</text>
		}
		const screen = await renderStory(config.meta({ component: BreaksOnKey }).story())
		await expect(screen.press("x")).rejects.toBe(error)
		await screen.dispose()
	})

	test("with await using, a failing test keeps its own error beside the story's", async () => {
		silence()
		const storyError = new Error("timer broke")
		const testError = new Error("the test's own expectation")
		const { story, breakLater } = breaksLater(storyError)
		const run = async () => {
			await using _screen = await renderStory(story)
			await breakLater()
			throw testError
		}
		const thrown = await run().catch((error: unknown) => error)
		// JavaScript keeps both: the error from dispose, and the test's own as `suppressed`.
		expect(thrown).toBeInstanceOf(SuppressedError)
		expect((thrown as SuppressedError).error).toBe(storyError)
		expect((thrown as SuppressedError).suppressed).toBe(testError)
	})
})

describe("press, type and text", () => {
	const config = defineConfig({ stories: "*.stories.tsx", size: { width: 40, height: 3 } })

	test("press sends Esc alone, so the next key is not read as alt+key", async () => {
		await using screen = await renderStory(config.meta({ component: Keys }).story())
		await screen.press("escape")
		expect(screen.text().split("\n")[0]).toBe("keys: escape")
		await screen.press("a")
		await screen.press("down")
		await screen.press("c", { ctrl: true })
		expect(screen.text().split("\n")[0]).toBe("keys: escape a down ctrl+c")
	})

	test("play can press keys, type text and read the screen", async () => {
		const Field = () => {
			const [value, setValue] = useState("")
			return (
				<box>
					<input focused value={value} onInput={setValue} />
					<text>{`typed: ${value}`}</text>
				</box>
			)
		}
		const seen: string[] = []
		const story = config.meta({ component: Field }).story({
			play: async ({ type, press, text }) => {
				await type("hi there")
				await press("backspace")
				seen.push(text().split("\n")[1] ?? "")
			},
		})
		await using screen = await renderStory(story)
		expect(seen).toEqual(["typed: hi ther"])
		await screen.type("e")
		expect(screen.text().split("\n")[1]).toBe("typed: hi there")
	})

	test("press refuses a key name OpenTUI doesn't have", async () => {
		await using screen = await renderStory(config.meta({ component: Keys }).story())
		await expect(screen.press("esc")).rejects.toThrow('press() has no key named "esc"')
		await expect(screen.press("enter")).rejects.toThrow('press() has no key named "enter"')
	})

	test("type sends a character made of two UTF-16 units as one key", async () => {
		await using screen = await renderStory(config.meta({ component: Keys }).story())
		await screen.type("é😀")
		expect(screen.text().split("\n")[0]).toBe("keys: é 😀")
	})

	test("renderStory returns OpenTUI's test tools, and await using destroys the renderer", async () => {
		let renderer: Awaited<ReturnType<typeof renderStory>>["renderer"] | undefined
		{
			await using screen = await renderStory(config.meta({ component: Keys }).story())
			renderer = screen.renderer
			expect(screen.captureSpans().cols).toBe(40)
			expect(await screen.waitForFrame((frame) => frame.startsWith("keys:"))).toContain("keys:")
			expect(renderer.isDestroyed).toBe(false)
		}
		expect(renderer.isDestroyed).toBe(true)
	})
})
