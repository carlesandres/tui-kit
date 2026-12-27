---
"@carlesandres/tui-kit": minor
---

Apps can now show `Dialog`, a window over the dimmed page with its title, an optional detail, rules and a row for key hints, in the theme's dialog colours. It closes on Esc unless the app switches that off or decides per key, and while it is open no key but ctrl+c reaches the screen behind it, so house and folio can replace their own dialogs with it. The title sits inside the frame, or in its top border with `titlePosition="border"`; `hintsAlignment="right"` puts the hints on the right; and the dialog stays `marginY` rows (2 by default) clear of the terminal's top and bottom edges, cutting content that doesn't fit while the title and hints stay. `truncateText` shortens text to a number of terminal cells, counting wide characters and emoji as OpenTUI draws them. The kit now needs `@opentui/react` (0.9.17 or a later 0.9) and `react` (19, from 19.2) beside `@opentui/core`.
