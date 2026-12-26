---
"@carlesandres/tui-kit": minor
---

Apps can now show `Dialog`, a window over the dimmed page with its title, an optional detail, rules and a row for key hints, in the theme's dialog colours. It closes on Esc unless the app switches that off or decides per key, and while it is open no key but ctrl+c reaches the screen behind it, so house and folio can replace their own dialogs with it. `truncateText` shortens text to a number of terminal cells, counting wide characters and emoji as OpenTUI draws them. The kit now needs `@opentui/react` (0.9.17 or a later 0.9) and `react` (19.2 or later) beside `@opentui/core`.
