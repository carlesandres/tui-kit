# tui-kit

"shadcn/ui for terminal apps": a theme framework and a small set of components for terminal apps built with [OpenTUI](https://github.com/sst/opentui), delivered as an installed library. The words used here are defined in [GLOSSARY.md](GLOSSARY.md).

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

A theme holds:

- `mode`: `"dark"` or `"light"`.
- Five surfaces, each with `bg`, `text` and `muted`: `background`, `panel`, `overlay`, `selection`, `primary`.
- Four accents: `accent`, `success`, `warning`, `error`. Accents may be used on any surface except `selection` and `primary`.
- Two text styles, each with `color` and `emphasis` (a list of `bold`, `dim`, `italic`, `underline`): `title`, `strong`.
- `border` and `borderStrong`.
- `scrim`, the dimmed backdrop behind an overlay.

Colours are exact hex values: `#rrggbb`, or `#rrggbbaa` when a colour needs transparency. `defineTheme` accepts a theme only when it is complete, directly or through `extends`. Otherwise it throws a `ThemeError` that names every missing, unknown or malformed token, with a "did you mean" hint for typos.

### Theme rules

An official theme must:

1. be complete, with nothing extra;
2. declare dark or light;
3. give text and muted text at least 4.5:1 contrast on their own surface;
4. give each accent at least 4.5:1 on `background`, `panel` and `overlay`;
5. give the strong border at least 3:1 against the surfaces it sits on (`background`, `panel`, `overlay`);
6. use only solid colours, except `scrim`;
7. give the `selection` background at least 3:1 against `background`, `panel` and `overlay`, so a selected item stands out.

`packages/tui-theme/test/theme-rules.test.ts` checks them on every official theme.

## Development

Needs [Bun](https://bun.sh) 1.3.14 (see `.bun-version`).

```sh
bun install --frozen-lockfile   # install from the lockfile
bun test                        # all tests
bun run typecheck               # type-check every package under House's strict compiler settings
```

New worktrees are set up by `wt switch --create <branch>` through the hooks in `.config/wt.toml`.
