# @carlesandres/tui-kit

Shared code for terminal apps built with [OpenTUI](https://github.com/anomalyco/opentui) and coloured by opencode V2 themes. It holds the theme code that [house](https://github.com/carlesandres/house) and folio share, and no components yet:

- the 33 themes opencode ships, in its V2 format (`themeDefinitions`, `getThemeDefinition`, `isThemeId`);
- `colors`, the active theme's tokens, `dialogColors()` for anything that floats over the page, and `setActiveTheme` to change both;
- `resolveThemeDocument` and `themeModes`, opencode's own resolver without its slow import of effect;
- the oxlint rule `theme/no-hard-coded-color`, which fails on a colour written in an app's code;
- the types `ResolvedTheme`, `ThemeDocument`, `ThemeDefinition` and `Tone`.

## Bun only

The package ships its TypeScript source, and [Bun](https://bun.sh) 1.3.14 or later runs it as it is. Node can't run it. Your type checker reads the type files in `dist/types/` instead of the source, so the kit's code is never checked under your settings, and you don't need `allowImportingTsExtensions`.

## Install

Install an exact version, with OpenTUI 0.9.17 or a later 0.9 release:

```sh
bun add --exact @carlesandres/tui-kit @opentui/core
```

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
