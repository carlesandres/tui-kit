# tui-kit

The library of [OpenTUI](https://github.com/anomalyco/opentui) components that Carles extracts from his own terminal apps, so they look and behave consistently. Apps install it from npm as [`@carlesandres/tui-kit`](packages/tui-kit/README.md). The words used here are defined in [GLOSSARY.md](GLOSSARY.md).

`@carlesandres/tui-kit` in [`packages/tui-kit`](packages/tui-kit) holds the theme code both apps share (see [Themes](#themes)) and its first component, the dialog (see [Dialog](#dialog)). The next components will be, in this order:

1. Shortcut hints.
2. A one-line text input.

[`tuibook`](packages/tuibook) is the repo's second package: a Storybook for terminal components built with OpenTUI and its React renderer. It has the story format, a helper that draws a story in a test, and a command that saves a picture of each story and a docs page for each component, and checks that they are up to date. Projects install it from npm as [`tuibook`](packages/tuibook/README.md).

## Principles

- **Two apps or nothing.** A component joins only when house and folio both need it, and both switch to it. Tools for developing and documenting components don't need two apps, because no app installs them.
- **One component at a time.** Both apps use a component before work on the next one starts.
- **A component joins with its stories.** Its first pull request adds a story for each situation it handles, and their pictures in the docs.
- **Colours come from opencode.** Components take them straight from the app's opencode V2 theme, using its token names. The kit has no tokens of its own, and the only themes it holds are opencode's own.
- **Default behaviours, with overrides.** Components do the common thing when the app says nothing (a dialog closes on Esc), and the app can switch that off or decide case by case.
- **Exact versions.** Each app installs an exact version of the kit and of OpenTUI. The kit sets the version of `@opencode/theme`.
- **Public, shipped as source, Bun only.** The package is the kit's TypeScript source, which Bun runs as it is (and a few JavaScript files: copied opencode code and the lint rule). The only generated files are its type files (`.d.ts`), made when it is packed (see [How the apps get the kit](#how-the-apps-get-the-kit)).

The reasons are in [docs/philosophy.md](docs/philosophy.md).

## Themes

`packages/tui-kit/src/theme/` is the glue code between an app and opencode V2 themes. It has no colours of its own.

- `registry.ts` lists the 33 bundled themes, in the order apps cycle through them. Each is parsed only when first used.
- `colors.ts` holds `colors`, the active theme's tokens, which components read directly, and `dialogColors()`, the same tokens for anything that floats over the page, on an opaque background. `setActiveTheme` changes `colors` in place. `colors` is empty until the app sets its starting theme, which each app does when its own theme module loads; reading a token before that fails with an error that says to call `setActiveTheme` first.
- `resolve.js` turns a theme into its tokens. It is opencode's own resolver from `@opencode/theme`, copied without the package's import of effect, which is slow to load (see `docs/philosophy.md`). `test/resolve.test.ts` checks that it gives exactly what opencode's gives, for every theme and tone.
- `themes-v2/` holds the themes: opencode's own, as opencode ships them. `dev/opencode-themes/` keeps opencode's original files byte for byte (its `README.md` names the release), and `dev/convert-themes.ts` makes `themes-v2/` from them, converting a file in opencode's old format (V1) with `migrateV1NewDesigns` from `@opencode/theme`. Don't edit either folder by hand: `test/convert-themes.test.ts` fails when an original no longer matches its hash in `SHA256SUMS`, or a file in `themes-v2/` differs from what the script makes.

To update a theme, replace its file in `dev/opencode-themes/` with opencode's, update `SHA256SUMS`, and run `bun run --cwd packages/tui-kit themes`. To add one, do the same with its new file, import it in `src/theme/theme-files.js` and list it in `src/theme/registry.ts`.

To move to a new release of `@opencode/theme`, change its version in `packages/tui-kit/package.json`, copy the same functions from its `dist/tui/` into `resolve.js` again and update `OPENCODE_THEME_VERSION`, then run the converter and the tests, and add a changeset: apps get the new release with the kit's next version. `@opencode/theme` pins its own exact versions of OpenTUI and effect, so this repo overrides them with its own, and each app overrides its OpenTUI (see the package's README); keep the overrides with the versions in use.

`src/lint/oxlint-theme-colors.mjs` is the oxlint rule `theme/no-hard-coded-color`, which fails on a colour written in the code. Each app loads it in its `.oxlintrc.json` and chooses the folders it covers. `bun run test` also runs oxlint with house's rules over the kit's `src/`, `dev/` and `test/`, and the colour rule over `src/`.

## Dialog

`packages/tui-kit/src/dialog/` is the dialog, a React component for `@opentui/react`, which both apps use. It draws a window over the page, with the page dimmed behind it: house's look outside, folio's inside (the title inside the frame with an optional detail, a rule, the content, a rule, and a row for key hints). An app can set the title into the top border instead, as house's command palette does, and put the hints on the right. The frame stays 2 rows, or the app's `marginY`, clear of the terminal's top and bottom edges, and cuts content that doesn't fit. Its colours are the theme's dialog tokens, `dialogColors()`; the dimming is the page's own background, partly see-through, because V2 has no token for it.

- `Dialog.tsx` is the look. `test/dialog-look.test.tsx` checks it at 80x24 against a text snapshot, its colours token by token, a theme change while it is open, and narrow and wide terminals. `test/dialog-options.test.tsx` checks the title in the border and the hints on the right, and `test/dialog-height.test.tsx` the height limit, with short and long content, a resize and a very short terminal.
- `dialog-keys.ts` keeps keys away from the screen behind: while a dialog is open, keys go to the app's `onKey`, then to Esc, which closes it by default, then to the element focused inside it, and never to the app's other key handlers. ctrl+c is left alone. Why, and what it doesn't cover, is in `docs/philosophy.md`. `test/dialog-keys.test.tsx` covers each case, with a screen behind that handles keys itself.
- `stories/dialog.stories.tsx` holds the dialog's stories, each over a made-up page of recipes, with the title inside and in the border, the hints on the left and right, content that is too long, a narrow terminal and a name being typed. `test/stories.test.ts` checks that no two of them give the same picture.
- `src/text/truncate-text.ts` is `truncateText`, which shortens text to a number of terminal cells, counting wide characters and emoji as OpenTUI draws them. The dialog shortens its title and detail with it, and apps use it for their own text.

The kit's stories are drawn with tuibook, a development dependency of the kit. `packages/tui-kit/stories.config.tsx` lists three of the kit's themes, each in one tone, that they can be drawn in (the stories use nord, dark, unless they name another; `tuibook capture --theme` draws them all in one), makes the chosen one active before each story, and sends the pictures to [`docs/stories`](docs/stories), where each component has its docs page, such as [the dialog's](docs/stories/dialog.md). The stories and the config sit outside `src/`, so they never ship. `bun run --cwd packages/tui-kit stories` saves the pictures again after a change; the kit's `bun run test` fails while they are out of date. The pictures in the kit's README link to the files on `main`, so that npm shows them too.

`bun run --cwd packages/tui-kit dev/dialog-demo.tsx [theme] [tone] [rename|delete|pick] [border] [right]` opens a small app with made-up content, for looking at the dialog in a real terminal. It isn't shipped.

## How the apps get the kit

Apps install the package from npm at an exact version (`bun add --exact @carlesandres/tui-kit`), and update it on purpose. It ships `src/` as it is, the type files in `dist/types/`, the README and the licences, and nothing else. `dev/build-types.ts` writes the type files: npm runs it before packing (`prepack`), and the release runs it itself, because it packs with `--ignore-scripts`.

`bun run --cwd packages/tui-kit pack:check` (`dev/check-pack.ts`) packs the kit as the release does and checks the tarball from outside the repo: its files, then a throwaway app that installs it, runs it with Bun, draws the dialog and closes it with Esc, type-checks against its type files under stricter settings than the kit's and without `allowImportingTsExtensions`, and loads the lint rule. CI runs it on every pull request that changes more than docs.

## Development

Needs [Bun](https://bun.sh) 1.3.14 (see `.bun-version`). CI runs `pack:check` for every package in `packages/`.

```sh
bun install --frozen-lockfile   # install from the lockfile
bun run typecheck               # type-check every package under strict compiler settings
bun run test                    # check the format and lint, then run the tests
bun run --cwd packages/tui-kit stories      # save the pictures and docs pages of the kit's stories
bun run --cwd packages/tui-kit pack:check   # pack the kit and check it from a throwaway app
bun run --cwd packages/tuibook pack:check   # pack tuibook and check it from a throwaway project
bun run changeset               # write a release note for the next version
```

## Releases

Each package has its own version and changelog. A pull request that changes what apps install adds a changeset, a release note in `.changeset/` that names the packages it changes (`bun run changeset`, or by hand); other changes need none. `.github/workflows/release.yml` turns pending changesets into a version pull request, and merging it publishes each package whose version it changed to npm, with provenance from a package's second version on (the first is published by hand), and tags it: `v0.3.0` for the kit, `tuibook@0.1.0` for tuibook. `dev/release.ts` makes the release's choices for each package. The steps, and what to do when one fails, are in [docs/releasing.md](docs/releasing.md).

New worktrees are set up by `wt switch --create <branch>` through the hooks in `.config/wt.toml`.
