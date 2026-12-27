/**
 * The output folder: what capture may name, write and delete there. It holds `<id>.svg` and
 * `<id>.txt` for each story, a docs page, `<title>.md`, for each component, and `stories.json`, the record of the
 * files capture wrote, which tells the next run what to delete.
 *
 * The record is read as untrusted, since anyone can edit it: only a name capture itself could have
 * written counts, it is deleted only if it is a plain file directly in the folder with exactly that
 * name, and a broken record deletes nothing.
 */
import {
	existsSync,
	lstatSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs"
import { dirname, join, resolve } from "node:path"

export const recordName = "stories.json"

/** Letters and digits, in words joined by single dashes. */
const words = "[\\p{L}\\p{N}]+(?:-[\\p{L}\\p{N}]+)*"
const idPart = new RegExp(`^${words}$`, "u")
const ownPattern = new RegExp(`^(?:${words}--${words}\\.(?:svg|txt)|${words}\\.md)$`, "u")
/**
 * A story's picture or text copy, `dialog--title-in-border.svg`, or a component's docs page,
 * `dialog.md`. Lower case only, as `storyId` makes every id, so a person's `README.md` is never one.
 */
const ownName = (name: string) => ownPattern.test(name) && name === name.toLowerCase()

const codePoint = (character: string) =>
	`U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`

/**
 * Why one part of a story's id, made of its title or name, can't be in a file name, with what to
 * change, or undefined if it can. The part is the words of the text in lower case, joined by dashes.
 * `opening` starts the message, "the story's" or "The story's".
 */
const idPartProblem = (opening: string, label: "title" | "name", text: string, part: string) => {
	const subject = `${opening} ${label} "${text}"`
	if (part === "")
		return `${subject} has no letter or digit, so it can't name a file. Give the ${label} a letter or a digit.`
	if (idPart.test(part)) return undefined
	// Lower case can turn a letter into more than letters: the Turkish İ becomes i and a combining dot.
	const others = [...new Set(part.replaceAll("-", ""))].filter(
		(character) => !idPart.test(character),
	)
	const causes = [...new Set(text)].filter(
		(character) => idPart.test(character) && !idPart.test(character.toLowerCase()),
	)
	return [
		`${subject} can't name a file. File names use the ${label}'s words in lower case, joined by dashes, which gives "${part}", and ${others.map(codePoint).join(", ")} in that ${others.length === 1 ? "isn't a letter or a digit" : "aren't letters or digits"}.`,
		causes.length > 0
			? `Change the ${label} to leave out ${causes.map((character) => `"${character}"`).join(", ")}.`
			: `Change the ${label} so that its lower case has only letters and digits.`,
	].join(" ")
}

/**
 * Why a story's files can't be named after its title and name, with what to change, or undefined
 * if they can. `id` is what `storyId` made of them.
 */
export const fileNameProblem = ({
	title,
	name,
	id,
}: {
	readonly title: string
	readonly name: string
	readonly id: string
}): string | undefined => {
	const [titlePart = "", namePart = ""] = id.split("--")
	const titleProblem = idPartProblem("the story's", "title", title, titlePart)
	const nameProblem = idPartProblem(
		titleProblem ? "The story's" : "the story's",
		"name",
		name,
		namePart,
	)
	const found = [titleProblem, nameProblem].filter((problem) => problem !== undefined)
	return found.length > 0 ? found.join(" ") : undefined
}

/**
 * Where a picture, text copy or docs page goes: `file` directly inside `folder`. It refuses a name that
 * capture can't have made, so no title or name can write outside the folder.
 */
export const outputPath = (folder: string, file: string): string => {
	if (!ownName(file))
		throw new Error(
			`tuibook: "${file}" can't name a file: capture makes only <id>.svg, <id>.txt and <title>.md, in lower-case letters and digits joined by dashes`,
		)
	const path = resolve(folder, file)
	if (dirname(path) !== resolve(folder)) throw new Error(`tuibook: "${file}" leaves ${folder}`)
	return path
}

/** Two names that a file system may treat as one file, such as the same letters composed another way. */
export const sameFileKey = (name: string) => name.normalize("NFC").toUpperCase().toLowerCase()

/** The names directly in `folder`, none if it doesn't exist. */
const names = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder) : [])

/** The names directly in `folder` that are plain files, not links or folders. */
const plainFiles = (folder: string): Set<string> =>
	new Set(names(folder).filter((name) => lstatSync(join(folder, name)).isFile()))

/** The names in the record that capture could have written, or undefined if it is broken. */
const readRecord = (folder: string, files: ReadonlySet<string>): string[] | undefined => {
	if (!files.has(recordName)) return names(folder).includes(recordName) ? undefined : []
	try {
		const record: unknown = JSON.parse(readFileSync(join(folder, recordName), "utf8"))
		const listed = (record as { files?: unknown } | null)?.files
		if (!Array.isArray(listed)) return undefined
		return listed.filter((name): name is string => typeof name === "string" && ownName(name))
	} catch {
		return undefined
	}
}

/** The record's text: it lists `files`. */
export const recordText = (files: Iterable<string>) =>
	`${JSON.stringify({ files: [...new Set(files)].sort() }, null, "\t")}\n`

export interface OutputPlan {
	/** Each file to write and its text, the record last. */
	readonly writes: ReadonlyMap<string, string>
	/** The files the new record lists. A run that fails to delete a file adds it before saving the record. */
	readonly recorded: readonly string[]
	/** The recorded files that this run doesn't write: those of stories that are gone. */
	readonly deletes: readonly string[]
	/** Recorded files this run doesn't write but keeps, because a story failed. */
	readonly kept: readonly string[]
	/** The record couldn't be read, so no old file is known. */
	readonly brokenRecord: boolean
}

/**
 * What a run changes in `folder`: it writes `files` and a new record. A recorded file that it no
 * longer writes is deleted, unless `keepOld` is set because a story failed: then the new record
 * lists it too, for a later run to delete.
 */
export const planOutput = (
	folder: string,
	files: ReadonlyMap<string, string>,
	keepOld: boolean,
): OutputPlan => {
	const present = plainFiles(folder)
	const recorded = readRecord(folder, present)
	const written = new Set([...files.keys()].map(sameFileKey))
	const old = [...new Set(recorded ?? [])]
		.filter((name) => !written.has(sameFileKey(name)) && present.has(name))
		.sort()
	const listed = [...files.keys(), ...(keepOld ? old : [])]
	return {
		writes: new Map(files).set(recordName, recordText(listed)),
		recorded: listed,
		deletes: keepOld ? [] : old,
		kept: keepOld ? old : [],
		brokenRecord: recorded === undefined,
	}
}

export interface Difference {
	readonly kind: "changed" | "missing" | "left-over"
	readonly file: string
}

/** How `folder` differs from what `plan` would leave there, without writing or deleting anything. */
export const differences = (folder: string, plan: OutputPlan): Difference[] => {
	const present = plainFiles(folder)
	const listed = new Set(names(folder))
	const found: Difference[] = []
	for (const [file, text] of plan.writes) {
		if (!listed.has(file)) found.push({ kind: "missing", file })
		else if (!present.has(file) || !readFileSync(join(folder, file)).equals(Buffer.from(text)))
			found.push({ kind: "changed", file })
	}
	for (const file of plan.deletes) found.push({ kind: "left-over", file })
	return found
}

/** Writes `text` to `path` through a new file beside it, so a link at `path` is replaced, not followed. */
export const writeReplacing = (path: string, text: string) => {
	const temporary = `${path}.${process.pid}.tmp`
	try {
		writeFileSync(temporary, text, { flag: "wx" })
		renameSync(temporary, path)
	} finally {
		rmSync(temporary, { force: true })
	}
}
