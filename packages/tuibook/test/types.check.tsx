/** @jsxImportSource @opentui/react */
/**
 * Type tests: `bun run typecheck` checks this file, and each `@ts-expect-error` fails it when the
 * line under it stops being an error. `bun test` never runs it.
 */
import { useState } from "react"
import { type Decorator, defineConfig, type Story } from "../src/react.tsx"

interface GreetingProps {
	readonly name: string
	readonly tone: "plain" | "loud"
	readonly times?: number
}

const Greeting = ({ name, tone, times = 1 }: GreetingProps) => (
	<text>{`${tone === "loud" ? "HELLO" : "Hello"} ${name}`.repeat(times)}</text>
)
const Plain = () => <text>plain</text>

const config = defineConfig({ stories: "**/*.stories.tsx", themes: ["dark", "light"] })

// Props the file's args give become optional; the rest stay required.
const meta = config.meta({ component: Greeting, args: { name: "Ada" } })
export const Loud: Story<GreetingProps> = meta.story({ args: { tone: "loud" } })
export const Renamed = meta.story({ args: { tone: "plain", name: "Grace" } })
// @ts-expect-error a missing required prop: tone
export const NoTone = meta.story()
// @ts-expect-error a missing required prop: tone
export const EmptyArgs = meta.story({ args: {} })
// @ts-expect-error a wrong value
export const Shout = meta.story({ args: { tone: "shout" } })
// @ts-expect-error an unknown prop
export const Coloured = meta.story({ args: { tone: "plain", colour: "red" } })

// Once the file gives every required prop, a story needs no options at all.
const full = config.meta({ component: Greeting, args: { name: "Ada", tone: "plain" } })
export const Full = full.story()
export const Twice = full.story({ args: { times: 2 } })
// @ts-expect-error a wrong value for an optional prop
export const Thrice = full.story({ args: { times: "3" } })

// The file's own args are checked too.
// @ts-expect-error an unknown prop in the file's args
config.meta({ component: Greeting, args: { nmae: "Ada" } })
// @ts-expect-error an unknown prop next to a known one
config.meta({ component: Greeting, args: { name: "Ada", colour: "red" } })
// @ts-expect-error a wrong value in the file's args
config.meta({ component: Greeting, args: { tone: "shout" } })

// A component without props, and a story drawn by `render` alone.
export const NoProps = config.meta({ component: Plain }).story()
const rendered = config.meta({
	render: ({ label }: { readonly label: string }) => <text>{label}</text>,
	args: { label: "Hi" },
})
export const Rendered = rendered.story({ name: "Rendered" })
// @ts-expect-error a wrong value for render's args
rendered.story({ args: { label: 1 } })

// A story's args are the component's props, merged.
export const loudArgs: GreetingProps = Loud.args

// A decorator draws the story as a component, and may use hooks.
const Counted: Decorator = (Inner, { theme }) => {
	const [count] = useState(0)
	return (
		<box>
			<text>{`${theme ?? "none"} ${count}`}</text>
			<Inner />
		</box>
	)
}
export const Decorated = meta.story({
	args: { tone: "plain" },
	decorators: [Counted],
	size: { width: 40, height: 10 },
	theme: "light",
	description: "Decorated.",
	play: async ({ press, type, text, id }) => {
		await press("escape")
		await press("a", { ctrl: true })
		await type("hello")
		text().includes(id)
	},
})
// @ts-expect-error play must return a promise
meta.story({ args: { tone: "plain" }, play: () => undefined })
// @ts-expect-error a size needs both sides
meta.story({ args: { tone: "plain" }, size: { width: 40 } })
