# @carlesandres/tui-kit

Shared code for terminal apps built with [OpenTUI](https://github.com/anomalyco/opentui) and its React renderer, coloured by opencode V2 themes. It holds what [house](https://github.com/carlesandres/house) and folio share:

- `Dialog`, a window over the page that takes the keys while it is open (see [Show a dialog](#show-a-dialog));
- `truncateText`, which shortens text to a number of terminal cells;
- the 33 themes opencode ships, in its V2 format (`themeDefinitions`, `getThemeDefinition`, `isThemeId`);
- `colors`, the active theme's tokens, `dialogColors()` for anything that floats over the page, and `setActiveTheme` to change both;
- `resolveThemeDocument` and `themeModes`, opencode's own resolver without its slow import of effect;
- the oxlint rule `theme/no-hard-coded-color`, which fails on a colour written in an app's code;
- the types `ResolvedTheme`, `ThemeDocument`, `ThemeDefinition` and `Tone`.

## Bun only

The package ships its TypeScript source, and [Bun](https://bun.sh) 1.3.14 or later runs it as it is. Node can't run it. Your type checker reads the type files in `dist/types/` instead of the source, so the kit's code is never checked under your settings, and you don't need `allowImportingTsExtensions`.

## Install

Install an exact version, with OpenTUI and its React renderer at the same 0.9 release, 0.9.17 or later, and React 19 from 19.2:

```sh
bun add --exact @carlesandres/tui-kit @opentui/core @opentui/react react
bun add --exact --dev @types/react
```

The type files of `Dialog` use React's types, so type-checking needs `@types/react`.

The kit depends on `@opencode/theme` at the exact release its resolver was copied from, for its types. That package pins its own OpenTUI, so override it with yours in your `package.json`, or you install a second OpenTUI:

```json
{
	"overrides": { "@opentui/core": "0.9.17" }
}
```

The kit never loads `@opencode/theme` or its dependency effect when your app runs; they are installed for their types only.

## Set a theme and read colours

Set the starting theme once, when your app's own theme module loads, before anything reads a colour. Reading `colors` or calling `dialogColors()` before that fails with an error that says so.

```ts
import { colors, dialogColors, getThemeDefinition, setActiveTheme } from "@carlesandres/tui-kit"

const theme = getThemeDefinition("nord")
if (theme) setActiveTheme(theme, "dark")

// Read tokens where you draw: `colors` changes in place, so a later setActiveTheme recolours it.
const text = colors.text.base
const page = colors.background.base
const dialog = dialogColors().background.base // opaque, even where the page is see-through
```

`setActiveTheme` takes a tone, `"dark"` or `"light"`; a theme with only one uses it for both. `themeDefinitions` lists every theme, in the order an app cycles through them.

## Show a dialog

Render `Dialog` as a child of the box that fills the terminal, while it is open. It centres itself, dims the page behind it, and stays 2 rows clear of the terminal's top and bottom edges.

![A dialog asking whether to delete a recipe, with its title inside the frame and its key hints at the bottom left, over a dimmed list of recipes](https://raw.githubusercontent.com/carlesandres/tui-kit/main/docs/stories/dialog--title-inside.svg)

![A command palette: a dialog with its title in the top border and a list of commands, one of them selected](https://raw.githubusercontent.com/carlesandres/tui-kit/main/docs/stories/dialog--title-in-border.svg)

![A dialog with a text field, into which a new recipe's name has been typed](https://raw.githubusercontent.com/carlesandres/tui-kit/main/docs/stories/dialog--name-being-typed.svg)

These pictures come from the dialog's stories, drawn with the nord theme. [Its docs page](https://github.com/carlesandres/tui-kit/blob/main/docs/stories/dialog.md) has all of them: long content, a narrow terminal, the hints on the right and a light theme.

```tsx
import { Dialog, dialogColors, truncateText } from "@carlesandres/tui-kit"

const width = Math.min(64, terminalWidth - 4) // border included; the content is 6 cells narrower

{renaming && (
	<Dialog
		title="Rename"
		detail={file.path} // optional, after the title, shortened to fit
		width={width}
		hints={<text fg={dialogColors().text.muted}>{"enter rename  esc cancel"}</text>}
		onClose={() => setRenaming(false)}
		onKey={(key) => {
			if (key.name === "return") {
				key.preventDefault() // the input doesn't get it
				rename(name)
			}
		}}
	>
		<input focused value={name} onInput={setName} />
	</Dialog>
)}
```

- **Size**: `width` and the optional `height` are the frame's size in cells, border included. Without `height`, the frame is as tall as its content. The app chooses both from the terminal's size; the dialog shortens its title and detail to fit.
- **Height limit**: whatever `height` or the content asks for, the frame leaves at least `marginY` rows (2 by default) free above and below it, counted from the terminal's edges, and follows a resize. With a one-row header and footer, each with a line beside the page, no border of the dialog then sits on their rows. Content that doesn't fit is cut at the bottom of the frame, and the title and hints stay. On a terminal too short for the margin, the margin gives way first: the title, the hints and one row of content stay. The content doesn't scroll yet.
- **Title**: `titlePosition="inside"` (the default) puts the title and detail on their own row inside the frame, over a rule. `titlePosition="border"` sets them into the top border line instead, with no title row and no rule, two rows shorter. Either way they are shortened to stay inside the corners.
- **Hints**: `hintsAlignment="right"` puts the hints at the right of their row; `"left"` is the default.
- **Esc** calls `onClose`. Pass `closeOnEscape={false}` to switch that off, or call `key.preventDefault()` in `onKey` to decide for each press, for example to keep a form with unsaved text open.
- **Keys**: while a dialog is open, every key except ctrl+c goes to its `onKey`, then to Esc, then to the element focused inside it, such as an input or a textarea. Your app's other key handlers (`useKeyboard`) and anything focused behind the dialog get none of them, so its keys live in `onKey`. `key.preventDefault()` there keeps a key from the focused element. A dialog opened over another takes the keys until it closes.
- **ctrl+c** is left alone: your app's handlers and OpenTUI's `exitOnCtrlC` get it as if no dialog were open, and `onKey` doesn't.
- **Pasted text** is not a key: your app's `usePaste` handlers and the focused element get it as before.
- **Colours** come from `dialogColors()`; use it for the content and hints too. The look is the same in every app, and changes only with the theme.

## Shorten text

`truncateText(text, width, suffix?)` returns `text` in at most `width` terminal cells, shortened at the end with `…` when it doesn't fit. Wide characters and most emoji take two cells, as OpenTUI draws them, and a character is never split. A `suffix` stays whole after the `…` when the width leaves at least one cell for the text; otherwise only `…` is left. Pass text without tabs or other control characters.

```ts
truncateText("Weekly review", 8) // "Weekly…"
truncateText("日本語テキスト", 6) // "日本…"
truncateText("Weekly review (2)", 12, " (2)") // "Weekly… (2)"
```

## Turn on the lint rule

Load the rule in your `.oxlintrc.json` and choose the folders it covers:

```json
{
	"jsPlugins": ["@carlesandres/tui-kit/lint/oxlint-theme-colors.mjs"],
	"overrides": [{ "files": ["src/**"], "rules": { "theme/no-hard-coded-color": "error" } }]
}
```

It reports hex strings, CSS colour functions, colour escape codes, `RGBA` made from numbers, OpenTUI's colour helpers such as `red("x")`, and a colour name such as `"red"` given to a prop, key or variable whose name says it holds a colour (`fg`, `bg`, `color`, `borderColor`, `selectionBg`, `SELECTION_BG`). `"transparent"` is fine.

## Licence

MIT, in `LICENSE`. The themes and `src/theme/resolve.js` come from opencode, also MIT: see `src/theme/LICENSE-OPENCODE`.
