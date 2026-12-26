import type { KeyEvent } from "@opentui/core"
import { useKeyboard } from "@opentui/react"
import { beforeEach, describe, expect, test } from "bun:test"
import { type ReactNode, useState } from "react"
import { Dialog, type DialogProps } from "../src/dialog/Dialog.tsx"
import { getThemeDefinition } from "../src/theme/registry.ts"
import { setActiveTheme } from "../src/theme/colors.ts"
import { keyName, press, pressCtrl, render, rows, type Screen } from "./render.tsx"

setActiveTheme(getThemeDefinition("nord")!, "dark")

/** Every key the screen behind the dialog got, from its own useKeyboard handler. */
let screenKeys: string[] = []
/** What the inputs hold, by name. */
let values: Record<string, string> = {}
beforeEach(() => {
	screenKeys = []
	values = {}
})

type DialogFor = (close: () => void) => ReactNode

/** A screen that handles keys itself, as house and folio do, and opens a dialog on `o`. */
const App = ({
	dialog,
	startOpen = false,
	keepFocusBehind = false,
}: {
	dialog: DialogFor
	startOpen?: boolean
	keepFocusBehind?: boolean
}) => {
	const [open, setOpen] = useState(startOpen)
	useKeyboard((key) => {
		screenKeys.push(keyName(key))
		if (key.name === "o") setOpen(true)
	})
	return (
		<box width="100%" height="100%">
			<text>The screen behind</text>
			<input
				focused={keepFocusBehind || !open}
				width={20}
				onInput={(value) => {
					values["behind"] = value
				}}
			/>
			{open && dialog(() => setOpen(false))}
		</box>
	)
}

const Simple = (props: Partial<DialogProps> & { close: () => void }) => (
	<Dialog title="Rename" width={40} hints={<text>esc close</text>} onClose={props.close} {...props}>
		{props.children ?? <text>Pick a name</text>}
	</Dialog>
)

const Field = ({ name }: { name: string }) => (
	<input
		focused
		width={20}
		onInput={(value) => {
			values[name] = value
		}}
	/>
)

const isOpen = (screen: Screen, title = "Rename") => rows(screen).some((row) => row.includes(title))

const openDialog = async (
	dialog: DialogFor,
	{ title = "Rename", keepFocusBehind = false, exitOnCtrlC = false } = {},
) => {
	const screen = await render(<App dialog={dialog} keepFocusBehind={keepFocusBehind} />, {
		exitOnCtrlC,
	})
	await press(screen, "o")
	expect(isOpen(screen, title)).toBe(true)
	screenKeys = []
	return screen
}

describe("Esc", () => {
	test("over a screen that also handles Esc, one press closes only the dialog", async () => {
		const screen = await openDialog((close) => <Simple close={close} />)
		await press(screen, "ESCAPE")
		expect(isOpen(screen)).toBe(false)
		expect(screenKeys).toEqual([])
		await press(screen, "ESCAPE")
		expect(screenKeys).toEqual(["escape"])
	})

	test("closeOnEscape={false} keeps it open, and the app still gets Esc in onKey", async () => {
		const seen: string[] = []
		const screen = await openDialog((close) => (
			<Simple close={close} closeOnEscape={false} onKey={(key) => seen.push(keyName(key))} />
		))
		await press(screen, "ESCAPE")
		expect(isOpen(screen)).toBe(true)
		expect(seen).toEqual(["escape"])
		expect(screenKeys).toEqual([])
	})

	test("onKey decides for each press: Esc stays while the field has text, then closes", async () => {
		const screen = await openDialog((close) => (
			<Simple
				close={close}
				onKey={(key) => {
					if (key.name === "escape" && values["name"]) key.preventDefault()
				}}
			>
				<Field name="name" />
			</Simple>
		))
		await press(screen, "a")
		await press(screen, "ESCAPE")
		expect(isOpen(screen)).toBe(true)
		await press(screen, "BACKSPACE", "ESCAPE")
		expect(isOpen(screen)).toBe(false)
		expect(screenKeys).toEqual([])
	})
})

describe("keys behind the dialog", () => {
	test("never reach the screen's handler, while an input inside the dialog still types", async () => {
		const screen = await openDialog((close) => (
			<Simple close={close}>
				<Field name="name" />
			</Simple>
		))
		await press(screen, "a", "b", "c", "ARROW_LEFT", "x", "ARROW_UP", "RETURN", "TAB", "q")
		expect(values["name"]).toBe("abxqc")
		expect(screenKeys).toEqual([])
	})

	test("never reach an element still focused behind it", async () => {
		const screen = await openDialog((close) => <Simple close={close} />, { keepFocusBehind: true })
		// It holds the `o` that opened the dialog, and nothing typed after.
		await press(screen, "z", "ARROW_LEFT", "y")
		expect(values["behind"]).toBe("o")
		expect(screenKeys).toEqual([])
	})

	test("stay blocked when the dialog is open from the first frame", async () => {
		const screen = await render(
			<App startOpen dialog={(close) => <Simple close={close}>{<Field name="name" />}</Simple>} />,
		)
		await press(screen, "a", "o")
		expect(values["name"]).toBe("ao")
		expect(screenKeys).toEqual([])
	})

	test("never reach a key handler the app adds after the dialog opened", async () => {
		const late: string[] = []
		const screen = await openDialog((close) => (
			<Simple close={close}>
				<Field name="name" />
			</Simple>
		))
		screen.renderer.keyInput.on("keypress", (key: KeyEvent) => late.push(keyName(key)))
		await press(screen, "a")
		expect(late).toEqual([])
		expect(values["name"]).toBe("a")
	})

	test("reach the screen again once it closes", async () => {
		const screen = await openDialog((close) => <Simple close={close} />)
		const listeners = screen.renderer.keyInput.listenerCount("keypress")
		await press(screen, "ESCAPE", "j")
		expect(screenKeys).toEqual(["j"])
		expect(screen.renderer.keyInput.listenerCount("keypress")).toBe(listeners - 1)
	})

	test("go to onKey before the focused input, and preventDefault keeps one from it", async () => {
		const seen: string[] = []
		const screen = await openDialog((close) => (
			<Simple
				close={close}
				onKey={(key: KeyEvent) => {
					seen.push(keyName(key))
					if (key.name === "return" || key.name === "down") key.preventDefault()
				}}
			>
				<Field name="name" />
			</Simple>
		))
		await press(screen, "a", "RETURN", "ARROW_DOWN", "b")
		expect(seen).toEqual(["a", "return", "down", "b"])
		expect(values["name"]).toBe("ab")
		expect(screenKeys).toEqual([])
	})

	test("a textarea inside keeps its own key bindings", async () => {
		const events: string[] = []
		const screen = await openDialog((close) => (
			<Simple close={close}>
				<textarea
					focused
					height={3}
					keyBindings={[{ name: "return", action: "submit" }]}
					onContentChange={() => events.push("changed")}
					onSubmit={() => events.push("submitted")}
				/>
			</Simple>
		))
		await press(screen, "a", "RETURN")
		expect(events).toEqual(["changed", "submitted"])
		expect(screenKeys).toEqual([])
	})
})

describe("ctrl+c", () => {
	test("still reaches the app's own handler, which decides what it does", async () => {
		const seen: string[] = []
		const screen = await openDialog((close) => (
			<Simple close={close} onKey={(key) => seen.push(keyName(key))} />
		))
		await pressCtrl(screen, "c")
		expect(screenKeys).toEqual(["ctrl+c"])
		expect(seen).toEqual([])
		expect(isOpen(screen)).toBe(true)
	})

	test("still ends an app that lets OpenTUI exit on it", async () => {
		const screen = await openDialog((close) => <Simple close={close} />, { exitOnCtrlC: true })
		let destroyed = false
		screen.renderer.on("destroy", () => {
			destroyed = true
		})
		await pressCtrl(screen, "c")
		await Bun.sleep(20)
		expect(destroyed).toBe(true)
	})
})

describe("a dialog opened over another", () => {
	const Nested = ({ close }: { close: () => void }) => {
		const [inner, setInner] = useState(false)
		return (
			<>
				<Simple
					close={close}
					title="Outer"
					onKey={(key) => {
						screenKeys.push(`outer:${keyName(key)}`)
						if (key.name === "i") setInner(true)
					}}
				/>
				{inner && (
					<Simple
						close={() => setInner(false)}
						title="Inner"
						onKey={(key) => screenKeys.push(`inner:${keyName(key)}`)}
					/>
				)}
			</>
		)
	}

	test("takes the keys, and Esc closes only the top one", async () => {
		const screen = await openDialog((close) => <Nested close={close} />, { title: "Outer" })
		await press(screen, "i", "x")
		expect(isOpen(screen, "Inner")).toBe(true)
		expect(screenKeys).toEqual(["outer:i", "inner:x"])
		await press(screen, "ESCAPE")
		expect(isOpen(screen, "Inner")).toBe(false)
		expect(isOpen(screen, "Outer")).toBe(true)
		await press(screen, "ESCAPE")
		expect(isOpen(screen, "Outer")).toBe(false)
		expect(screenKeys).toEqual(["outer:i", "inner:x", "inner:escape", "outer:escape"])
	})
})
