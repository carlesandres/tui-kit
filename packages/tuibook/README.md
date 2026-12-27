# tuibook

A Storybook for terminal components built with [OpenTUI](https://github.com/anomalyco/opentui). You write stories, each one component shown in one situation, draw them in your tests, and save a picture of each, with a Markdown docs page per component that GitHub shows with no website to run.

- **What it supports:** OpenTUI with its React renderer, on [Bun](https://bun.sh) 1.3.14 or later. It has the story format (`tuibook/react`), a helper that draws a story in a test (`tuibook/testing`), and the `tuibook capture` command, which saves the pictures and docs pages and checks that they are up to date. A browser that shows the stories live in the terminal doesn't exist yet.
- **Not official:** tuibook is not an OpenTUI or a Storybook project, and neither team makes it.
- **An alternative:** Textbook is another storybook for OpenTUI.
- **Only run stories you trust.** Stories run your project's own code, as its tests do: `tuibook capture` imports the config and every story file it finds, with your permissions. Read a stranger's stories before you capture them, as you would their tests before you run them.

## Start

In a project that draws with OpenTUI's React renderer, install tuibook as a development dependency. OpenTUI (`@opentui/core` and `@opentui/react`, 0.9.17 or a later 0.9) and React 19.2 or later are peer dependencies, which the project installs itself; add them too if it doesn't have them yet.

```sh
bun add --dev --exact tuibook
```

`--exact` because a new version of tuibook may draw a picture differently, which `tuibook capture --check` reports as a changed file; update it on purpose, and capture again.

Take a component, such as this one:

```tsx
// src/greeting.tsx
export const Greeting = ({ name, loud = false }: { name: string; loud?: boolean }) => (
	<text>{loud ? `HELLO ${name.toUpperCase()}` : `Hello ${name}`}</text>
)
```

Add a config file in the project's root folder, which says where the story files are:

```tsx
// stories.config.tsx
import { defineConfig } from "tuibook/react"

export default defineConfig({ stories: "src/**/*.stories.tsx" })
```

Write the component's stories next to it:

```tsx
// src/greeting.stories.tsx
import config from "../stories.config.tsx"
import { Greeting } from "./greeting.tsx"

const meta = config.meta({ component: Greeting, args: { name: "Ada" } })

export const Plain = meta.story()
export const Loud = meta.story({ args: { loud: true } })
```

Then, in the project's root folder:

```sh
bunx tuibook capture
```

It saves a picture of each story, `docs/stories/greeting--plain.svg` and `docs/stories/greeting--loud.svg`, which any browser opens, the same screens as text, and the component's docs page, `docs/stories/greeting.md`, with both pictures, which GitHub shows once you commit the folder.

Story files are TSX, like the component. Bun reads JSX with `@opentui/react` as long as the project's `tsconfig.json` sets `"jsx": "react-jsx"` and `"jsxImportSource": "@opentui/react"`, as an OpenTUI React project does. The rest of this page says what each part does.

## Stories

Here the component from the start has a theme of its own:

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

A project has one config file, which every story file imports. A theme is only a name: `setup`, or a decorator, gives it its meaning. `tuibook capture` draws one story at a time, each after its own `setup`, so a value that `setup` sets, as here, is the one for the story being drawn.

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

- `defineConfig`: `stories`, one pattern or a list, from the config file's folder; `themes`, the first being the default; `setup`, which runs before each story is drawn and may be async; `decorators`; `size`, in terminal cells, such as `{ width: 60, height: 10 }`, 80 by 24 when missing; and `output`, the folder for pictures and docs pages, `docs/stories` when missing.
- `config.meta`: `component`; `title`, from the file name when missing (`greeting.stories.tsx` gives "Greeting", `task-list.stories.tsx` "Task List"); `args`; `render`, to draw something other than `<component {...args} />`; `decorators`; `description`; `size`; `theme`.
- `meta.story`: `name`, from the export's name when missing (`TitleInBorder` gives "Title In Border"); `args`; `render`; `decorators`; `play`; `description`; `size`; `theme`.

The closest value wins: the story's, then the meta's, then the config's. So a meta's `description` is that of each of its stories that sets none, and shows under each of them on the docs page; the page has no text of its own for the component. `args` merge one level deep: a story's `options: { mark: "?" }` replaces the meta's `options` whole.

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

Each story is drawn in a box that fills the terminal, with no padding. `setup`, `render`, decorators and `play` get the story's context: its `id` (`greeting--loud`), `title`, `name`, `theme` (undefined when the config lists none) and `size`. `theme` is typed as a `string`, not as the config's list of names, so a function that takes only those names needs a cast, such as `setTheme(theme as ThemeName)`. `play` also gets `press`, `type` and `text`, to act on the story once it is drawn:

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

- `theme` and `size` are optional, and override the story's. Without them, the story is drawn as `tuibook capture` draws it: in its own theme, or else the config's first, at its own size. A theme must be one the config lists.
- `press(key, { ctrl, shift, meta })` takes OpenTUI's key names, such as `"escape"`, `"return"`, `"down"` or `"a"`, and resolves once the key has reached the story, its `useKeyboard` handlers included, and the screen has been drawn again. `type(text)` presses each character in turn. `text()` is the screen as plain text, one line per row, without the spaces at the end of a row.
- If `setup`, drawing or `play` throws, `renderStory` rejects with that same error, instead of the red text OpenTUI would draw. An error while drawing after a `press` rejects that `press`. An error thrown inside a key handler, such as a `useKeyboard` callback, is not caught: OpenTUI catches it and only logs it.
- An error while drawing that the story hits later, such as when a timer changes its state, is thrown by the next `press` or `type`, or else by `dispose`, after it has destroyed the renderer. An error that one of them already threw is not thrown again. With `await using`, a test that fails on its own keeps its error too: JavaScript throws a `SuppressedError` whose `error` is the story's and whose `suppressed` is the test's. In a `finally` block that calls `dispose` yourself, an error from `dispose` replaces the test's.
- An error thrown outside React, such as inside a timer's own callback, is not tuibook's to catch: OpenTUI logs it, and `bun test` fails the test with it.
- `await using` destroys the renderer at the end of the block; without it, call `await screen.dispose()`.

A story doesn't know its file or export name when it is made. `tuibook capture`, which loads the story files, passes both in, which gives the title and name when the story sets none. A test that imports a story has neither, so `renderStory` names it "Untitled" and "Unnamed" (id `untitled--unnamed`) unless the meta sets `title` and the story `name`. Those names show only in the story's context, which `setup`, `render`, decorators and `play` get; the screen is the same unless the story draws them.

## Pictures and docs pages

`tuibook capture` draws every story and saves a picture of each, `<id>.svg`, and the same screen as text, `<id>.txt`, for example `docs/stories/greeting--loud.svg`. For each component it writes a docs page, a Markdown file that GitHub shows with no website to run, such as `docs/stories/greeting.md`: the component's title, then each story's name, description and picture. Run it from the project's folder:

```sh
bunx tuibook capture                           # every story, each in its own theme
bunx tuibook capture --theme light             # every story in one theme of the config
bunx tuibook capture --config book/stories.config.tsx
bunx tuibook capture --check                   # write nothing; exit with 1 if a file is out of date
```

- It reads `stories.config.tsx`, or `stories.config.ts`, in the folder it runs in, or the file `--config` names. The `stories` patterns and the `output` folder start from the config file's folder, and files inside `node_modules` are skipped.
- Each story is drawn as in a test, at its size: `setup`, then the story, then `play`. Then the command waits until OpenTUI has nothing left to draw and React nothing left to do. A story still changing after 10 seconds, or whose `setup` or `play` hasn't ended by then, fails. It doesn't wait for a timer that hasn't fired yet.
- A story that fails, including with an error while drawing that it hits after it was first drawn, is named with its error; the other stories still run, and the command exits with 1. Two stories with the same id stop it before it saves anything, naming both files.
- An error thrown outside React, such as inside a timer's callback, can come from any story that ran so far, even one that has ended. The command reports it with the story that was running, says it may come from an earlier one, and exits with 1, but saves that story's picture.
- Pictures need no terminal, font or browser, so CI can make them, and they don't depend on the machine: the same code gives the same bytes. Where a story leaves a colour to the terminal, the picture uses a black background, white text and the standard 16 colours.
- Each run of text in the SVG is stretched to the exact width of its cells, so columns line up in any monospace font, and box-drawing lines and blocks are drawn as shapes, so borders show no gaps. The story's text is escaped, so it can't add anything to the file.
- A story's id is made only of letters, digits and dashes, so no title or name can write outside the output folder. A story fails if its title or name has no letter or digit, or if lower case turns one of its letters into a character that isn't a letter or a digit, as it turns the Turkish İ into i and a combining dot (U+0307); the error names the story and says what to change.

### Docs pages

- A page's Markdown is escaped (see below), so its source is full of backslashes and `<span></span>`; GitHub, or any Markdown viewer, shows the text as it was written.
- A docs page is named after the title, as the first half of a story's id is: the title "Greeting" gives `greeting.md`. A page lists a file's stories in the order the file defines them, so put the one that shows the component's default look first. Stories with the same title share one page, even from two files: the files come one after the other, sorted by their paths from the config's folder, each with its stories in that order. Two different titles that give the same name, such as "Dialog" and "Dialog!", stop the command before it saves anything, naming both.
- A story's title, name and description are escaped on the page, so they can't add markup or a link. Every ASCII punctuation character gets a backslash, and an empty element, `<span></span>`, goes before each `.`, `:`, `@` and `$` that follows other text: GitHub makes a link of a URL, a `www.` address or an email address, an emoji of `:name:` and maths of `$x$`, even when their characters are escaped. Text that starts with `$` gets an invisible zero-width space first, because GitHub draws a paragraph or heading that is all `$$x$$` as maths whatever elements are in it. A blank line in a description starts a new paragraph; other line breaks and runs of spaces become one space.

### Deleting the files of removed stories

- Each run writes `stories.json` in the output folder, the list of the files it saved there. The next run deletes each file on that list that it no longer makes, such as those of a removed or renamed story, and no other file. A file it can't delete makes the run exit with 1 and stays on the list, so a later run tries again. Commit `stories.json` with the pictures.
- If a story fails, or a story file doesn't load, the run deletes nothing: the story's old files must not go as if it had been removed. `stories.json` then keeps listing the old files, so a later run with none failing deletes those that are gone. Such a run also writes no docs page, since it can't tell where a failed story's section would go, and the old pages stay as they were.
- Anyone can edit `stories.json`, so it is read with care: a name on it counts only if capture could have written it (`<id>.svg`, `<id>.txt` or `<title>.md`, in lower case, with no folder), and is deleted only if it is a plain file with exactly that name directly in the output folder, not a link or a folder. A `stories.json` that is broken, a link or a folder is not read and deletes nothing, and the run says so. A broken one or a link is replaced, and the run still exits with 0 if nothing else went wrong; a folder there makes saving the record fail, with exit 1.
- Keep only tuibook's files in the output folder: a run writes over a file of yours that has a name it makes, such as `notes.md` for the title "Notes", or `README.md` for "Readme" on macOS, where file names ignore case.

### Checking that the files are up to date

- `--check` draws every story as a run does, then writes and deletes nothing. It lists each file a run would change, `changed` (different, or a link or folder in its place), `missing` or `left-over` (one a run would delete), `stories.json` included, and exits with 1 if there is any. Run it in CI, so a pull request whose pictures don't match its code fails.
- A failing story makes it exit with 1 too. As a run with a failing story deletes nothing, it then lists no left-over files, and doesn't compare docs pages.
- The same code gives the same bytes on any machine, so files made on a laptop pass `--check` in CI. tuibook's own tests check a set of files committed in `test/committed/` on each CI run.
- `--theme` changes only how the stories are drawn: a run with it saves, records and deletes as any run does. So `--check` passes only with the `--theme` the files were made with; check with the same options you capture with.

## Licence

MIT, in `LICENSE`.
