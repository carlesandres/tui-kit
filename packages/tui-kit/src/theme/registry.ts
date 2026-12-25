/**
 * The bundled themes, in opencode's V2 format: opencode's own themes (MIT, see LICENSE-OPENCODE), made
 * by tui-kit's packages/tui-kit/dev/convert-themes.ts. To add one, see "Themes" in tui-kit's README.
 */
import type { ThemeDocument } from "@opencode/theme/tui"
import { themeFiles } from "./theme-files.js"
import type { ThemeDefinition } from "./types.ts"

const bundled: readonly { readonly id: string; readonly name: string }[] = [
	{ id: "aura", name: "Aura" },
	{ id: "ayu", name: "Ayu" },
	{ id: "carbonfox", name: "Carbonfox" },
	{ id: "catppuccin", name: "Catppuccin" },
	{ id: "catppuccin-frappe", name: "Catppuccin Frappe" },
	{ id: "catppuccin-macchiato", name: "Catppuccin Macchiato" },
	{ id: "cobalt2", name: "Cobalt2" },
	{ id: "cursor", name: "Cursor" },
	{ id: "dracula", name: "Dracula" },
	{ id: "everforest", name: "Everforest" },
	{ id: "flexoki", name: "Flexoki" },
	{ id: "github", name: "Github" },
	{ id: "gruvbox", name: "Gruvbox" },
	{ id: "kanagawa", name: "Kanagawa" },
	{ id: "lucent-orng", name: "Lucent Orng" },
	{ id: "material", name: "Material" },
	{ id: "matrix", name: "Matrix" },
	{ id: "mercury", name: "Mercury" },
	{ id: "monokai", name: "Monokai" },
	{ id: "nightowl", name: "Nightowl" },
	{ id: "nord", name: "Nord" },
	{ id: "one-dark", name: "One Dark" },
	{ id: "opencode", name: "Opencode" },
	{ id: "orng", name: "Orng" },
	{ id: "osaka-jade", name: "Osaka Jade" },
	{ id: "palenight", name: "Palenight" },
	{ id: "rosepine", name: "Rosepine" },
	{ id: "solarized", name: "Solarized" },
	{ id: "synthwave84", name: "Synthwave84" },
	{ id: "tokyonight", name: "Tokyonight" },
	{ id: "vercel", name: "Vercel" },
	{ id: "vesper", name: "Vesper" },
	{ id: "zenburn", name: "Zenburn" },
]

/** Parses the theme's file when its document is first read; theme.test.ts checks every file. */
const lazyDefinition = (id: string, name: string): ThemeDefinition => {
	let document: ThemeDocument | undefined
	return {
		id,
		name,
		get document() {
			const text = themeFiles[id]
			if (text === undefined) throw new Error(`no file for the bundled theme ${id}`)
			try {
				return (document ??= JSON.parse(text) as ThemeDocument)
			} catch (error) {
				throw new Error(`the bundled theme ${id} is not valid JSON`, { cause: error })
			}
		},
	}
}

const map: Map<string, ThemeDefinition> = new Map(
	bundled.map(({ id, name }) => [id, lazyDefinition(id, name)]),
)

/** Every bundled theme, in the order above: the order an app cycles through them. */
export const themeDefinitions: readonly ThemeDefinition[] = [...map.values()]

export const getThemeDefinition = (id: string): ThemeDefinition | undefined => map.get(id)

export const isThemeId = (value: unknown): value is string =>
	typeof value === "string" && map.has(value)
