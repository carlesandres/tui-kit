# tui-kit

The words used in this repo: tui-kit, a library of components for terminal apps built with OpenTUI, published on npm as `@carlesandres/tui-kit`, and tuibook, a Storybook for such components.

## Language

### Apps and themes

**House** and **folio**:
The two terminal apps by Carles that share the kit. House is public; folio is private.

**opencode V2 theme**:
A set of colours in the second version of the theme format of opencode, a terminal coding agent. The npm package `@opencode/theme` defines the format and its token names.
_Avoid_: Kit theme, palette, skin

**Tone**:
The dark or light version of an opencode V2 theme. A theme with only one uses it for both. opencode calls it a mode, so code copied from opencode, and `themeModes`, keep that word.
_Avoid_: Mode, variant

**Glue code**:
Small code that connects an app to opencode V2 themes.
_Avoid_: Adapter, theme layer

**Package**:
What one library in this repo publishes on npm: its TypeScript source, its type files, README and licences. There are two: the kit, `@carlesandres/tui-kit`, which apps install at an exact version, and tuibook, which projects install as a development dependency.
_Avoid_: Build, bundle, dist

**Type files**:
The type declaration files (`.d.ts`) in the package, generated when it is packed, which apps type-check against instead of the package's source.
_Avoid_: Typings, declarations, build output

### Components

**Dialog**:
A window over the page, centred, with the page dimmed behind it, that takes the keys while it is open. It has a title, an optional detail, its content, and a hints row. The title sits inside the frame, on its own row over a rule, or in the frame's top border.
_Avoid_: Modal, ModalFrame, popup, overlay

**Detail**:
The short text after a dialog's title, such as the name of the file it acts on, shortened to the room the title leaves.
_Avoid_: Subtitle, title detail

**Hints row**:
The last row of a dialog, under a rule, for the keys it takes. The app fills it, and chooses whether it sits on the left or the right.
_Avoid_: Footer, shortcut bar

**Margin**:
The rows a dialog leaves free above and below it, counted from the terminal's edges, so that its border never sits on the line under a header or above a footer. Content that doesn't fit inside is cut.
_Avoid_: Padding, gap, inset

**Dim layer**:
The page's own background, partly see-through, drawn between the page and an open dialog.
_Avoid_: Scrim, backdrop, overlay

**Cell**:
One character position on the terminal. Wide characters, such as Chinese or Japanese ones and most emoji, take two; `truncateText` measures text in cells.
_Avoid_: Column, character (for widths)

**Building block**:
A text or area that takes its colours from the opencode V2 theme, which an app uses for its own content.
_Avoid_: Primitive, base component

**Default behaviour**:
What a component does with a key when the app says nothing, such as a dialog closing on Esc.
_Avoid_: Built-in action, auto behaviour, magic

**Override**:
An app's replacement or switch-off of a default behaviour. Looks are never overridden; they change only through a variant or the opencode V2 theme.
_Avoid_: Customisation, escape hatch, style override

**Variant**:
A named alternative look of a component, such as a danger dialog, with colours only from the opencode V2 theme.
_Avoid_: Style prop, override

### Stories

**Story**:
One component shown in one situation, such as a dialog whose title is too long to fit. A story is a situation, not a look: one variant can appear in many stories.
_Avoid_: Variant, example, demo, fixture

**Story file**:
A `*.stories.tsx` file with one meta, which sets what its stories share, such as the component and its args, and one named export per story.
_Avoid_: Fixture file, examples

**Decorator**:
A function that wraps a story to draw something around it, such as a theme or a page behind a dialog. The config, the story file and the story can each have some.
_Avoid_: Wrapper, provider

**Story browser**:
tuibook's terminal app for looking through live stories.
_Avoid_: Gallery, viewer, explorer

**Capture**:
tuibook's command that draws every story and saves a picture of each, and a docs page for each component. With `--check`, it only checks that they are up to date.
_Avoid_: Snapshot, screenshot, export

**Docs page**:
The Markdown file that capture writes for each component, named after its title, with the name, description and picture of each of its stories.
_Avoid_: Page (the screen behind a dialog), story page, doc

**Story host**:
The small program that draws one story full screen.
_Avoid_: Runner, preview, child
