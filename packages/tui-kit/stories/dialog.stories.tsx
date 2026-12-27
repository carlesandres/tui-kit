/**
 * The dialog's stories, each over the same made-up page, a list of recipes, which the dialog dims.
 * Their pictures are in `docs/stories/dialog.md` at the root of the repo.
 */
import type { ReactNode } from "react"
import type { Decorator } from "tuibook/react"
import { colors, Dialog, dialogColors, truncateText } from "../src/index.ts"
import config from "../stories.config.tsx"

const recipes = [
	"Lemon and thyme roast chicken",
	"Spiced lentil soup with crispy onions",
	"Miso aubergine with rice",
	"Saffron risotto for a rainy Sunday",
	"Yakisoba, the quick weeknight version",
	"Rhubarb crumble with oat topping",
	"Charred corn salad with lime and feta",
	"Slow-cooked bean chilli",
	"Plum and almond tart",
	"Green curry with tofu and greens",
]

/** The recipe selected on the page, which the dialogs act on. */
const selected = 2
const recipe = recipes[selected]!

const ingredients = [
	"Anchovies",
	"Basil",
	"Bay leaves",
	"Black beans",
	"Butter",
	"Capers",
	"Cardamom",
	"Chickpeas",
	"Cinnamon",
	"Coriander",
	"Cumin",
	"Dill",
	"Fennel seeds",
	"Garlic",
	"Ginger",
	"Honey",
	"Leeks",
	"Lemons",
	"Lentils",
	"Miso",
]

/** The screen behind every dialog: a header, the list with one recipe selected, and a footer. */
const RecipesPage = ({ children }: { readonly children: ReactNode }) => (
	<box width="100%" height="100%" flexDirection="column" backgroundColor={colors.background.base}>
		<box flexDirection="row" justifyContent="space-between" paddingLeft={1} paddingRight={1}>
			<text fg={colors.text.base} wrapMode="none">
				Recipes
			</text>
			<text fg={colors.text.muted} wrapMode="none">
				{`${recipes.length} recipes`}
			</text>
		</box>
		<box border={["bottom"]} borderStyle="single" borderColor={colors.border.base} height={1} />
		<box flexGrow={1} flexDirection="column" paddingTop={1}>
			{recipes.map((name, at) => (
				<text
					key={name}
					wrapMode="none"
					fg={colors.text.action.primary[at === selected ? "focused" : "base"]}
					bg={at === selected ? colors.background.action.primary.focused : colors.background.base}
				>
					{` ${at === selected ? "▸" : " "} ${name}`}
				</text>
			))}
		</box>
		<box border={["top"]} borderStyle="single" borderColor={colors.border.base} height={1} />
		<text fg={colors.text.muted} wrapMode="none">
			{" n new   r rename   d delete   q quit"}
		</text>
		{children}
	</box>
)

const withPage: Decorator = (Story) => (
	<RecipesPage>
		<Story />
	</RecipesPage>
)

/** Key hints, each a key and what it does, three spaces apart. */
const Hints = ({ items }: { readonly items: readonly (readonly [string, string])[] }) => (
	<text wrapMode="none">
		{items.map(([key, action], at) => (
			<span key={key}>
				<span fg={dialogColors().text.base}>{`${at > 0 ? "   " : ""}${key}`}</span>
				<span fg={dialogColors().text.muted}>{` ${action}`}</span>
			</span>
		))}
	</text>
)

const Muted = ({ children }: { readonly children: string }) => (
	<text fg={dialogColors().text.muted}>{children}</text>
)

/**
 * A text field, focused, so that keys typed in the dialog reach it. The themes give a field the
 * dialog's own background, so a border shows where it is.
 */
const NameField = ({ label, value }: { readonly label: string; readonly value?: string }) => {
	const theme = dialogColors()
	return (
		<>
			<Muted>{label}</Muted>
			<box
				border
				borderStyle="single"
				borderColor={theme.border.base}
				height={3}
				flexDirection="row"
			>
				<text flexShrink={0}> </text>
				<input
					focused
					flexGrow={1}
					{...(value === undefined ? {} : { value })}
					backgroundColor={theme.background.formfield.focused}
					focusedBackgroundColor={theme.background.formfield.focused}
					textColor={theme.text.formfield.focused}
					focusedTextColor={theme.text.formfield.focused}
					cursorColor={theme.text.formfield.focused}
				/>
			</box>
		</>
	)
}

/** One row of a list in a dialog, highlighted when it is the selected one. */
const Row = ({
	selected = false,
	label,
	shortcut,
	width,
}: {
	readonly selected?: boolean
	readonly label: string
	readonly shortcut?: string
	readonly width: number
}) => {
	const theme = dialogColors()
	const state = selected ? "focused" : "base"
	return (
		<box
			flexDirection="row"
			justifyContent="space-between"
			backgroundColor={selected ? theme.background.action.primary.focused : theme.background.base}
		>
			<text fg={theme.text.action.primary[state]} wrapMode="none">
				{truncateText(`${selected ? "▸ " : "  "}${label}`, width)}
			</text>
			{shortcut && (
				<text fg={selected ? theme.text.action.primary.focused : theme.text.muted} wrapMode="none">
					{`${shortcut} `}
				</text>
			)}
		</box>
	)
}

/** The frame's width at the config's 72-cell window; its content is 6 cells narrower. */
const width = 52

const meta = config.meta({
	component: Dialog,
	decorators: [withPage],
	args: { width, onClose: () => {} },
})

export const TitleInside = meta.story({
	description:
		"The title sits inside the frame, on its own row over a rule, with an optional detail after it, and the key hints sit at the left of the last row. Both are the defaults, so this one story shows the two of them.",
	args: {
		title: "Delete recipe?",
		detail: recipe,
		hints: (
			<Hints
				items={[
					["y", "delete"],
					["esc", "keep"],
				]}
			/>
		),
		children: <Muted>It goes to the bin, and you can bring it back for 30 days.</Muted>,
	},
})

const commands = [
	["New recipe", "n"],
	["Rename recipe", "r"],
	["Delete recipe", "d"],
	["Search recipes", "/"],
	["Switch theme", "t"],
	["Quit", "q"],
] as const

export const TitleInBorder = meta.story({
	description:
		"The title can sit in the top border instead, as in a command palette. There is then no title row and no rule under it, so the frame is two rows shorter.",
	args: {
		title: "Commands",
		titlePosition: "border",
		hints: (
			<Hints
				items={[
					["↑↓", "move"],
					["enter", "run"],
					["esc", "close"],
				]}
			/>
		),
		children: commands.map(([label, shortcut], at) => (
			<Row key={label} label={label} shortcut={shortcut} selected={at === 1} width={width - 8} />
		)),
	},
})

export const HintsOnTheRight = meta.story({
	description:
		"The key hints can sit at the right of their row instead. This story is drawn in a light theme: the dialog takes every colour from the active one.",
	theme: "github-light",
	args: {
		title: "Leave without saving?",
		hintsAlignment: "right",
		hints: (
			<Hints
				items={[
					["s", "save"],
					["d", "discard"],
					["esc", "stay"],
				]}
			/>
		),
		children: <Muted>Your changes to this recipe are not saved yet.</Muted>,
	},
})

export const ContentTooLong = meta.story({
	description:
		"Content taller than the window allows is cut at the bottom of the frame, and the title and hints stay. The frame keeps 2 rows clear of the window's top and bottom edges, so it never covers a header or footer. The content doesn't scroll yet.",
	args: {
		title: "Add an ingredient",
		detail: recipe,
		hints: (
			<Hints
				items={[
					["↑↓", "move"],
					["enter", "add"],
					["esc", "close"],
				]}
			/>
		),
		children: ingredients.map((ingredient, at) => (
			<Row key={ingredient} label={ingredient} selected={at === 3} width={width - 6} />
		)),
	},
})

export const NarrowWindow = meta.story({
	description:
		"In a narrow window the app gives the dialog less width, and the dialog shortens the detail after its title to fit, ending it with an ellipsis.",
	size: { width: 44, height: 16 },
	args: {
		title: "Rename recipe",
		detail: recipe,
		width: 40,
		hints: (
			<Hints
				items={[
					["enter", "rename"],
					["esc", "cancel"],
				]}
			/>
		),
		children: <NameField label="New name" value={recipe} />,
	},
})

export const NameBeingTyped = meta.story({
	description:
		"While a dialog is open, the keys go to the field inside it and never to the page behind. This story types a name into an empty field.",
	args: {
		title: "New recipe",
		hints: (
			<Hints
				items={[
					["enter", "create"],
					["esc", "cancel"],
				]}
			/>
		),
		children: <NameField label="Name" />,
	},
	play: async ({ type }) => {
		await type("Mushroom and leek pie")
	},
})
