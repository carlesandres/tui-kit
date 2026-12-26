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

**Choice:** each app must pin exact versions of `@opencode/theme` and OpenTUI.

**Why:** the theme package is released very often and promises no stability, so an app should change version only on purpose. Components also depend on how OpenTUI behaves, so the same care applies there.

## Default behaviours with overrides

**Choice:** components ship with sensible default behaviours (a dialog closes on Esc) that the app can switch off or decide per key press. Looks are never overridden.

**Why:** if components only drew themselves, each app would repeat the same key handling and get it subtly different. If the behaviour were fixed, it would break cases such as a form with unsaved text.

## Private for now

**Choice:** the kit stays private. Both apps hold copies instead: a script in each app copies `packages/tui-kit/src/` from a pinned tui-kit commit, and the app's tests (its automatic checks) fail if the copies are edited by hand.

**Why:** house is public, and depending on a private package would break its builds for everyone else. Folio is private and could depend on the kit, but its CI would need a token to install a private GitHub repo, and one way of working for both apps is simpler. The pinned commit and the check stop the copies from drifting away from the kit.

## TypeScript source, no build step

**Choice:** the kit ships its source as it is: TypeScript, plus JavaScript where the code is copied from opencode or is an oxlint plugin.

**Why:** there is no build to maintain, and the files copied into house are the same ones written here.

## Postponed

**Choice:** no theme standard, theme checker, theme grades or theme collection for now.

**Why:** sharing components between two apps needs none of them. The 33 themes the kit holds are not such a collection: they are opencode's own themes, unchanged, which both apps already shipped.
