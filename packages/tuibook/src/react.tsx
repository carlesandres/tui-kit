/** @jsxImportSource @opentui/react */
/**
 * `tuibook/react`: the story format, for components drawn with OpenTUI's React renderer. A story
 * file imports the project's config, makes one meta for the file and exports its stories:
 *
 *   const meta = config.meta({ component: Dialog, args: { title: "Rename" } })
 *   export const TitleInBorder = meta.story({ args: { titlePosition: "border" } })
 */
import type { CliRenderer } from "@opentui/core"
import { createRoot } from "@opentui/react"
import { Component, type ComponentType, createElement, type ReactNode } from "react"
import {
	type MountedStory,
	type MountOptions,
	nameFromExport,
	type PlayContext,
	type PlayTools,
	type Size,
	type Story,
	type StoryContext,
	storyId,
	titleFromFile,
} from "./story.ts"

export type {
	KeyModifiers,
	MountedStory,
	MountOptions,
	PlayContext,
	PlayTools,
	Size,
	Story,
	StoryContext,
} from "./story.ts"

/**
 * The story as a decorator gets it, to draw as `<Story />`. Not React's `ComponentType`, whose
 * function components may return a promise, which OpenTUI's JSX types refuse as an element.
 */
export type StoryComponent = () => ReactNode

/** Wraps a story, drawn as a component so that it can use hooks. It draws `<Story />` inside. */
export type Decorator = (Story: StoryComponent, context: StoryContext) => ReactNode

interface Annotations {
	readonly description?: string
	readonly decorators?: readonly Decorator[]
	readonly size?: Size
	readonly theme?: string
}

export interface ConfigOptions {
	/** Which files hold stories, from the config file's folder. */
	readonly stories: string | readonly string[]
	/** The first is the default. */
	readonly themes?: readonly string[]
	/** Runs before each story is drawn. */
	readonly setup?: (context: StoryContext) => void | Promise<void>
	readonly decorators?: readonly Decorator[]
	/** 80 by 24 when missing. */
	readonly size?: Size
	/** `docs/stories` when missing. */
	readonly output?: string
}

type NoArgs = Record<never, never>

/** Rejects a key in `Given` that `Props` doesn't have, which a type parameter alone lets through. */
type KnownKeys<Props, Given> = Given & Record<Exclude<keyof Given, keyof Props>, never>

export interface MetaOptions<Props, Given extends Partial<Props>> extends Annotations {
	readonly component?: ComponentType<Props>
	/** From the file name when missing: `dialog.stories.tsx` gives "Dialog". */
	readonly title?: string
	readonly args?: KnownKeys<Props, Given>
	readonly render?: (args: Props, context: StoryContext) => ReactNode
}

/** Props the file's shared args leave out stay required; the rest become optional. */
type StoryArgs<Props, Given> = Omit<Props, keyof Given> &
	Partial<Pick<Props, keyof Given & keyof Props>>
type ArgsField<Args> = NoArgs extends Args ? { readonly args?: Args } : { readonly args: Args }

export type StoryOptions<Props, Given> = Annotations &
	ArgsField<StoryArgs<Props, Given>> & {
		/** From the export's name when missing: `TitleInBorder` gives "Title In Border". */
		readonly name?: string
		readonly render?: (args: Props, context: StoryContext) => ReactNode
		readonly play?: (context: PlayContext) => Promise<void>
	}

export interface Meta<Props, Given> {
	story(
		...options: NoArgs extends StoryArgs<Props, Given>
			? [options?: StoryOptions<Props, Given>]
			: [options: StoryOptions<Props, Given>]
	): Story<Props>
}

export interface Config {
	/** The story file patterns, from the config file's folder. */
	readonly stories: readonly string[]
	/** Where pictures of the stories go, from the config file's folder. */
	readonly output: string
	/** The theme names, the first being the default. */
	readonly themes: readonly string[]
	meta<Props = NoArgs, const Given extends Partial<Props> = NoArgs>(
		options: MetaOptions<Props, Given>,
	): Meta<Props, Given>
}

const defaultSize: Size = { width: 80, height: 24 }

/** The stories made so far, which gives each story its `order`. */
let made = 0

/** Catches an error thrown while drawing, which OpenTUI's own catcher would show as red text. */
class Catcher extends Component<
	{ readonly onError: (error: unknown) => void; readonly children: ReactNode },
	{ readonly failed: boolean }
> {
	override state = { failed: false }
	static getDerivedStateFromError() {
		return { failed: true }
	}
	override componentDidCatch(error: unknown) {
		this.props.onError(error)
	}
	override render() {
		return this.state.failed ? null : this.props.children
	}
}

/** Draws each decorator as a component around the one before; the first wraps the story itself. */
const decorate = (
	Story: StoryComponent,
	decorators: readonly Decorator[],
	context: StoryContext,
): StoryComponent =>
	decorators.reduce<StoryComponent>((Inner, decorator) => {
		const Decorated = () => decorator(Inner, context)
		return Decorated
	}, Story)

export const defineConfig = (config: ConfigOptions): Config => {
	const themes = config.themes ?? []
	const pickTheme = (theme: string | undefined): string | undefined => {
		const chosen = theme ?? themes[0]
		if (chosen !== undefined && !themes.includes(chosen))
			throw new Error(
				`tuibook: no theme "${chosen}" in the config, which lists ${themes.length > 0 ? themes.map((each) => `"${each}"`).join(", ") : "none"}`,
			)
		return chosen
	}
	return {
		stories: typeof config.stories === "string" ? [config.stories] : [...config.stories],
		output: config.output ?? "docs/stories",
		themes: [...themes],
		meta: <Props, Given extends Partial<Props>>(
			meta: MetaOptions<Props, Given>,
		): Meta<Props, Given> => ({
			story: (...[options]: [options?: StoryOptions<Props, Given>]): Story<Props> => {
				const args = { ...meta.args, ...options?.args } as Props
				const render = options?.render ?? meta.render
				const { component: Shown } = meta
				if (!render && !Shown)
					throw new Error("tuibook: a story needs a component or a render function")
				const theme = options?.theme ?? meta.theme
				const decorators = [
					...(options?.decorators ?? []),
					...(meta.decorators ?? []),
					...(config.decorators ?? []),
				]
				const play = options?.play
				const mount = async (
					renderer: CliRenderer,
					{ theme: chosen, file, exportName }: MountOptions = {},
				): Promise<MountedStory> => {
					const title = meta.title ?? (file === undefined ? "Untitled" : titleFromFile(file))
					const name =
						options?.name ?? (exportName === undefined ? "Unnamed" : nameFromExport(exportName))
					const context: StoryContext = {
						id: storyId(title, name),
						title,
						name,
						theme: pickTheme(chosen ?? theme),
						size: { width: renderer.width, height: renderer.height },
					}
					await config.setup?.(context)
					let failure: { error: unknown } | undefined
					const check = () => {
						if (failure) throw failure.error
					}
					const Drawn = () =>
						render
							? render(args, context)
							: Shown && createElement(Shown as ComponentType<object>, args as object)
					const Decorated = decorate(Drawn, decorators, context)
					const root = createRoot(renderer)
					root.render(
						<box width="100%" height="100%">
							<Catcher onError={(error) => (failure ??= { error })}>
								<Decorated />
							</Catcher>
						</box>,
					)
					return {
						context,
						check,
						play: async (tools: PlayTools) => {
							if (!play) return
							await play({
								...context,
								press: async (key, modifiers) => {
									await tools.press(key, modifiers)
									check()
								},
								type: async (text) => {
									await tools.type(text)
									check()
								},
								text: () => tools.text(),
							})
							check()
						},
						unmount: () => root.unmount(),
					}
				}
				return {
					args,
					order: made++,
					description: options?.description ?? meta.description,
					size: options?.size ?? meta.size ?? config.size ?? defaultSize,
					mount,
				}
			},
		}),
	}
}
