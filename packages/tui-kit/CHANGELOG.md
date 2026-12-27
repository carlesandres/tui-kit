# @carlesandres/tui-kit

## 0.2.1

### Patch Changes

- Dragging the mouse over a `Dialog`'s title, its detail, the ` · ` between them or the spaces around a title in the top border now selects nothing, so an app that copies what the mouse selects no longer copies the title, and the notice about that copy no longer closes the dialog. Text the app passes as children or hints can still be selected as before.

## 0.2.0

### Minor Changes

- Apps can now show `Dialog`, a window over the dimmed page with its title, an optional detail, rules and a row for key hints, in the theme's dialog colours. It closes on Esc unless the app switches that off or decides per key, and while it is open no key but ctrl+c reaches the screen behind it, so house and folio can replace their own dialogs with it. The title sits inside the frame, or in its top border with `titlePosition="border"`; `hintsAlignment="right"` puts the hints on the right; and the dialog stays `marginY` rows (2 by default) clear of the terminal's top and bottom edges, cutting content that doesn't fit while the title and hints stay. `truncateText` shortens text to a number of terminal cells, counting wide characters and emoji as OpenTUI draws them. The kit now needs `@opentui/react` (0.9.17 or a later 0.9) and `react` (19, from 19.2) beside `@opentui/core`.

## 0.1.0

### Minor Changes

- First release on npm. The kit holds the theme code house and folio share: the 33 opencode V2 themes, `colors` and `dialogColors()` for the active theme, `setActiveTheme`, and the lint rule `theme/no-hard-coded-color`. Reading `colors` before `setActiveTheme` now fails with an error that says so, and the lint rule no longer reports names such as `cfg` and `dbg`.
