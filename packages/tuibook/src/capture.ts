/**
 * The capture command: finds the config, loads every story file it names, draws each story in
 * memory, and saves `<id>.svg` and `<id>.txt` of each in the config's output folder.
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { openStory, type OpenedStory } from "./open-story.ts"
import type { StoryContext, Story } from "./story.ts"
import { frameToSvg } from "./svg.ts"

/** A story that hasn't drawn, played and settled in this time fails. */
export const storyTimeoutMs = 10_000

/** The config file the command looks for in the project folder, in this order. */
export const configNames = ["stories.config.tsx", "stories.config.ts"] as const

/** A mistake that stops the whole command, such as a missing config. */
export class CaptureError extends Error {}

/** What the command reads from the config's default export, which `defineConfig` makes. */
interface LoadedConfig {
	readonly stories: readonly string[]
	readonly output: string
	readonly themes: readonly string[]
}

const isConfig = (value: unknown): value is LoadedConfig => {
	const config = value as Partial<LoadedConfig> | null | undefined
	return (
		typeof config === "object" &&
		config !== null &&
		Array.isArray(config.stories) &&
		typeof config.output === "string" &&
		Array.isArray(config.themes)
	)
}

const isStory = (value: unknown): value is Story<unknown> =>
	typeof value === "object" &&
	value !== null &&
	typeof (value as Partial<Story<unknown>>).mount === "function" &&
	typeof (value as Partial<Story<unknown>>).size === "object"

/** The config file: the one given, or the only one in the project folder. */
export const findConfig = (cwd: string, given?: string): string => {
	if (given !== undefined) {
		const path = resolve(cwd, given)
		if (!existsSync(path)) throw new CaptureError(`no config file at ${given}`)
		return path
	}
	const found = configNames.filter((name) => existsSync(join(cwd, name)))
	if (found.length === 0)
		throw new CaptureError(`no ${configNames.join(" or ")} in ${cwd}; pass --config <file>`)
	if (found.length > 1)
		throw new CaptureError(`both ${found.join(" and ")} are in ${cwd}; pass --config to choose one`)
	return join(cwd, found[0]!)
}

/** A story id is words of letters and digits joined by `-`, then `--`, then more such words. */
const fileSafeId = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*--[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u

/**
 * Where a story's picture goes: `<id>.<extension>` directly inside `folder`. It refuses an id that
 * could name anything else, so no title or name can write outside the folder.
 */
export const outputPath = (folder: string, id: string, extension: "svg" | "txt"): string => {
	if (!fileSafeId.test(id))
		throw new Error(
			`tuibook: the id "${id}" can't name a file: its title and its name each need a letter or a digit`,
		)
	const path = resolve(folder, `${id}.${extension}`)
	if (dirname(path) !== resolve(folder)) throw new Error(`tuibook: the id "${id}" leaves ${folder}`)
	return path
}

/** Two ids that a file system may treat as one file, such as the same letters composed another way. */
const sameFileKey = (id: string) => id.normalize("NFC").toUpperCase().toLowerCase()

export interface Captured {
	readonly context: StoryContext
	readonly svg: string
	readonly text: string
}

export interface CaptureStoryOptions {
	readonly file?: string
	readonly exportName?: string
	readonly theme?: string
	readonly timeoutMs?: number
}

const seconds = (ms: number) => `${ms / 1000} s`

/**
 * Draws one story, runs its `play`, waits until the screen stops changing, and returns its picture
 * and text. It rejects with the story's error, including one it hit after it was first drawn.
 */
export const captureStory = async <Props>(
	story: Story<Props>,
	{ timeoutMs = storyTimeoutMs, ...mountOptions }: CaptureStoryOptions = {},
): Promise<Captured> => {
	const deadline = performance.now() + timeoutMs
	const stop = new AbortController()
	let timer: ReturnType<typeof setTimeout> | undefined
	const limit = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			stop.abort()
			reject(
				new Error(
					`tuibook: the story didn't finish its setup and play within ${seconds(timeoutMs)}`,
				),
			)
		}, timeoutMs)
	})
	let opened: OpenedStory
	try {
		opened = await Promise.race([openStory(story, { ...mountOptions, signal: stop.signal }), limit])
	} finally {
		clearTimeout(timer)
	}
	let captured: Captured
	try {
		await opened.settle(deadline).catch((error: unknown) => {
			throw error instanceof Error && error.message === "tuibook: the screen never stopped changing"
				? new Error(`tuibook: the screen was still changing after ${seconds(timeoutMs)}`)
				: error
		})
		const { context } = opened
		captured = {
			context,
			svg: frameToSvg(opened.captureSpans(), { title: `${context.title}: ${context.name}` }),
			text: `${opened.text()}\n`,
		}
	} catch (error) {
		await opened.dispose().catch(() => {})
		throw error
	}
	await opened.dispose()
	return captured
}

/** Writes `text` to `path` through a new file beside it, so a link at `path` is replaced, not followed. */
const writeReplacing = (path: string, text: string) => {
	const temporary = `${path}.${process.pid}.tmp`
	try {
		writeFileSync(temporary, text, { flag: "wx" })
		renameSync(temporary, path)
	} finally {
		rmSync(temporary, { force: true })
	}
}

/** An error's name and message, then where it was thrown, leaving out frames in installed packages. */
const describeError = (error: unknown): string => {
	if (!(error instanceof Error)) return String(error)
	const frames = (error.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line))
	const own = frames.filter((line) => !line.includes("/node_modules/"))
	return [`${error.name}: ${error.message}`, ...(own.length > 0 ? own : frames.slice(0, 1))].join(
		"\n",
	)
}

/**
 * Runs `work` with what it logs to console.error and console.warn held back, then logs it, less
 * the lines that React and OpenTUI log for the error the story failed with, or for one in
 * `reported`: the command reports those itself.
 */
const holdingLogs = async <T>(work: () => Promise<T>, reported: readonly unknown[]): Promise<T> => {
	const { error, warn } = console
	const held: { readonly write: typeof console.error; readonly args: unknown[] }[] = []
	console.error = (...args: unknown[]) => held.push({ write: error, args })
	console.warn = (...args: unknown[]) => held.push({ write: warn, args })
	let failure: { error: unknown } | undefined
	try {
		return await work()
	} catch (thrown) {
		failure = { error: thrown }
		throw thrown
	} finally {
		console.error = error
		console.warn = warn
		for (const { write, args } of held)
			if (!args.some((arg) => (failure && arg === failure.error) || reported.includes(arg)))
				write.apply(console, args)
	}
}

export interface CaptureOptions {
	/** The project folder: where the config is looked for, and what paths are shown from. */
	readonly cwd: string
	readonly config?: string
	readonly theme?: string
	readonly log?: (line: string) => void
	readonly error?: (line: string) => void
}

/** Runs the capture command, and resolves with its exit code: 0, or 1 if anything failed. */
export const capture = async ({
	cwd,
	config: given,
	theme,
	log = console.log,
	error: logError = console.error,
}: CaptureOptions): Promise<number> => {
	const shown = (path: string) => relative(cwd, path) || "."
	// An error thrown outside React, such as by a timer, may come from any story that ran so far,
	// even one that has ended, so it fails the run without being charged to the story running then.
	const outside: unknown[] = []
	let reportedOutside = 0
	const onOutside = (error: unknown) => {
		outside.push(error)
	}
	process.on("uncaughtException", onOutside)
	process.on("unhandledRejection", onOutside)
	try {
		const configFile = findConfig(cwd, given)
		const root = dirname(configFile)
		const config: unknown = (await import(pathToFileURL(configFile).href)).default
		if (!isConfig(config))
			throw new CaptureError(
				`${shown(configFile)} must export the result of defineConfig from tuibook/react as its default export`,
			)
		if (theme !== undefined && !config.themes.includes(theme))
			throw new CaptureError(
				`no theme "${theme}" in the config, which lists ${config.themes.length > 0 ? config.themes.map((each) => `"${each}"`).join(", ") : "none"}`,
			)
		const output = resolve(root, config.output)

		const files = [
			...new Set(
				config.stories.flatMap((pattern) => [
					...new Bun.Glob(pattern).scanSync({ cwd: root, onlyFiles: true }),
				]),
			),
		]
			.filter((file) => !file.split(/[\\/]/).includes("node_modules"))
			.sort()
		if (files.length === 0)
			throw new CaptureError(`no story files match ${config.stories.join(", ")} in ${shown(root)}`)

		let failed = 0
		const reportOutside = (when: string) => {
			for (const error of outside.slice(reportedOutside)) {
				failed++
				logError(
					`FAIL an error thrown outside any story's drawing, ${when}; it may come from an earlier story:\n${describeError(error)}`,
				)
			}
			reportedOutside = outside.length
		}
		const done: (Captured & { readonly where: string })[] = []
		const seen = new Map<string, string>()
		for (const file of files) {
			const path = join(root, file)
			let exports: Record<string, unknown>
			try {
				exports = await import(pathToFileURL(path).href)
			} catch (error) {
				failed++
				logError(`FAIL ${shown(path)} didn't load:\n${describeError(error)}`)
				continue
			}
			for (const [exportName, story] of Object.entries(exports)) {
				if (!isStory(story)) continue
				const where = `${shown(path)}, export ${exportName}`
				try {
					const captured = await holdingLogs(
						() =>
							captureStory(story, {
								file: path,
								exportName,
								...(theme === undefined ? {} : { theme }),
							}),
						outside,
					)
					const { id } = captured.context
					const before = seen.get(sameFileKey(id))
					if (before !== undefined)
						throw new CaptureError(`two stories have the id "${id}": ${before} and ${where}`)
					seen.set(sameFileKey(id), where)
					outputPath(output, id, "svg")
					done.push({ ...captured, where })
					log(`ok   ${id}`)
				} catch (error) {
					if (error instanceof CaptureError) throw error
					failed++
					logError(`FAIL ${where}:\n${describeError(error)}`)
				} finally {
					reportOutside(`while ${where} ran`)
				}
			}
		}
		reportOutside("after the last story")

		mkdirSync(output, { recursive: true })
		let saved = 0
		for (const { context, svg, text, where } of done)
			try {
				writeReplacing(outputPath(output, context.id, "svg"), svg)
				writeReplacing(outputPath(output, context.id, "txt"), text)
				saved++
			} catch (error) {
				failed++
				logError(`FAIL ${where}: couldn't save its picture:\n${describeError(error)}`)
			}
		log(
			`Saved ${saved === 1 ? "1 story" : `${saved} stories`} in ${shown(output)}${failed > 0 ? `; ${failed} failed` : ""}.`,
		)
		return failed > 0 ? 1 : 0
	} catch (error) {
		if (!(error instanceof CaptureError)) throw error
		logError(`tuibook capture: ${error.message}`)
		return 1
	} finally {
		process.off("uncaughtException", onOutside)
		process.off("unhandledRejection", onOutside)
	}
}
