# Philosophy

The principles tui-kit follows, the options considered for each, and why each choice was made. This document replaces ADRs in this repo. The vocabulary is in [GLOSSARY.md](../GLOSSARY.md).

## The token rule

**Choice:** components never carry a colour or emphasis of their own. Every visual value comes from a token, and kit components have no colour or emphasis props. Border shapes and spacing stay inside components; the rule covers colour and emphasis only.

**Options considered:**

- *Colour props on components* (as most terminal UI libraries do). Flexible, but every app can hard-code a colour that breaks in light mode, and apps drift apart again.
- *Per-instance style overrides.* Same problem, one step removed: the theme stops being the single source of the look.
- *Tokens only* (chosen). An app's whole look comes from one theme, a new theme restyles every app, and the rule can be checked by a test instead of by review.

**Cost:** an app that needs another look must ask for a variant or a token instead of passing a colour. The token list stays small because a token joins it only when a kit component uses it.

## Default behaviours with overrides

**Choice:** components ship with sensible default behaviours (a dialog closes on Esc) that the app can switch off or decide per key press. Looks are never overridden.

**Options considered:**

- *Display-only components*, with the app wiring every key. Simple for the kit, but each app repeats the same wiring and gets it subtly different.
- *Fixed behaviour with no override.* Consistent, but breaks the cases that need it, such as a dialog that must not be dismissed or a form with unsaved text.
- *Defaults with overrides* (chosen). The common case needs no code, and the uncommon one is one prop away.

## An installed library, not copied code

**Choice:** apps install tui-kit as a dependency instead of copying component source into each app.

**Options considered:**

- *Copy the source into each app.* Each app can edit components freely, but the copies drift, and a fix or a new theme has to be applied to every app by hand, which is the problem tui-kit exists to solve.
- *An installed library* (chosen). A fix or a new theme reaches every app with an upgrade. Apps adapt components through variants, overrides and themes instead of by editing them.

Until the kit is published, an app depends on it through a local folder link.

## A root wrapper instead of "no provider"

**Choice:** one root wrapper, `<TuiKit theme={...} keymap={...}>`, sets the theme and creates a default keymap; an app with its own keymap passes it in.

**Options considered:**

- *No provider:* pass the theme to every component, or read it from a module-level global. Passing it everywhere is noisy; a global makes switching theme at run time and testing two themes side by side awkward.
- *A root wrapper* (chosen). Setup is one line, the theme can switch at run time, and default behaviours have a keymap to attach to without extra setup.

## The theme format

**Choice:** a theme is a plain object checked by `createTheme`. Surfaces are nested (`panel.bg`, `panel.text`, `panel.mutedText`), `title` and `strong` are lists of emphasis with no colour, and colours are exact hex strings (`#rrggbb`, or `#rrggbbaa` for transparency).

**Why:**

- Nesting by surface keeps a surface's text next to its background, which is what the contrast rules compare, and lets an extension change one field of one surface.
- Each surface has its own `mutedText`, because one muted colour cannot be readable on both the normal background and a selected row. The selected row has to stand out from the background, so a grey that reads well on one is lost on the other.
- `title` and `strong` hold no colour for the same reason: a fixed colour that reads well on a panel can be unreadable on a selected row. They take the text colour of the surface they sit on.
- Colours are strings with their own `Color` type, so terminal palette colours (such as the terminal's own blue) can be added later as another string form without changing the shape of a theme.
- `createTheme` checks at run time as well as through types, so a theme written in JavaScript, loaded from a file or built with a cast gets the same errors, named by token.
