# tui-kit

The private library of [OpenTUI](https://github.com/anomalyco/opentui) components that Carles extracts from his own terminal apps, so they look and behave consistently. The words used here are defined in [GLOSSARY.md](GLOSSARY.md).

**The kit has no components yet.** `@carlesandres/tui-kit` in [`packages/tui-kit`](packages/tui-kit) is an empty package. The first components will be, in this order:

1. A dialog, with a helper that shortens text by screen width.
2. Shortcut hints.
3. A one-line text input.

## Principles

- **Two apps or nothing.** A component joins only when house and folio both need it, and both switch to it.
- **One component at a time.** Both apps use a component before work on the next one starts.
- **Colours come from opencode.** Components take them straight from the app's opencode V2 theme, using its token names. The kit has no themes or tokens of its own.
- **Default behaviours, with overrides.** Components do the common thing when the app says nothing (a dialog closes on Esc), and the app can switch that off or decide case by case.
- **Exact versions.** Each app must pin exact versions of `@opencode/theme` and OpenTUI.
- **Private, shipped as source.** The kit is TypeScript source with no build step. Folio can depend on it; house, which is public, will get copies made by a script that is planned but not written yet.

The reasons are in [docs/philosophy.md](docs/philosophy.md).

## Development

Needs [Bun](https://bun.sh) 1.3.14 (see `.bun-version`).

```sh
bun install --frozen-lockfile   # install from the lockfile
bun run typecheck               # type-check every package under House's strict compiler settings
```

New worktrees are set up by `wt switch --create <branch>` through the hooks in `.config/wt.toml`.
