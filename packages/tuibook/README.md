# tuibook

A Storybook for terminal components built with [OpenTUI](https://github.com/anomalyco/opentui). You write stories, each one component shown in one situation, draw them in your tests, and save a picture of each; later, tuibook will also show them live in the terminal.

**Not released yet.** It has the story format (`tuibook/react`), the test helper (`tuibook/testing`) and the `tuibook capture` command, which saves pictures. The docs pages and the story browser don't exist yet.

It supports only OpenTUI with its React renderer for now, and needs [Bun](https://bun.sh) 1.3.14 or later. OpenTUI (`@opentui/core` and `@opentui/react`, 0.9.17 or a later 0.9) and React 19.2 or later are peer dependencies: your project installs them.

Textbook is another storybook for OpenTUI.

## Stories

Take a component, here with a theme of its own:

```tsx
// src/greeting.tsx
export let theme = "dark"
export const setTheme = (name: string) => {
	theme = name
}

export const Greeting = ({ name, loud = false }: { name: string; loud?: boolean }) => (
	<text fg={theme === "light" ? "#000000" : "#ffffff"}>
		{loud ? `HELLO ${name.toUpperCase()}` : `Hello ${name}`}
	</text>
)
```

A project has one config file, which every story file imports. A theme is only a name: `setup`, or a decorator, gives it its meaning.

```tsx
// stories.config.tsx
import { defineConfig } from "tuibook/react"
import { setTheme } from "./src/greeting.tsx"

export default defineConfig({
	stories: "src/**/*.stories.tsx",
	themes: ["dark", "light"],
	// Runs before each story is drawn.
	setup: ({ theme = "dark" }) => setTheme(theme),
})
```

A story file makes one meta for its component and exports one story per situation:

```tsx
// src/greeting.stories.tsx
import config from "../stories.config.tsx"
import { Greeting } from "./greeting.tsx"

const meta = config.meta({ component: Greeting, args: { name: "Ada" } })

export const Plain = meta.story()
export const Loud = meta.story({ args: { loud: true }, theme: "light" })
```

The types check the args against the component's props: a wrong value, an unknown prop or a missing required prop fails. A prop the meta's args give becomes optional in its stories.

What each level takes:

- `defineConfig`: `stories`, one pattern or a list, from the config file's folder; `themes`, the first being the default; `setup`, which runs before each story is drawn and may be async; `decorators`; `size`, 80 by 24 when missing; and `output`, the folder for pictures, `docs/stories` when missing.
- `config.meta`: `component`; `title`, from the file name when missing (`greeting.stories.tsx` gives "Greeting"); `args`; `render`, to draw something other than `<component {...args} />`; `decorators`; `description`; `size`; `theme`.
- `meta.story`: `name`, from the export's name when missing (`TitleInBorder` gives "Title In Border"); `args`; `render`; `decorators`; `play`; `description`; `size`; `theme`.

The closest value wins: the story's, then the meta's, then the config's. `args` merge one level deep: a story's `options: { mark: "?" }` replaces the meta's `options` whole.

A decorator wraps a story. It is drawn as a component, so it can use hooks:

```tsx
import type { Decorator } from "tuibook/react"

const withHeader: Decorator = (Story, { title, name }) => (
	<box>
		<text>{`${title} / ${name}`}</text>
		<Story />
	</box>
)
```

The config's decorators are outermost, then the meta's, then the story's, next to the component. In one list, the first is innermost.

Each story is drawn in a box that fills the terminal, with no padding. `setup`, `render`, decorators and `play` get the story's context: its `id` (`greeting--loud`), `title`, `name`, `theme` (undefined when the config lists none) and `size`. `play` also gets `press`, `type` and `text`, to act on the story once it is drawn:

```tsx
export const Typed = meta.story({
	play: async ({ type, text }) => {
		await type("hi")
		if (!text().includes("Hello Ada")) throw new Error("no greeting")
	},
})
```

## Tests

`renderStory` from `tuibook/testing` draws a story inside `bun test`, runs its `play`, and returns OpenTUI's own test tools (`renderer`, `mockInput`, `mockMouse`, `captureSpans`, `resize` and the rest) plus `press`, `type` and `text`:

```tsx
// src/greeting.test.tsx
import { expect, test } from "bun:test"
import { renderStory } from "tuibook/testing"
import { Loud } from "./greeting.stories.tsx"

test("a loud greeting", async () => {
	await using screen = await renderStory(Loud, { theme: "dark", size: { width: 40, height: 5 } })
	expect(screen.text()).toContain("HELLO ADA")
	await screen.press("escape")
})
```

- `theme` and `size` are optional, and override the story's. A theme must be one the config lists.
- `press(key, { ctrl, shift, meta })` takes OpenTUI's key names, such as `"escape"`, `"return"`, `"down"` or `"a"`, and resolves once the key has reached the story and the screen has been drawn again. `type(text)` presses each character in turn. `text()` is the screen as plain text, one line per row, without the spaces at the end of a row.
- If `setup`, drawing or `play` throws, `renderStory` rejects with that same error, instead of the red text OpenTUI would draw. An error while drawing after a `press` rejects that `press`. An error thrown inside a key handler, such as a `useKeyboard` callback, is not caught: OpenTUI catches it and only logs it.
- An error while drawing that the story hits later, such as when a timer changes its state, is thrown by the next `press` or `type`, or else by `dispose`, after it has destroyed the renderer. An error that one of them already threw is not thrown again. With `await using`, a test that fails on its own keeps its error too: JavaScript throws a `SuppressedError` whose `error` is the story's and whose `suppressed` is the test's. In a `finally` block that calls `dispose` yourself, an error from `dispose` replaces the test's.
- An error thrown outside React, such as inside a timer's own callback, is not tuibook's to catch: OpenTUI logs it, and `bun test` fails the test with it.
- `await using` destroys the renderer at the end of the block; without it, call `await screen.dispose()`.

A story doesn't know its file or export name when it is made. The tools that load story files will pass both in, which gives the title and name when the story sets none. A test that imports a story has neither, so `renderStory` names it "Untitled" and "Unnamed" (id `untitled--unnamed`) unless the meta sets `title` and the story `name`.

## Pictures

`tuibook capture` draws every story and saves a picture of each, `<id>.svg`, and the same screen as text, `<id>.txt`, for example `docs/stories/greeting--loud.svg`. Run it from the project's folder:

```sh
bunx tuibook capture                           # every story, each in its own theme
bunx tuibook capture --theme light             # every story in one theme of the config
bunx tuibook capture --config book/stories.config.tsx
```

- It reads `stories.config.tsx`, or `stories.config.ts`, in the folder it runs in, or the file `--config` names. The `stories` patterns and the `output` folder start from the config file's folder, and files inside `node_modules` are skipped.
- Each story is drawn as in a test, at its size: `setup`, then the story, then `play`. Then the command waits until OpenTUI has nothing left to draw and React nothing left to do. A story still changing after 10 seconds, or whose `setup` or `play` hasn't ended by then, fails. It doesn't wait for a timer that hasn't fired yet.
- A story that fails, including with an error while drawing that it hits after it was first drawn, is named with its error; the other stories still run, and the command exits with 1. Two stories with the same id stop it before it saves anything, naming both files.
- An error thrown outside React, such as inside a timer's callback, can come from any story that ran so far, even one that has ended. The command reports it with the story that was running, says it may come from an earlier one, and exits with 1, but saves that story's picture.
- Pictures need no terminal, font or browser, so CI can make them, and they don't depend on the machine: the same code gives the same bytes. Where a story leaves a colour to the terminal, the picture uses a black background, white text and the standard 16 colours.
- Each run of text in the SVG is stretched to the exact width of its cells, so columns line up in any monospace font, and box-drawing lines and blocks are drawn as shapes, so borders show no gaps. The story's text is escaped, so it can't add anything to the file.
- A story's id is made only of letters, digits and dashes, so no title or name can write outside the output folder.

The command saves pictures; it doesn't delete the pictures of stories that are gone.

## Licence

MIT, in `LICENSE`.
