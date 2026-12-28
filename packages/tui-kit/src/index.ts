export type { ResolvedTheme, ThemeDocument } from "@opencode/theme/tui"
export { Dialog, type DialogProps } from "./dialog/Dialog.tsx"
export { truncateText } from "./text/truncate-text.ts"
export { colors, dialogColors, setActiveTheme } from "./theme/colors.ts"
export { getThemeDefinition, isThemeId, themeDefinitions } from "./theme/registry.ts"
export { OPENCODE_THEME_VERSION, resolveThemeDocument, themeModes } from "./theme/resolve.js"
export type { ThemeDefinition, Tone } from "./theme/types.ts"
// Throwaway proof for TUI-44.
