import * as fs from "node:fs"
import {
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, spyOn, test } from "bun:test"
import { capture } from "../src/capture.ts"
import { config, list, project, read, run } from "./project.ts"

const dialog = `
/** @jsxImportSource @opentui/react */
import config, { theme } from "../stories.config.tsx"
const meta = config.meta({
	title: "Dialog",
	description: "A window over the page.",
	render: () => <text>{\`dialog in \${theme}\`}</text>,
})
export const Plain = meta.story()
export const Long = meta.story({ description: "Its *title* is [too long](https://x.io)." })
`
const hints = `
/** @jsxImportSource @opentui/react */
import config from "../stories.config.tsx"
export const Short = config.meta({ render: () => <text>esc close</text> }).story()
`
const broken = `
import config from "../stories.config.tsx"
const Throws = () => { throw new Error("drawing broke") }
export const Short = config.meta({ component: Throws }).story()
`

/** A project with the Dialog and Hints stories, captured once. */
const captured = () => {
	const root = project({
		"stories.config.tsx": config,
		"src/dialog.stories.tsx": dialog,
		"src/hints.stories.tsx": hints,
	})
	expect(run(root, "capture").code).toBe(0)
	return root
}

const output = (root: string) => join(root, "docs/stories")

/** Every entry in `folder` with its text, or where it links to: what a run must leave alone. */
const contents = (folder: string) =>
	Object.fromEntries(
		readdirSync(folder)
			.sort()
			.map((name) => {
				const path = join(folder, name)
				const entry = lstatSync(path)
				if (entry.isSymbolicLink()) return [name, `link to ${readlinkSync(path)}`]
				if (entry.isDirectory()) return [name, "folder"]
				return [name, readFileSync(path, "utf8")]
			}),
	)

const outside: string[] = []
afterAll(() => {
	for (const folder of outside) rmSync(folder, { recursive: true, force: true })
})
/** A folder outside the project, with one file in it. */
const outsideFolder = () => {
	const folder = mkdtempSync(join(tmpdir(), "tuibook-outside-"))
	outside.push(folder)
	writeFileSync(join(folder, "keep--me.svg"), "outside")
	return folder
}

describe("pages", () => {
	test("each component gets a page with its title and each story's name, description and picture", () => {
		const root = captured()
		expect(read(root, "docs/stories/dialog.md")).toBe(
			[
				"# Dialog",
				"",
				"## Plain",
				"",
				"A window over the page<span></span>\\.",
				"",
				"![Dialog\\: Plain](dialog--plain.svg)",
				"",
				"## Long",
				"",
				"Its \\*title\\* is \\[too long\\]\\(https<span></span>\\:\\/\\/x<span></span>\\.io\\)<span></span>\\.",
				"",
				"![Dialog\\: Long](dialog--long.svg)",
				"",
			].join("\n"),
		)
		expect(read(root, "docs/stories/hints.md")).toBe(
			"# Hints\n\n## Short\n\n![Hints\\: Short](hints--short.svg)\n",
		)
		expect(JSON.parse(read(root, "docs/stories/stories.json"))).toEqual({
			files: [
				"dialog--long.svg",
				"dialog--long.txt",
				"dialog--plain.svg",
				"dialog--plain.txt",
				"dialog.md",
				"hints--short.svg",
				"hints--short.txt",
				"hints.md",
			],
		})
	})

	test("stories with the same title in two files share its page", () => {
		const root = project({
			"stories.config.tsx": config,
			"src/dialog.stories.tsx": dialog,
			"src/more.stories.tsx": dialog
				.replace("export const Plain = meta.story()", "")
				.replace("export const Long", "export const Wide"),
		})
		expect(run(root, "capture").code).toBe(0)
		expect(read(root, "docs/stories/dialog.md").match(/^## .*/gm)).toEqual([
			"## Plain",
			"## Long",
			"## Wide",
		])
	})

	test("a page lists each file's stories in the order the file defines them, whatever was loaded first", () => {
		const stories = (...names: string[]) => `
/** @jsxImportSource @opentui/react */
import config from "../stories.config.tsx"
const meta = config.meta({ title: "Dialog", render: () => <text>dialog</text> })
${names.map((name) => `export const ${name} = meta.story()`).join("\n")}
`
		const root = project({
			"stories.config.tsx": config,
			// Loads the second file, whose stories are then made first, before its own.
			"src/a.stories.tsx": `import "./b.stories.tsx"\n${stories("Zebra", "apple", "Middle")}`,
			"src/b.stories.tsx": stories("Yak", "Bee"),
		})
		expect(run(root, "capture").code).toBe(0)
		expect(read(root, "docs/stories/dialog.md").match(/^## .*/gm)).toEqual([
			"## Zebra",
			"## Apple",
			"## Middle",
			"## Yak",
			"## Bee",
		])
		// Without the import, the same files give the same page.
		const alone = project({
			"stories.config.tsx": config,
			"src/a.stories.tsx": stories("Zebra", "apple", "Middle"),
			"src/b.stories.tsx": stories("Yak", "Bee"),
		})
		expect(run(alone, "capture").code).toBe(0)
		expect(read(alone, "docs/stories/dialog.md")).toBe(read(root, "docs/stories/dialog.md"))
	})

	test("two titles that make the same page stop the command, naming both, and save nothing", () => {
		const root = project({
			"stories.config.tsx": config,
			"src/dialog.stories.tsx": dialog,
			"src/other.stories.tsx": `
/** @jsxImportSource @opentui/react */
import config from "../stories.config.tsx"
export const Wide = config.meta({ title: "DIALOG!", render: () => <text>x</text> }).story()
`,
		})
		const { code, err } = run(root, "capture")
		expect(code).toBe(1)
		expect(err).toContain(
			'tuibook capture: the titles "Dialog" (src/dialog.stories.tsx, export Plain) and "DIALOG!" (src/other.stories.tsx, export Wide) both make the docs page dialog.md',
		)
		expect(() => readdirSync(output(root))).toThrow()
	})
})

describe("deleting the files of removed stories", () => {
	test("a run deletes the recorded files of a removed story and its page, and nothing else", () => {
		const root = captured()
		writeFileSync(join(output(root), "notes.md"), "my notes")
		writeFileSync(join(output(root), "mine--x.svg"), "not recorded")
		rmSync(join(root, "src/hints.stories.tsx"))
		const { code, out } = run(root, "capture")
		expect(code).toBe(0)
		expect(out).toContain("deleted docs/stories/hints--short.svg")
		expect(out).toContain("Saved 2 stories and 1 docs page in docs/stories.")
		expect(list(output(root))).toEqual([
			"dialog--long.svg",
			"dialog--long.txt",
			"dialog--plain.svg",
			"dialog--plain.txt",
			"dialog.md",
			"mine--x.svg",
			"notes.md",
			"stories.json",
		])
	})

	test("when a story fails, its old files stay and stay recorded, until a run with none failing", () => {
		const root = captured()
		writeFileSync(join(root, "src/hints.stories.tsx"), broken)
		const failing = run(root, "capture")
		expect(failing.code).toBe(1)
		expect(failing.out).toContain(
			"Kept 4 old files that this run didn't make, because a story failed; a run with none failing deletes them.",
		)
		expect(list(output(root))).toContain("hints--short.svg")
		expect(list(output(root))).toContain("hints.md")
		expect(JSON.parse(read(root, "docs/stories/stories.json")).files).toContain("hints.md")
		rmSync(join(root, "src/hints.stories.tsx"))
		expect(run(root, "capture").code).toBe(0)
		expect(list(output(root))).not.toContain("hints.md")
	})

	test("a file that can't be deleted stays recorded, so that a later run tries again", async () => {
		const root = captured()
		rmSync(join(root, "src/hints.stories.tsx"))
		const stuck = join(output(root), "hints--short.svg")
		const { rmSync: remove } = fs
		// In process, so that only this deletion fails: a read-only folder would stop the writes too.
		const spy = spyOn(fs, "rmSync").mockImplementation((path, options) => {
			if (path === stuck) throw new Error("not allowed")
			remove(path, options)
		})
		const errors: string[] = []
		try {
			const code = await capture({ cwd: root, log: () => {}, error: (line) => errors.push(line) })
			expect(code).toBe(1)
		} finally {
			spy.mockRestore()
		}
		expect(errors.join("\n")).toContain(
			"FAIL couldn't delete docs/stories/hints--short.svg; stories.json still lists it, so a later run tries again:\nError: not allowed",
		)
		const files = JSON.parse(read(root, "docs/stories/stories.json")).files
		expect(files).toContain("hints--short.svg")
		expect(files).not.toContain("hints--short.txt")
		const again = run(root, "capture")
		expect(again.code).toBe(0)
		expect(again.out).toContain("deleted docs/stories/hints--short.svg")
		expect(list(output(root))).not.toContain("hints--short.svg")
	})

	test("a page shared with a file that doesn't load stays as it was", () => {
		const root = project({
			"stories.config.tsx": config,
			"src/dialog.stories.tsx": dialog,
			"src/more.stories.tsx": dialog
				.replace("export const Plain = meta.story()", "")
				.replace("export const Long", "export const Wide"),
		})
		expect(run(root, "capture").code).toBe(0)
		const page = read(root, "docs/stories/dialog.md")
		writeFileSync(join(root, "src/more.stories.tsx"), "throw new Error('the file broke')")
		expect(run(root, "capture").code).toBe(1)
		expect(read(root, "docs/stories/dialog.md")).toBe(page)
	})

	test("a story file that doesn't load keeps its old files too", () => {
		const root = captured()
		writeFileSync(join(root, "src/hints.stories.tsx"), "throw new Error('the file broke')")
		const { code, out } = run(root, "capture")
		expect(code).toBe(1)
		expect(out).toContain("Kept 4 old files")
		expect(list(output(root))).toContain("hints--short.txt")
	})

	test("an edited record can't make it delete or read anything but its own files in the folder", () => {
		const root = captured()
		const folder = output(root)
		const away = outsideFolder()
		writeFileSync(join(root, "package--x.svg"), "next to the folder")
		writeFileSync(join(folder, "README.md"), "my readme")
		writeFileSync(join(folder, "Guide--Intro.svg"), "my picture")
		writeFileSync(join(folder, "notes.txt"), "my notes")
		writeFileSync(join(folder, "picture.png"), "png")
		mkdirSync(join(folder, "folder--x.svg"))
		symlinkSync(join(away, "keep--me.svg"), join(folder, "link--x.svg"))
		writeFileSync(
			join(folder, "stories.json"),
			JSON.stringify({
				files: [
					"../package--x.svg",
					join(away, "keep--me.svg"),
					"../../keep--me.svg",
					`sub/${"a--b.svg"}`,
					"readme.md",
					"README.md",
					"Guide--Intro.svg",
					"notes.txt",
					"picture.png",
					"stories.json",
					"folder--x.svg",
					"link--x.svg",
					42,
					null,
				],
			}),
		)
		const before = contents(folder)
		delete before["stories.json"]
		const { code, out } = run(root, "capture")
		expect(code).toBe(0)
		expect(out).not.toContain("deleted")
		const after = contents(folder)
		delete after["stories.json"]
		expect(after).toEqual(before)
		expect(read(root, "package--x.svg")).toBe("next to the folder")
		expect(contents(away)).toEqual({ "keep--me.svg": "outside" })
	})

	test("a record that is broken, or a link, deletes nothing and isn't read", () => {
		const root = captured()
		const folder = output(root)
		rmSync(join(root, "src/hints.stories.tsx"))
		// A record outside the folder that names a real file, which would be deleted if it were read.
		const away = outsideFolder()
		writeFileSync(join(away, "stories.json"), JSON.stringify({ files: ["hints--short.svg"] }))
		rmSync(join(folder, "stories.json"))
		symlinkSync(join(away, "stories.json"), join(folder, "stories.json"))
		const linked = run(root, "capture")
		expect(linked.err).toContain(
			"tuibook capture: docs/stories/stories.json isn't a record tuibook can read, so no old file is deleted",
		)
		expect(list(folder)).toContain("hints--short.svg")
		// The run replaced the link with its own record, and left the file it pointed to alone.
		expect(lstatSync(join(folder, "stories.json")).isFile()).toBe(true)
		expect(read(away, "stories.json")).toBe(JSON.stringify({ files: ["hints--short.svg"] }))

		writeFileSync(join(folder, "stories.json"), "{ not json")
		expect(run(root, "capture").err).toContain("isn't a record tuibook can read")

		rmSync(join(folder, "stories.json"))
		symlinkSync(join(away, "missing.json"), join(folder, "stories.json"))
		expect(run(root, "capture").err).toContain("isn't a record tuibook can read")
	})
})

describe("capture --check", () => {
	test("passes when every file matches, and writes nothing, not even the folder", () => {
		const root = captured()
		const { code, out, err } = run(root, "capture", "--check")
		expect(err).toBe("")
		expect(code).toBe(0)
		expect(out).toContain("All 9 files in docs/stories match the stories.")

		const fresh = project({ "stories.config.tsx": config, "src/hints.stories.tsx": hints })
		const missing = run(fresh, "capture", "--check")
		expect(missing.code).toBe(1)
		expect(missing.err).toContain("missing   docs/stories/hints.md")
		expect(readdirSync(fresh)).not.toContain("docs")
	})

	test("lists each changed, missing and left-over file, exits with 1, and changes none", () => {
		const root = captured()
		const folder = output(root)
		writeFileSync(join(folder, "dialog--plain.svg"), "edited")
		writeFileSync(join(folder, "dialog.md"), "edited")
		rmSync(join(folder, "dialog--long.txt"))
		rmSync(join(root, "src/hints.stories.tsx"))
		const before = contents(folder)
		const { code, out, err } = run(root, "capture", "--check")
		expect(code).toBe(1)
		expect(err.split("\n").filter((line) => !line.startsWith("ok"))).toEqual([
			"changed   docs/stories/dialog--plain.svg",
			"missing   docs/stories/dialog--long.txt",
			"changed   docs/stories/dialog.md",
			"changed   docs/stories/stories.json",
			"left-over docs/stories/hints--short.svg",
			"left-over docs/stories/hints--short.txt",
			"left-over docs/stories/hints.md",
			"",
		])
		expect(out).toContain(
			"7 files in docs/stories differ from the stories; tuibook capture updates them.",
		)
		expect(contents(folder)).toEqual(before)
	})

	test("a link in place of a file is changed, and isn't read", () => {
		const root = captured()
		const away = outsideFolder()
		const picture = join(output(root), "hints--short.svg")
		writeFileSync(join(away, "copy.svg"), readFileSync(picture))
		rmSync(picture)
		symlinkSync(join(away, "copy.svg"), picture)
		const { code, err } = run(root, "capture", "--check")
		expect(code).toBe(1)
		expect(err).toContain("changed   docs/stories/hints--short.svg")
	})

	test("a failing story fails it, and its old files aren't listed as left over", () => {
		const root = captured()
		writeFileSync(join(root, "src/hints.stories.tsx"), broken)
		const { code, out, err } = run(root, "capture", "--check")
		expect(code).toBe(1)
		expect(err).toContain("FAIL src/hints.stories.tsx, export Short:\nError: drawing broke")
		expect(err).not.toContain("left-over")
		expect(out).toContain("All 5 files in docs/stories match the stories, but 1 failed.")
	})

	test("--theme is checked against pictures made with the same --theme", () => {
		const root = captured()
		expect(run(root, "capture", "--theme", "light").code).toBe(0)
		expect(run(root, "capture", "--check", "--theme", "light").code).toBe(0)
		const { code, err } = run(root, "capture", "--check")
		expect(code).toBe(1)
		expect(err).toContain("changed   docs/stories/dialog--plain.svg")
		expect(err).toContain("changed   docs/stories/dialog--plain.txt")
	})
})
