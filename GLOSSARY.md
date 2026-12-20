# tui-kit

A theme framework and a small set of components for terminal apps built with OpenTUI. It exists so that an app's whole look comes from one theme, and a new theme restyles every app without touching a component.

## Language

### Theming

**Token**:
A name for one visual job, such as the muted text on a panel. A token has no fixed value; a theme gives it one.
_Avoid_: Style, colour variable, CSS variable

**Theme**:
A complete set of values for every token, in one mode (dark or light).
_Avoid_: Palette, colour scheme, skin

**Official theme**:
A theme that ships with tui-kit. Every official theme must pass the theme rules.
_Avoid_: Built-in theme, default theme, accepted theme

**Theme rules**:
The conditions a theme must meet to be official, such as completeness and minimum contrast.
_Avoid_: Guidelines, audit, lint

**Token rule**:
Components never carry a colour or emphasis of their own; every visual value comes from a token.
_Avoid_: Styling rule, no-inline-styles

**Surface**:
A kind of area that content sits on, such as the app background, a panel, a quiet fill, or the selected row. Each surface defines its own background, text and muted text.
_Avoid_: Layer, container, background

**Tone**:
A named way for text to look on its surface, such as muted text, a warning or a title.
_Avoid_: Text colour, text style, variant

**Accent**:
A colour that carries meaning, for text, glyphs and lines: accent, success, warning or error.
_Avoid_: Status colour, semantic colour

**Emphasis**:
Bold, dim, italic or underline applied to text. It holds no colour.
_Avoid_: Attributes, font style, weight

**Scrim**:
The dimmed backdrop drawn behind an overlay.
_Avoid_: Backdrop, mask, overlay background

### Components

**Building block**:
A themed text or themed surface that an app uses for its own content, so the app also follows the token rule.
_Avoid_: Primitive, base component

**Default behaviour**:
What a component does with a key when the app says nothing, such as a dialog closing on Esc.
_Avoid_: Built-in action, auto behaviour, magic

**Override**:
An app's replacement or switch-off of a default behaviour. Looks are never overridden; they change only through a variant or a theme.
_Avoid_: Customisation, escape hatch, style override

**Variant**:
A named alternative look of a component, such as a danger modal, expressed only through tokens.
_Avoid_: Tone (reserved for text), style prop, override
