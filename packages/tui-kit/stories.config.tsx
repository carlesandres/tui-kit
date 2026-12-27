/**
 * The config of the kit's stories, which `tuibook capture` draws into `docs/stories` at the root
 * of the repo. `bun run test` checks that those pictures are current.
 */
import { defineConfig } from "tuibook/react"
import { getThemeDefinition, setActiveTheme, type Tone } from "./src/index.ts"

/** Each story theme is one opencode theme in one tone; the first is the default. */
const themes: Record<string, { readonly id: string; readonly tone: Tone }> = {
	"nord-dark": { id: "nord", tone: "dark" },
	"tokyonight-dark": { id: "tokyonight", tone: "dark" },
	"github-light": { id: "github", tone: "light" },
}

export default defineConfig({
	stories: "stories/*.stories.tsx",
	themes: Object.keys(themes),
	// tuibook always passes one of the themes listed, the first when the story names none.
	setup: ({ theme }) => {
		const { id, tone } = themes[theme!]!
		setActiveTheme(getThemeDefinition(id)!, tone)
	},
	size: { width: 72, height: 22 },
	output: "../../docs/stories",
})
