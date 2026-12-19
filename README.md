# tui-kit

A component library and design system for terminal applications built with [OpenTUI](https://github.com/sst/opentui). Apps install it as a dependency. The words used here are defined in [GLOSSARY.md](GLOSSARY.md).

## Principles

- **One theme is the whole look.** A theme gives a value to every token; a new theme restyles every app without touching a component.
- **The token rule.** Components never carry a colour or emphasis of their own. Every visual value comes from a token, so nothing can hard-code a colour that breaks in light mode.
- **Default behaviours, with overrides.** Components do the common thing when the app says nothing (a dialog closes on Esc), and the app can switch that off or decide case by case. Looks are never overridden; they change only through a variant or a theme.
- **Themes are checked.** Every official theme passes the theme rules (completeness and minimum contrast), enforced by a test.
- **An installed library, not copied code.** Apps depend on the kit, so a fix or a new theme reaches all of them at once.
- **Small on purpose.** A token joins the list only when a kit component uses it. Packages ship as TypeScript source with no build step.

Why each of these was chosen over the alternatives is in [docs/philosophy.md](docs/philosophy.md).

## Packages

| Package | What it holds |
| --- | --- |
| [`@carlesandres/tui-theme`](packages/tui-theme) | `defineTheme` and the two official themes, `defaultDark` and `defaultLight`. Pure TypeScript, no React or OpenTUI. |
| `@carlesandres/tui-kit` | The components. Empty for now. |

## Themes

```ts
import { defaultDark, defineTheme } from "@carlesandres/tui-theme";

// Extend a complete theme and change only what differs.
const dusk = defineTheme({
	extends: defaultDark,
	accent: "#ffb86c",
	panel: { bg: "#1a1c24" },
});
```

A theme gives a value to every token in the next section. Colours are exact hex values: `#rrggbb`, or `#rrggbbaa` for `scrim`, the only token that may be translucent. `defineTheme` accepts a theme only when it is complete, directly or through `extends`. Otherwise it throws a `ThemeError` that names every missing, unknown or malformed token, with a "did you mean" hint for typos. It checks that each colour is valid hex, not that `scrim` is the only translucent one.

An extension can change one field of a surface and keep the rest. Every other token is replaced as a whole, including the lists in `title` and `strong`.

## Tokens

| Token | What it is for |
| --- | --- |
| `mode` | Whether the theme is dark or light: `"dark"` or `"light"`. |
| `background` | Surface. The base fill of the app, behind everything. |
| `panel` | Surface. A raised area inside the app, such as a pane or sidebar. |
| `overlay` | Surface. A floating area over the app, such as a dialog or menu. |
| `muted` | Surface. A quiet fill that sets an area apart without a border, such as a table header, status bar, input field, key hint, or the selected row of a list that does not have focus. |
| `selection` | Surface. The item the keyboard is on, such as the selected row or focused option. |
| `primary` | Surface. The main action, such as the default button. |
| `accent` | Links, the outline of the focused pane or input, the active marker. Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface. |
| `success` | Text, glyphs and lines for a good result. Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface. |
| `warning` | Text, glyphs and lines for something that needs care. Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface. |
| `error` | Text, glyphs and lines for a failure. Allowed on `background`, `panel`, `overlay` and `muted`; on `selection` and `primary`, use the `text` of that surface. |
| `title` | Emphasis for a heading. |
| `strong` | Emphasis for important text inside a row or sentence. |
| `border` | Quiet lines, such as separators and the outline of a panel. May be low contrast. |
| `borderStrong` | Lines that must be seen, such as the outline of an input or dialog. |
| `scrim` | The dimmed backdrop behind an overlay. The only token that may be translucent. |

`title` and `strong` are lists of emphasis (`bold`, `dim`, `italic`, `underline`) and hold no colour. Their colour is the `text` of the surface they sit on.

A surface is a fill that content sits on. Each one has three fields:

| Field | What it is for |
| --- | --- |
| `bg` | The fill of the area. |
| `text` | Normal text on this fill. |
| `mutedText` | Less important text on this fill, such as a hint or a description. |

A component takes the text and the fill of one cell from the same surface. A list row, for example, picks one surface and uses it for everything in the row:

```tsx
const selectedRow = listHasFocus ? theme.selection : theme.muted;
const row = isSelected ? selectedRow : theme.background;

<box backgroundColor={row.bg}>
	<text fg={row.text}>Buy milk</text>
	<text fg={row.mutedText}>due today</text>
</box>;
```

## Theme rules

An official theme must:

1. be complete, with nothing extra;
2. declare dark or light;
3. give `text` and `mutedText` at least 4.5:1 contrast on their own surface, for all six surfaces;
4. give each accent at least 4.5:1 on `background`, `panel`, `overlay` and `muted`;
5. give the strong border at least 3:1 against the surfaces it sits on (`background`, `panel`, `overlay`, `muted`);
6. use only solid colours, except `scrim`;
7. give the `selection` background at least 3:1 against `background`, `panel`, `overlay` and `muted`, so a selected item stands out.

`packages/tui-theme/test/theme-rules.test.ts` checks them on every official theme.

## Development

Needs [Bun](https://bun.sh) 1.3.14 (see `.bun-version`).

```sh
bun install --frozen-lockfile   # install from the lockfile
bun test                        # all tests
bun run typecheck               # type-check every package under House's strict compiler settings
```

New worktrees are set up by `wt switch --create <branch>` through the hooks in `.config/wt.toml`.
