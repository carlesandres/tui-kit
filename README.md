# tui-kit

The private library of [OpenTUI](https://github.com/anomalyco/opentui) components that Carles extracts from his own terminal apps, so they look and behave consistently. The words used here are defined in [GLOSSARY.md](GLOSSARY.md).

`@carlesandres/tui-kit` in [`packages/tui-kit`](packages/tui-kit) holds the theme code both apps share (see [Themes](#themes)) and no components yet. The first components will be, in this order:

1. A dialog, with a helper that shortens text by screen width.
2. Shortcut hints.
3. A one-line text input.

## Principles

- **Two apps or nothing.** A component joins only when house and folio both need it, and both switch to it.
- **One component at a time.** Both apps use a component before work on the next one starts.
- **Colours come from opencode.** Components take them straight from the app's opencode V2 theme, using its token names. The kit has no tokens of its own, and the only themes it holds are opencode's own.
- **Default behaviours, with overrides.** Components do the common thing when the app says nothing (a dialog closes on Esc), and the app can switch that off or decide case by case.
- **Exact versions.** Each app must pin exact versions of `@opencode/theme` and OpenTUI.
- **Private, shipped as source.** The kit is TypeScript source with no build step (and a few JavaScript files: copied opencode code and the lint rule). Each app holds copies of `packages/tui-kit/src/`, made by its own script from a pinned tui-kit commit, and its tests fail if a copy is edited by hand (see [How the apps get the kit](#how-the-apps-get-the-kit)).

The reasons are in [docs/philosophy.md](docs/philosophy.md).

## Themes

`packages/tui-kit/src/theme/` is the glue code between an app and opencode V2 themes. It has no colours of its own.

- `registry.ts` lists the 33 bundled themes, in the order apps cycle through them. Each is parsed only when first used.
- `colors.ts` holds `colors`, the active theme's tokens, which components read directly, and `dialogColors()`, the same tokens for anything that floats over the page, on an opaque background. `setActiveTheme` changes `colors` in place. `colors` is empty until the app sets its starting theme, which each app does when its own theme module loads.
- `resolve.js` turns a theme into its tokens. It is opencode's own resolver from `@opencode/theme`, copied without the package's import of effect, which is slow to load (see `docs/philosophy.md`). `test/resolve.test.ts` checks that it gives exactly what opencode's gives, for every theme and tone.
- `themes-v2/` holds the themes: opencode's own, as opencode ships them. `dev/opencode-themes/` keeps opencode's original files byte for byte (its `README.md` names the release), and `dev/convert-themes.ts` makes `themes-v2/` from them, converting a file in opencode's old format (V1) with `migrateV1NewDesigns` from `@opencode/theme`. Don't edit either folder by hand: `test/convert-themes.test.ts` fails when an original no longer matches its hash in `SHA256SUMS`, or a file in `themes-v2/` differs from what the script makes.

To update a theme, replace its file in `dev/opencode-themes/` with opencode's, update `SHA256SUMS`, and run `bun run --cwd packages/tui-kit themes`. To add one, do the same with its new file, import it in `src/theme/theme-files.js` and list it in `src/theme/registry.ts`.

To move to a new release of `@opencode/theme`, change its version in `packages/tui-kit/package.json`, copy the same functions from its `dist/tui/` into `resolve.js` again and update `OPENCODE_THEME_VERSION`, then run the converter and the tests. Each app pins the same version, and its tests fail until it does. `@opencode/theme` pins its own exact versions of OpenTUI and effect, so every app, and this repo, overrides them with its own; keep those overrides with the app's versions.

`src/lint/oxlint-theme-colors.mjs` is the oxlint rule `theme/no-hard-coded-color`, which fails on a colour written in the code. Each app loads it in its `.oxlintrc.json` and chooses the folders it covers. `bun run test` also runs oxlint with house's rules over the kit's `src/`, `dev/` and `test/`, and the colour rule over `src/`, so the copies pass house's lint.

## How the apps get the kit

Each app copies `packages/tui-kit/src/` from a commit of this repo on GitHub, with its own script, into one folder: `apps/house/src/kit/` in house and `src/kit/` in folio. The script writes `tui-kit.json` beside the copies, with the commit and each file's SHA-256, and the app's tests fail when a file differs from it, is missing or is extra. To change kit code, change it here, merge it, and run the app's script with the new commit.

Folio copies too, though it is private and could depend on this repo: installing a private GitHub repo in folio's CI needs a token that CI doesn't have, and copying in the same way as house keeps one way of working for both apps.

So that the copies pass each app's checks unchanged, kit code compiles under both apps' TypeScript settings and is formatted with oxfmt under house's settings (`.oxfmtrc.json`). `bun run test` checks the format and runs oxlint first.

## Development

Needs [Bun](https://bun.sh) 1.3.14 (see `.bun-version`).

```sh
bun install --frozen-lockfile   # install from the lockfile
bun run typecheck               # type-check every package under house's and folio's strict compiler settings
bun run test                    # check the format and lint, then run the tests
```

New worktrees are set up by `wt switch --create <branch>` through the hooks in `.config/wt.toml`.
