# tui-kit

The words used in this private library of components for terminal apps built with OpenTUI.

## Language

### Apps and themes

**House** and **folio**:
The two terminal apps by Carles that share the kit. House is public; folio is private.

**opencode V2 theme**:
A set of colours in the second version of the theme format of opencode, a terminal coding agent. The npm package `@opencode/theme` defines the format and its token names.
_Avoid_: Kit theme, palette, skin

**Tone**:
The dark or light version of an opencode V2 theme. A theme with only one uses it for both. opencode calls it a mode, so code copied from opencode, and `themeModes`, keep that word.
_Avoid_: Mode, variant

**Glue code**:
Small code that connects an app to opencode V2 themes.
_Avoid_: Adapter, theme layer

**Copies**:
The kit files an app holds, made by the app's script from a pinned tui-kit commit and never edited by hand.
_Avoid_: Vendored kit, fork

### Components

**Building block**:
A text or area that takes its colours from the opencode V2 theme, which an app uses for its own content.
_Avoid_: Primitive, base component

**Default behaviour**:
What a component does with a key when the app says nothing, such as a dialog closing on Esc.
_Avoid_: Built-in action, auto behaviour, magic

**Override**:
An app's replacement or switch-off of a default behaviour. Looks are never overridden; they change only through a variant or the opencode V2 theme.
_Avoid_: Customisation, escape hatch, style override

**Variant**:
A named alternative look of a component, such as a danger dialog, with colours only from the opencode V2 theme.
_Avoid_: Style prop, override
