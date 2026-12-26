# Philosophy

The decisions behind tui-kit and the reason for each. This document replaces ADRs (separate decision records) in this repo. The vocabulary is in [GLOSSARY.md](../GLOSSARY.md).

## Two apps need it, and both switch to it

**Choice:** a component joins only when house and folio both need it, and both switch to it.

**Why:** the kit holds proven shared code, not guesses about what an app might want.

## One component at a time

**Choice:** both apps use a component before work on the next one starts. The order is a dialog with a helper that shortens text by screen width, then shortcut hints, then a one-line text input.

**Why:** what the two apps teach us about one component can shape the next, and nothing sits in the kit half adopted.

## Colours straight from opencode

**Choice:** components take colours straight from the opencode V2 theme, using its token names. The kit has no tokens of its own.

**Why:** that format is already thorough, so a second one would only add a translation layer.

## Glue code follows the same rule

**Choice:** glue code joins the kit only when both apps need it. The exception is a workaround for the opencode package, which lives in the kit from the start.

**Why:** glue code can be a guess like any other code. A workaround answers a known problem in a package both apps will use, so it should be written, and later removed, in one place.

The theme code is the first glue code in the kit: both apps load and switch opencode V2 themes the same way. Its workaround is `resolve.js`, opencode's resolver without the package's import of effect; that import costs about 47 ms and 44 MB at start-up.

## Exact versions

**Choice:** each app installs an exact version of the kit, and pins OpenTUI exactly too.

**Why:** the theme package the kit depends on is released very often and promises no stability, and components depend on how OpenTUI behaves, so an app should change either only on purpose.

## Dependency rules

**Choice:** OpenTUI (`@opentui/core`) is a peer dependency that accepts 0.9.17 and later 0.9 releases, and the kit's own development dependency on it is exact. `@opencode/theme` is a regular dependency at an exact version, the release `resolve.js` was copied from, and the kit re-exports the types apps need from it (`ResolvedTheme`, `ThemeDocument`). Apps override the OpenTUI version that `@opencode/theme` pins for itself with their own.

**Why:** an app and the kit must share one OpenTUI, so the app chooses it, and the kit's tests run on one exact version. A 0.x release can break things, so the range stops before 0.10. `@opencode/theme` is the other way round: `resolve.js` gives what one release of it gives, so the kit, not each app, chooses that release, and an app can't pick one that disagrees with it. The kit loads it only for its types, so it costs an app nothing at run time. This replaces the rule that each app pins `@opencode/theme` itself. Without the override, an app would install a second OpenTUI, for `@opencode/theme`'s types only.

## Default behaviours with overrides

**Choice:** components ship with sensible default behaviours (a dialog closes on Esc) that the app can switch off or decide per key press. Looks are never overridden.

**Why:** if components only drew themselves, each app would repeat the same key handling and get it subtly different. If the behaviour were fixed, it would break cases such as a form with unsaved text.

## Public, on npm

**Choice:** the kit is a public package on npm, `@carlesandres/tui-kit`, and apps install it at an exact version. A version is released through Changesets and published from GitHub Actions with npm's Trusted Publishing and provenance (`docs/releasing.md`).

**Why:** house is public, so anything it depends on must be installable by anyone. A published version replaces the copy script, the pinned commit and the check in each app, and provenance shows the commit and workflow each version was built from. This replaces keeping the kit private, with copies in each app.

## TypeScript source and type files, Bun only

**Choice:** the package ships the kit's source as it is: TypeScript, plus JavaScript where the code is copied from opencode or is an oxlint plugin. Bun runs it; Node can't. The only generated part is the type files (`.d.ts`) in `dist/types/`, written from the source each time the package is packed, and never committed.

**Why:** there is no build to maintain, and what apps run is what is in the repo. The type files exist so that apps don't type-check the kit's source under their own settings: they would have to allow `.ts` import paths (`allowImportingTsExtensions`), and every new strict setting in an app would become the kit's problem. Written at each pack, they can't drift from the source, and `pack:check` makes sure the tarball holds them.

## Postponed

**Choice:** no theme standard, theme checker, theme grades or theme collection for now.

**Why:** sharing components between two apps needs none of them. The 33 themes the kit holds are not such a collection: they are opencode's own themes, unchanged, which both apps already shipped.
