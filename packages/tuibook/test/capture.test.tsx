/** @jsxImportSource @opentui/react */
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { useRenderer } from "@opentui/react"
import { afterAll, describe, expect, test } from "bun:test"
import { useEffect, useState } from "react"
import { captureStory, outputPath } from "../src/capture.ts"
import { openStory } from "../src/open-story.ts"
import { defineConfig } from "../src/react.tsx"

const packageRoot = join(import.meta.dir, "..")
const cli = join(packageRoot, "src/cli.ts")
const react = join(packageRoot, "src/react.tsx")

const projects: string[] = []
afterAll(() => {
	for (const project of projects) rmSync(project, { recursive: true, force: true })
})

/**
 * A throwaway project outside the repo with these files, which import tuibook from its source and
 * OpenTUI and React from tuibook's own node_modules. `TUIBOOK` in a file becomes tuibook/react.
 */
const project = (files: Record<string, string>): string => {
	const root = mkdtempSync(join(tmpdir(), "tuibook-capture-"))
	projects.push(root)
	symlinkSync(join(packageRoot, "node_modules"), join(root, "node_modules"))
	for (const [file, text] of Object.entries(files)) {
		mkdirSync(dirname(join(root, file)), { recursive: true })
		writeFileSync(join(root, file), text.replaceAll("TUIBOOK", react))
	}
	return root
}

const run = (cwd: string, ...args: string[]) => {
	const result = Bun.spawnSync([process.execPath, cli, ...args], {
		cwd,
		stdout: "pipe",
		stderr: "pipe",
		env: { ...process.env, ...extraEnv },
	})
	return { code: result.exitCode, out: result.stdout.toString(), err: result.stderr.toString() }
}
let extraEnv: Record<string, string> = {}

const read = (root: string, file: string) => readFileSync(join(root, file), "utf8")
const list = (folder: string) => readdirSync(folder).sort()

const config = `
import { defineConfig } from "TUIBOOK"
export let theme = "unset"
export default defineConfig({
	stories: "src/**/*.stories.tsx",
	themes: ["dark", "light"],
	size: { width: 30, height: 3 },
	setup: (context) => { theme = context.theme ?? "none" },
})
`
const greeting = `
/** @jsxImportSource @opentui/react */
import { useEffect, useState } from "react"
import config, { theme } from "../stories.config.tsx"

const Greeting = ({ name }: { name: string }) => {
	// Changes after the first drawing, which capture waits for.
	const [ready, setReady] = useState(false)
	useEffect(() => setReady(true), [])
	return <text>{ready ? \`Hello <\${name}> & 中文 😀 in \${theme}\` : "loading"}</text>
}
const meta = config.meta({ component: Greeting, args: { name: "Ada" } })

export const Plain = meta.story()
export const Typed = meta.story({
	render: () => <input focused placeholder="type" />,
	play: async ({ type }) => { await type("hi") },
})
export const notAStory = 42
`

describe("tuibook capture", () => {
	test("draws each story, runs setup and play, and saves <id>.svg and <id>.txt", () => {
		const root = project({ "stories.config.tsx": config, "src/greeting.stories.tsx": greeting })
		const { code, out, err } = run(root, "capture")
		expect(err).toBe("")
		expect(code).toBe(0)
		expect(out).toContain("Saved 2 stories in docs/stories.")
		expect(list(join(root, "docs/stories"))).toEqual([
			"greeting--plain.svg",
			"greeting--plain.txt",
			"greeting--typed.svg",
			"greeting--typed.txt",
		])
		expect(read(root, "docs/stories/greeting--plain.txt")).toBe(
			"Hello <Ada> & 中文 😀 in dark\n\n\n",
		)
		expect(read(root, "docs/stories/greeting--typed.txt").split("\n")[0]).toBe("hi")
		const svg = read(root, "docs/stories/greeting--plain.svg")
		expect(svg).toStartWith('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="60"')
		expect(svg).toContain(">Hello</text>")
		expect(svg).toContain(">&lt;Ada&gt;</text>")
		expect(svg).toContain(">&amp;</text>")
		expect(svg).toContain(">中</text>")
		expect(svg).toContain("<title>Greeting: Plain</title>")
	})

	test("two runs give identical files, whatever the machine's environment", () => {
		const root = project({ "stories.config.tsx": config, "src/greeting.stories.tsx": greeting })
		expect(run(root, "capture").code).toBe(0)
		const first = list(join(root, "docs/stories")).map((file) => read(root, `docs/stories/${file}`))
		extraEnv = { TERM: "xterm-kitty", TMUX: "/tmp/tmux", SSH_CONNECTION: "1 2 3 4", COLUMNS: "200" }
		try {
			expect(run(root, "capture").code).toBe(0)
		} finally {
			extraEnv = {}
		}
		const second = list(join(root, "docs/stories")).map((file) =>
			read(root, `docs/stories/${file}`),
		)
		expect(second).toEqual(first)
	})

	test("a failed story is named with its error, the others still run, and it exits with 1", () => {
		const root = project({
			"stories.config.tsx": config,
			"src/greeting.stories.tsx": greeting,
			"src/broken.stories.tsx": `
/** @jsxImportSource @opentui/react */
import { useEffect, useState } from "react"
import config from "../stories.config.tsx"
const Throws = () => { throw new Error("drawing broke") }
const BreaksAfterFirstDraw = () => {
	const [broken, setBroken] = useState(false)
	useEffect(() => { setTimeout(() => setBroken(true), 0) }, [])
	if (broken) throw new Error("broke after the first drawing")
	return <text>fine at first</text>
}
const ThrowsInTimer = () => {
	useEffect(() => { setTimeout(() => { throw new Error("timer threw") }, 0) }, [])
	return <text>fine at first</text>
}
export const Drawing = config.meta({ component: Throws }).story()
export const Later = config.meta({ component: BreaksAfterFirstDraw }).story({
	// Waits for a timer of its own, which fires after the story's.
	play: () => new Promise((resolve) => setTimeout(resolve, 1)),
})
export const Timer = config.meta({ component: ThrowsInTimer }).story({
	// Waits for a timer of its own, which fires after the story's.
	play: () => new Promise((resolve) => setTimeout(resolve, 1)),
})
`,
			"src/unloadable.stories.tsx": `throw new Error("the file broke")`,
		})
		const { code, out, err } = run(root, "capture")
		expect(code).toBe(1)
		expect(err).toContain("FAIL src/broken.stories.tsx, export Drawing:\nError: drawing broke")
		expect(err).toContain(
			"FAIL src/broken.stories.tsx, export Later:\nError: broke after the first drawing",
		)
		// A timer's error can't be traced to its story, so it fails the run without taking a picture.
		expect(err).toContain(
			"FAIL an error thrown outside any story's drawing, while src/broken.stories.tsx, export Timer ran; it may come from an earlier story:\nError: timer threw",
		)
		expect(err).toContain("FAIL src/unloadable.stories.tsx didn't load:\nError: the file broke")
		expect(out).toContain("Saved 3 stories in docs/stories; 4 failed.")
		expect(list(join(root, "docs/stories"))).toEqual([
			"broken--timer.svg",
			"broken--timer.txt",
			"greeting--plain.svg",
			"greeting--plain.txt",
			"greeting--typed.svg",
			"greeting--typed.txt",
		])
	})

	test("two stories with the same id stop the command, naming both files, and save nothing", () => {
		const same = `
/** @jsxImportSource @opentui/react */
import config from "../stories.config.tsx"
export const Plain = config.meta({ title: "Same", render: () => <text>same</text> }).story()
`
		const root = project({
			"stories.config.tsx": config,
			"src/a.stories.tsx": same,
			"src/b.stories.tsx": same,
		})
		const { code, err } = run(root, "capture")
		expect(code).toBe(1)
		expect(err).toContain(
			'tuibook capture: two stories have the id "same--plain": src/a.stories.tsx, export Plain and src/b.stories.tsx, export Plain',
		)
		expect(() => readdirSync(join(root, "docs/stories"))).toThrow()
	})

	test("--theme draws every story in another theme of the config", () => {
		const root = project({ "stories.config.tsx": config, "src/greeting.stories.tsx": greeting })
		expect(run(root, "capture", "--theme", "light").code).toBe(0)
		expect(read(root, "docs/stories/greeting--plain.txt")).toStartWith(
			"Hello <Ada> & 中文 😀 in light",
		)
		const { code, err } = run(root, "capture", "--theme", "blue")
		expect(code).toBe(1)
		expect(err).toBe(
			'tuibook capture: no theme "blue" in the config, which lists "dark", "light"\n',
		)
	})

	test("--config takes a config elsewhere, whose folder the patterns and output start from", () => {
		const root = project({
			"book/my.config.tsx": config.replace("defineConfig({", 'defineConfig({ output: "pictures",'),
			"book/src/greeting.stories.tsx": greeting.replace(
				"../stories.config.tsx",
				"../my.config.tsx",
			),
		})
		expect(run(root, "capture", "--config", "book/my.config.tsx").code).toBe(0)
		expect(list(join(root, "book/pictures"))).toContain("greeting--plain.svg")
	})

	test("it explains a missing config, two configs, and a config that isn't one", () => {
		const root = project({ "README.md": "no config here" })
		expect(run(root, "capture").err).toContain(
			"tuibook capture: no stories.config.tsx or stories.config.ts in",
		)
		writeFileSync(join(root, "stories.config.tsx"), "export default {}")
		writeFileSync(join(root, "stories.config.ts"), "export default {}")
		expect(run(root, "capture").err).toContain(
			"both stories.config.tsx and stories.config.ts are in",
		)
		const { code, err } = run(root, "capture", "--config", "stories.config.ts")
		expect(code).toBe(1)
		expect(err).toContain("stories.config.ts must export the result of defineConfig")
		expect(run(root, "capture", "--config", "missing.ts").err).toContain(
			"no config file at missing.ts",
		)
	})

	test("it refuses an unknown command or option", () => {
		const root = project({})
		expect(run(root).code).toBe(2)
		expect(run(root, "snap").err).toContain('tuibook: no command "snap"')
		expect(run(root, "capture", "--out", "x").code).toBe(2)
		expect(run(root, "--help").out).toContain("Usage: tuibook capture")
	})
})

describe("captureStory", () => {
	const stories = defineConfig({ stories: "*.stories.tsx", size: { width: 20, height: 2 } })

	test("a story whose screen never stops changing fails after the limit", async () => {
		const Animated = () => {
			const renderer = useRenderer()
			const [frame, setFrame] = useState(0)
			useEffect(() => {
				renderer.requestLive()
				const timer = setInterval(() => setFrame((before) => before + 1), 5)
				return () => {
					clearInterval(timer)
					renderer.dropLive()
				}
			}, [renderer])
			return <text>{`frame ${frame}`}</text>
		}
		const story = stories.meta({ component: Animated }).story()
		await expect(captureStory(story, { timeoutMs: 200 })).rejects.toThrow(
			"tuibook: the screen was still changing after 0.2 s",
		)
	})

	test("a story whose play never ends fails after the limit, and its renderer is destroyed", async () => {
		let renderer: ReturnType<typeof useRenderer> | undefined
		const Grabs = () => {
			renderer = useRenderer()
			return <text>stuck</text>
		}
		const story = stories.meta({ component: Grabs }).story({ play: () => new Promise(() => {}) })
		await expect(captureStory(story, { timeoutMs: 100 })).rejects.toThrow(
			"tuibook: the story didn't finish its setup and play within 0.1 s",
		)
		expect(renderer?.isDestroyed).toBe(true)
	})

	test("a story stopped during its setup is given up, not drawn, once its setup ends", async () => {
		const slow = defineConfig({
			stories: "*.stories.tsx",
			setup: () => new Promise((resolve) => setTimeout(resolve, 50)),
		})
		const stop = new AbortController()
		const opening = openStory(slow.meta({ render: () => <text>late</text> }).story(), {
			signal: stop.signal,
		})
		const reason = new Error("stopped")
		stop.abort(reason)
		await expect(opening).rejects.toBe(reason)
	})

	test("an id comes only from letters and digits, so no title or name leaves the output folder", async () => {
		const story = stories
			.meta({ title: "../../etc/passwd", render: () => <text>x</text> })
			.story({ name: "..\\..\\x/<y>" })
		const { context } = await captureStory(story)
		expect(context.id).toBe("etc-passwd--x-y")
		expect(outputPath("/out", context.id, "svg")).toBe("/out/etc-passwd--x-y.svg")
	})

	test("outputPath refuses any id that could name another file", () => {
		expect(outputPath("/out/stories", "dialog--title-in-border", "txt")).toBe(
			"/out/stories/dialog--title-in-border.txt",
		)
		expect(outputPath("/out", "über-uns--ç1", "svg")).toBe("/out/über-uns--ç1.svg")
		for (const id of [
			"../x--y",
			"a/b--c",
			"a--b/../../c",
			"--x",
			"x--",
			"--",
			"",
			"a--b\u0000",
			".a--b",
			"a--b.svg",
		])
			expect(() => outputPath("/out", id, "svg")).toThrow("can't name a file")
	})
})
