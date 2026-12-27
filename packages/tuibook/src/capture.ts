/**
 * The capture command: finds the config, loads every story file it names, draws each story in
 * memory, and saves `<id>.svg` and `<id>.txt` of each, and a docs page for each component, in the
 * config's output folder, deleting the files of stories that are gone. With `check`, it only lists
 * how the folder differs from that.
 */
import { existsSync, mkdirSync, rmSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { openStory, type OpenedStory } from "./open-story.ts"
import {
	differences,
	fileNameProblem,
	outputPath,
	planOutput,
	recordName,
	recordText,
	sameFileKey,
	writeReplacing,
} from "./output.ts"
import { type DocsPageStory, docsPage } from "./docs-page.ts"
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
	typeof (value as Partial<Story<unknown>>).order === "number" &&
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

/** A component's docs page: `dialog--title-in-border` is on `dialog.md`. */
export const docsPageName = (id: string): string => `${id.slice(0, id.indexOf("--"))}.md`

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
	/** Writes and deletes nothing: lists each file that a run would change, and fails if there is one. */
	readonly check?: boolean
	readonly log?: (line: string) => void
	readonly error?: (line: string) => void
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * Runs the capture command, and resolves with its exit code: 0, or 1 if anything failed or, with
 * `check`, if any file differs.
 */
export const capture = async ({
	cwd,
	config: given,
	theme,
	check = false,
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
		const done: (Captured & { readonly description?: string })[] = []
		const seen = new Map<string, string>()
		const docsPageTitles = new Map<string, { readonly title: string; readonly where: string }>()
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
			// In the order the file defines its stories, not the export names' order, which is how
			// JavaScript lists a module's exports.
			const stories = Object.entries(exports)
				.filter((entry): entry is [string, Story<unknown>] => isStory(entry[1]))
				.sort(([, a], [, b]) => a.order - b.order)
			for (const [exportName, story] of stories) {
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
					const { id, title } = captured.context
					// Before the id is compared with others, so that a story whose id can't name a file is
					// told what to change, even when another such story has the same id.
					const problem = fileNameProblem(captured.context)
					if (problem !== undefined) throw new Error(`tuibook: ${problem}`)
					const before = seen.get(sameFileKey(id))
					if (before !== undefined)
						throw new CaptureError(`two stories have the id "${id}": ${before} and ${where}`)
					seen.set(sameFileKey(id), where)
					const page = docsPageName(id)
					const other = docsPageTitles.get(sameFileKey(page))
					if (other !== undefined && other.title !== title)
						throw new CaptureError(
							`the titles "${other.title}" (${other.where}) and "${title}" (${where}) both make the docs page ${page}`,
						)
					if (other === undefined) docsPageTitles.set(sameFileKey(page), { title, where })
					done.push({
						...captured,
						...(story.description === undefined ? {} : { description: story.description }),
					})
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

		const made = new Map<string, string>()
		for (const { context, svg, text } of done) {
			made.set(`${context.id}.svg`, svg)
			made.set(`${context.id}.txt`, text)
		}
		// A failed story's place on its page is unknown, so a run with a failure writes no page and
		// leaves the old ones as they are.
		if (failed === 0) {
			const pages = new Map<string, { title: string; stories: DocsPageStory[] }>()
			for (const { context, description } of done) {
				const name = docsPageName(context.id)
				const page = pages.get(name) ?? { title: context.title, stories: [] }
				page.stories.push({ id: context.id, name: context.name, description })
				pages.set(name, page)
			}
			for (const [name, { title, stories }] of pages) made.set(name, docsPage(title, stories))
		}
		const plan = planOutput(output, made, failed > 0)
		const record = join(output, recordName)
		if (plan.brokenRecord)
			logError(
				`tuibook capture: ${shown(record)} isn't a record tuibook can read, so no old file is ${check ? "listed" : "deleted"}`,
			)
		if (check) {
			const failures = failed > 0 ? `; ${failed} failed` : ""
			const found = differences(output, plan)
			for (const { kind, file } of found) logError(`${kind.padEnd(9)} ${shown(join(output, file))}`)
			log(
				found.length === 0
					? `All ${count(plan.writes.size, "file")} in ${shown(output)} match the stories${failed > 0 ? `, but ${failed} failed` : ""}.`
					: `${count(found.length, "file")} in ${shown(output)} ${found.length === 1 ? "differs" : "differ"} from the stories; tuibook capture updates them${failures}.`,
			)
			return failed > 0 || found.length > 0 ? 1 : 0
		}

		mkdirSync(output, { recursive: true })
		let stories = 0
		let docsPages = 0
		for (const [name, text] of plan.writes) {
			if (name === recordName) continue
			const path = outputPath(output, name)
			try {
				writeReplacing(path, text)
				if (name.endsWith(".svg")) stories++
				if (name.endsWith(".md")) docsPages++
			} catch (error) {
				failed++
				logError(`FAIL couldn't save ${shown(path)}:\n${describeError(error)}`)
			}
		}
		// The record keeps a file that couldn't be deleted, so that a later run tries again.
		const undeleted: string[] = []
		for (const name of plan.deletes) {
			const path = outputPath(output, name)
			try {
				rmSync(path)
				log(`deleted ${shown(path)}`)
			} catch (error) {
				failed++
				undeleted.push(name)
				logError(
					`FAIL couldn't delete ${shown(path)}; ${recordName} still lists it, so a later run tries again:\n${describeError(error)}`,
				)
			}
		}
		if (plan.kept.length > 0)
			log(
				`Kept ${count(plan.kept.length, "old file")} that this run didn't make, because a story failed; a run with none failing deletes them.`,
			)
		try {
			writeReplacing(record, recordText([...plan.recorded, ...undeleted]))
		} catch (error) {
			failed++
			logError(`FAIL couldn't save ${shown(record)}:\n${describeError(error)}`)
		}
		log(
			`Saved ${count(stories, "story", "stories")} and ${count(docsPages, "docs page")} in ${shown(output)}${failed > 0 ? `; ${failed} failed` : ""}.`,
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
