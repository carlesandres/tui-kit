---
"@carlesandres/tui-kit": minor
---

First release on npm. The kit holds the theme code house and folio share: the 33 opencode V2 themes, `colors` and `dialogColors()` for the active theme, `setActiveTheme`, and the lint rule `theme/no-hard-coded-color`. Reading `colors` before `setActiveTheme` now fails with an error that says so, and the lint rule no longer reports names such as `cfg` and `dbg`.
