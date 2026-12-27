/**
 * `tuibook/testing`: draws a story inside `bun test`, in OpenTUI's test renderer.
 *
 *   await using screen = await renderStory(TitleInBorder, { theme: "dark" })
 *   await screen.press("escape")
 *   expect(screen.text()).not.toContain("Rename")
 */
import type { TestRendererSetup } from "@opentui/core/testing"
import { openStory } from "./open-story.ts"
import type { PlayTools, Size, Story, StoryContext } from "./story.ts"

export type { KeyModifiers, PlayTools, Size, Story, StoryContext } from "./story.ts"

export interface RenderStoryOptions {
	/** One of the config's themes; the story's own when missing. */
	readonly theme?: string
	/** The story's own size when missing. */
	readonly size?: Size
}

/** OpenTUI's test tools for the drawn story, plus `press`, `type` and `text`. */
export interface RenderedStory extends TestRendererSetup, PlayTools {
	/** What the story was drawn with: its id, title, name, theme and size. */
	readonly context: StoryContext
	/**
	 * Destroys the renderer, then throws an error the story hit after it was drawn that nothing has
	 * thrown yet, such as when a timer changes its state.
	 */
	dispose(): Promise<void>
}

/**
 * Draws `story` filling an OpenTUI test renderer of its size, runs its `play`, and resolves once the
 * screen has been drawn. It rejects with the story's own error if its setup, drawing or play throws.
 */
export const renderStory = async <Props>(
	story: Story<Props>,
	{ theme, size }: RenderStoryOptions = {},
): Promise<RenderedStory> => {
	const {
		check: _check,
		settle: _settle,
		...rendered
	} = await openStory(story, {
		...(theme === undefined ? {} : { theme }),
		...(size === undefined ? {} : { size }),
	})
	return rendered
}
