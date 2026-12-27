---
"@carlesandres/tui-kit": patch
---

Dragging the mouse over a `Dialog`'s title, its detail, the ` · ` between them or the spaces around a title in the top border now selects nothing, so an app that copies what the mouse selects no longer copies the title, and the notice about that copy no longer closes the dialog. Text the app passes as children or hints can still be selected as before.
