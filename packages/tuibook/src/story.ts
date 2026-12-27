/**
 * What every story is, whatever draws it: the part of the story format that doesn't import React,
 * so another renderer can be added next to `tuibook/react` without changing existing stories.
 */
import type { CliRenderer } from "@opentui/core"

export interface Size {
	readonly width: number
	readonly height: number
}

export interface StoryContext {
	/** For example `dialog--title-in-border`. */
	readonly id: string
	readonly title: string
	readonly name: string
	/** The chosen theme name, or undefined when the config lists none. */
	readonly theme: string | undefined
	/** The terminal's size when the story was drawn. */
	readonly size: Size
}

export interface KeyModifiers {
	readonly ctrl?: boolean
	readonly shift?: boolean
	readonly meta?: boolean
}

/** What `play` and a test use to drive a story, given by the tool that draws it. */
export interface PlayTools {
	/** Presses one key, then waits until the screen settles. Names are OpenTUI's: "escape", "down", "a". */
	press(key: string, modifiers?: KeyModifiers): Promise<void>
	/** Presses the key for each character, one after the other. */
	type(text: string): Promise<void>
	/** The screen as plain text: one line per row, without spaces at the end of a row. */
	text(): string
}

export interface PlayContext extends StoryContext, PlayTools {}

export interface MountOptions {
	/** Overrides the story's theme; one of the config's themes. */
	readonly theme?: string
	/** The story file, as the tool loaded it, which gives the title when the file sets none. */
	readonly file?: string
	/** The name the story file exports the story under, which gives its name when it sets none. */
	readonly exportName?: string
}

export interface MountedStory {
	readonly context: StoryContext
	/** Throws the error the story hit while drawing, if it hit one. */
	check(): void
	/** Runs the story's `play`, if it has one, with the tool's own press, type and text. */
	play(tools: PlayTools): Promise<void>
	unmount(): void
}

export interface Story<Props> {
	readonly args: Props
	/**
	 * How many stories were made before this one. Only the order counts: a file's stories are made
	 * in the order the file defines them, so a tool lists them by this number.
	 */
	readonly order: number
	readonly description: string | undefined
	/** The closest size: the story's, then the file's, then the config's. */
	readonly size: Size
	/**
	 * Runs the config's `setup`, then draws the story on `renderer`, filling it. The only thing tools
	 * call; it rejects if `setup` does, and `check()` throws if drawing failed.
	 */
	mount(renderer: CliRenderer, options?: MountOptions): Promise<MountedStory>
}

/** The words in a file or export name: `TitleInBorder` and `title-in-border` give Title, In, Border. */
const words = (text: string): string[] =>
	text
		.replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1 $2")
		.replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
		.split(/[^\p{L}\p{N}]+/u)
		.filter((word) => word !== "")

const startCase = (text: string): string =>
	words(text)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ")

/** `dialog.stories.tsx` gives "Dialog", from any folder. */
export const titleFromFile = (file: string): string =>
	startCase((file.split(/[\\/]/).pop() ?? file).replace(/\.stories\.[^.]+$|\.[^.]+$/, ""))

/** `TitleInBorder` gives "Title In Border". */
export const nameFromExport = (exportName: string): string => startCase(exportName)

/** "Dialog" and "Title In Border" give `dialog--title-in-border`. */
export const storyId = (title: string, name: string): string =>
	[title, name].map((part) => words(part).join("-").toLowerCase()).join("--")
