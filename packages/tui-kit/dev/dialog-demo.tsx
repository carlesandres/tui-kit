/**
 * A small app for looking at the dialog in a real terminal, with made-up content. It isn't shipped.
 *
 *   bun run dev/dialog-demo.tsx                      # nord, dark
 *   bun run dev/dialog-demo.tsx github light rename  # a theme and tone, with a dialog open
 *
 * Keys: r rename, d delete, t next theme, l light or dark, q or ctrl+c quit. In a dialog, Esc closes
 * it; the rename dialog keeps Esc while its field has text (ctrl+u clears it).
 */
import { createCliRenderer } from "@opentui/core"
import { createRoot, useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react"
import { useState } from "react"
import { Dialog } from "../src/dialog/Dialog.tsx"
import { truncateText } from "../src/text/truncate-text.ts"
import { colors, dialogColors, setActiveTheme } from "../src/theme/colors.ts"
import { getThemeDefinition, themeDefinitions } from "../src/theme/registry.ts"
import type { Tone } from "../src/theme/types.ts"

const [themeArg = "nord", toneArg = "dark", openArg] = process.argv.slice(2)
const startTheme = getThemeDefinition(themeArg) ?? themeDefinitions[0]!
const startTone: Tone = toneArg === "light" ? "light" : "dark"
setActiveTheme(startTheme, startTone)

const recipes = [
	"Lemon and thyme roast chicken",
	"Miso aubergine with sesame rice",
	"Saffron risotto for a rainy Sunday",
	"Spiced lentil soup with crispy onions",
	"Yakisoba, the quick weeknight version",
	"Rhubarb crumble with oat topping",
	"Charred corn salad with lime and feta",
	"Slow-cooked bean chilli, freezer friendly",
]

type Open = "none" | "rename" | "delete"

const Hint = ({ keys, action }: { keys: string; action: string }) => (
	<text wrapMode="none">
		<span fg={dialogColors().text.base}>{keys}</span>
		<span fg={dialogColors().text.muted}>{` ${action}   `}</span>
	</text>
)

const App = () => {
	const renderer = useRenderer()
	const { width, height } = useTerminalDimensions()
	const [themeIndex, setThemeIndex] = useState(themeDefinitions.indexOf(startTheme))
	const [tone, setTone] = useState<Tone>(startTone)
	const [selected, setSelected] = useState(2)
	const [open, setOpen] = useState<Open>(
		openArg === "rename" || openArg === "delete" ? openArg : "none",
	)
	const [name, setName] = useState(openArg === "rename" ? recipes[2]! : "")
	const [notice, setNotice] = useState("r rename  d delete  t theme  l light/dark  q quit")

	const theme = themeDefinitions[themeIndex]!
	setActiveTheme(theme, tone)

	// The screen's own keys. While a dialog is open, it gets none of them except ctrl+c.
	useKeyboard((key) => {
		if (key.ctrl && key.name === "c") renderer.destroy()
		else if (key.name === "q") renderer.destroy()
		else if (key.name === "down" || key.name === "j")
			setSelected((at) => Math.min(recipes.length - 1, at + 1))
		else if (key.name === "up" || key.name === "k") setSelected((at) => Math.max(0, at - 1))
		else if (key.name === "t") setThemeIndex((at) => (at + 1) % themeDefinitions.length)
		else if (key.name === "l") setTone((now) => (now === "dark" ? "light" : "dark"))
		else if (key.name === "r") {
			setName(recipes[selected]!)
			setOpen("rename")
		} else if (key.name === "d") setOpen("delete")
	})

	const dialogWidth = Math.max(24, Math.min(64, width - 6))
	const recipe = recipes[selected]!
	return (
		<box width="100%" height="100%" flexDirection="column" backgroundColor={colors.background.base}>
			<text fg={colors.text.base} wrapMode="none">
				{truncateText(`Recipes · ${theme.name} (${tone})`, width)}
			</text>
			<box flexGrow={1} flexDirection="column" paddingTop={1}>
				{recipes.map((title, at) => (
					<text
						key={title}
						wrapMode="none"
						fg={colors.text.action.primary[at === selected ? "focused" : "base"]}
						bg={at === selected ? colors.background.action.primary.focused : colors.background.base}
					>
						{truncateText(`${at === selected ? "▸ " : "  "}${title}`, width)}
					</text>
				))}
			</box>
			<text fg={colors.text.muted} wrapMode="none">
				{truncateText(notice, width)}
			</text>
			{open === "rename" && (
				<Dialog
					title="Rename recipe"
					detail={recipe}
					width={dialogWidth}
					hints={
						<>
							<Hint keys="enter" action="rename" />
							<Hint keys="esc" action="cancel" />
						</>
					}
					onClose={() => setOpen("none")}
					onKey={(key) => {
						if (key.name === "escape" && name !== "") {
							key.preventDefault()
							setNotice("Esc kept: the field has text. ctrl+u clears it.")
						} else if (key.ctrl && key.name === "u") {
							key.preventDefault()
							setName("")
						} else if (key.name === "return") {
							key.preventDefault()
							setNotice(`Renamed to ${name}`)
							setOpen("none")
						}
					}}
				>
					<text fg={dialogColors().text.muted}>New name</text>
					<input
						focused
						value={name}
						onInput={setName}
						backgroundColor={dialogColors().background.formfield.focused}
						focusedBackgroundColor={dialogColors().background.formfield.focused}
						textColor={dialogColors().text.formfield.focused}
						focusedTextColor={dialogColors().text.formfield.focused}
						cursorColor={dialogColors().text.formfield.focused}
					/>
				</Dialog>
			)}
			{open === "delete" && (
				<Dialog
					title="Delete recipe?"
					width={dialogWidth}
					height={Math.min(9, height)}
					hints={
						<>
							<Hint keys="y" action="delete" />
							<Hint keys="esc" action="keep" />
						</>
					}
					onClose={() => setOpen("none")}
					onKey={(key) => {
						if (key.name === "y") {
							setNotice(`Deleted ${recipe} (not really)`)
							setOpen("none")
						}
					}}
				>
					<text fg={dialogColors().text.base} wrapMode="none">
						{truncateText(recipe, dialogWidth - 6)}
					</text>
					<text fg={dialogColors().text.muted}>It goes to the bin.</text>
				</Dialog>
			)}
		</box>
	)
}

const renderer = await createCliRenderer({ exitOnCtrlC: false })
createRoot(renderer).render(<App />)
