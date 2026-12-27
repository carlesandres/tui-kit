import { readFileSync } from "node:fs"
import { describe, expect, test } from "bun:test"
import {
	gitRepo,
	manifestProblems,
	npmOwner,
	oneLine,
	parseItems,
	plan,
	releasable,
	repositoryUrl,
	tarballName,
	type Repo,
} from "../dev/release.ts"

const sha = "a".repeat(40)
const older = "b".repeat(40)

type Package = {
	version: string
	private?: boolean
	setBy?: string
	changelog?: string | undefined
	/** Versions on npm; undefined means the package is not on npm at all. */
	npm?: string[] | undefined
	/** The package's owners on npm; the repo's owner alone by default. */
	npmOwners?: string[]
	manifest?: Record<string, unknown>
}

const manifestFor = (dir: string, name: string, pkg: Package) => ({
	name,
	version: pkg.version,
	...(pkg.private ? { private: true } : {}),
	publishConfig: { access: "public", provenance: true },
	repository: { type: "git", url: repositoryUrl, directory: dir },
	...pkg.manifest,
})

/** A repo with both packages, each as given; by default released before, at the version shown. */
const repo = (
	kit: Package,
	book: Package,
	options: { extraDirs?: Record<string, { private?: boolean }>; npmFails?: boolean } = {},
): Repo => {
	const packages: Record<string, { name: string; pkg: Package }> = {
		"packages/tui-kit": { name: "@carlesandres/tui-kit", pkg: kit },
		"packages/tuibook": { name: "tuibook", pkg: book },
	}
	const byName = (name: string) => Object.values(packages).find((entry) => entry.name === name)?.pkg
	return {
		manifest: (dir) => {
			const extra = options.extraDirs?.[dir]
			if (extra) return { name: dir, version: "1.0.0", ...extra }
			const entry = packages[dir]!
			return manifestFor(dir, entry.name, entry.pkg)
		},
		versionSetter: (dir) => packages[dir]!.pkg.setBy ?? older,
		changelog: (dir) => {
			const { pkg } = packages[dir]!
			return "changelog" in pkg ? pkg.changelog : `# ${dir}\n\n## ${pkg.version}\n\n- A change.\n`
		},
		packageDirs: () => [...Object.keys(packages), ...Object.keys(options.extraDirs ?? {})].sort(),
		npmView: (spec, field) => {
			if (options.npmFails) throw new Error("npm ERR! code ETIMEDOUT")
			const at = spec.lastIndexOf("@")
			const [name, version] = at > 0 ? [spec.slice(0, at), spec.slice(at + 1)] : [spec, undefined]
			const versions = byName(name)?.npm
			if (versions === undefined) return undefined
			if (field === "name") return name
			return version !== undefined && versions.includes(version) ? version : undefined
		},
		npmOwners: (name) => byName(name)?.npmOwners ?? [npmOwner],
	}
}

const released = (result: ReturnType<typeof plan>) => ({
	pack: result.pack.map((item) => `${item.name}@${item.version} ${item.action}`),
	release: result.release.map((item) => `${item.tag} ${item.action}`),
	errors: result.errors,
})

// A version pull request that bumps a package sets its version in the merge commit, `sha`.
const bumped = (version: string, npm: string[]): Package => ({ version, setBy: sha, npm })
const unchanged = (version: string): Package => ({ version, npm: [version] })

describe("plan", () => {
	test("a change to tui-kit only releases tui-kit, tagged v<version>", () => {
		const result = plan(repo(bumped("0.3.0", ["0.2.0"]), unchanged("0.1.0")), sha)
		expect(released(result)).toEqual({
			pack: ["@carlesandres/tui-kit@0.3.0 publish"],
			release: ["v0.3.0 publish"],
			errors: [],
		})
		expect(result.pack[0]).toEqual({
			name: "@carlesandres/tui-kit",
			dir: "packages/tui-kit",
			version: "0.3.0",
			tag: "v0.3.0",
			tarball: "carlesandres-tui-kit-0.3.0.tgz",
			action: "publish",
		})
	})

	test("a change to tuibook only releases tuibook, tagged tuibook@<version>", () => {
		const result = plan(repo(unchanged("0.2.0"), bumped("0.1.1", ["0.1.0"])), sha)
		expect(released(result)).toEqual({
			pack: ["tuibook@0.1.1 publish"],
			release: ["tuibook@0.1.1 publish"],
			errors: [],
		})
		expect(result.pack[0]?.tarball).toBe("tuibook-0.1.1.tgz")
	})

	test("a change to both releases both", () => {
		const result = plan(repo(bumped("0.3.0", ["0.2.0"]), bumped("0.2.0", ["0.1.0"])), sha)
		expect(released(result)).toEqual({
			pack: ["@carlesandres/tui-kit@0.3.0 publish", "tuibook@0.2.0 publish"],
			release: ["v0.3.0 publish", "tuibook@0.2.0 publish"],
			errors: [],
		})
	})

	test("a commit that changes no version releases nothing and fails nothing", () => {
		const result = plan(repo(unchanged("0.2.0"), unchanged("0.1.0")), sha)
		expect(released(result)).toEqual({ pack: [], release: [], errors: [] })
		expect(result.notices).toEqual([
			"@carlesandres/tui-kit@0.2.0 is on npm already: nothing to release.",
			"tuibook@0.1.0 is on npm already: nothing to release.",
		])
	})

	test("a private package is never released, even with a new version", () => {
		const result = plan(
			repo(bumped("0.2.1", ["0.2.0"]), { ...bumped("0.1.0", []), private: true }),
			sha,
		)
		expect(released(result).pack).toEqual(["@carlesandres/tui-kit@0.2.1 publish"])
		expect(result.notices).toContain("tuibook is private: not released.")
	})

	test("a private package at 0.0.0 that is not on npm, as tuibook was before its first version, releases nothing", () => {
		const result = plan(
			repo(unchanged("0.2.0"), { version: "0.0.0", private: true, npm: undefined }),
			sha,
		)
		expect(released(result)).toEqual({ pack: [], release: [], errors: [] })
	})

	test("0.0.0 is the placeholder before a first version, and is not released", () => {
		const result = plan(
			repo(unchanged("0.2.0"), { version: "0.0.0", setBy: sha, npm: undefined }),
			sha,
		)
		expect(released(result)).toEqual({ pack: [], release: [], errors: [] })
	})

	describe("a package's first version, which npm only takes from a person", () => {
		const first = { version: "0.1.0", setBy: sha, npm: undefined }

		test("is packed and tagged but not published, and the other package still publishes", () => {
			const result = plan(repo(bumped("0.3.0", ["0.2.0"]), first), sha)
			expect(released(result)).toEqual({
				pack: ["@carlesandres/tui-kit@0.3.0 publish", "tuibook@0.1.0 by-hand"],
				release: ["v0.3.0 publish", "tuibook@0.1.0 by-hand"],
				errors: [],
			})
			expect(result.warnings).toEqual([
				"tuibook is not on npm yet: its first version, 0.1.0, is packed but not published. Publish it by hand (docs/releasing.md).",
			])
		})

		test("doesn't fail later pushes while it waits", () => {
			const result = plan(repo(bumped("0.3.0", ["0.2.0"]), { ...first, setBy: older }), sha)
			expect(released(result)).toEqual({
				pack: ["@carlesandres/tui-kit@0.3.0 publish"],
				release: ["v0.3.0 publish"],
				errors: [],
			})
			expect(result.warnings[0]).toContain(`from the release run of ${older}`)
		})

		test("once published by hand, a rerun of its run only tags it", () => {
			const result = plan(repo(unchanged("0.2.0"), { ...first, npm: ["0.1.0"] }), sha)
			expect(released(result)).toEqual({ pack: [], release: ["tuibook@0.1.0 tag"], errors: [] })
		})
	})

	test("a rerun after npm got both versions only tags them, and publishes nothing", () => {
		const result = plan(repo(bumped("0.3.0", ["0.3.0"]), bumped("0.2.0", ["0.2.0"])), sha)
		expect(released(result)).toEqual({
			pack: [],
			release: ["v0.3.0 tag", "tuibook@0.2.0 tag"],
			errors: [],
		})
	})

	test("a rerun after one package published only publishes the other", () => {
		const result = plan(repo(bumped("0.3.0", ["0.3.0"]), bumped("0.2.0", ["0.1.0"])), sha)
		expect(released(result)).toEqual({
			pack: ["tuibook@0.2.0 publish"],
			release: ["v0.3.0 tag", "tuibook@0.2.0 publish"],
			errors: [],
		})
	})

	test("a name that someone else owns on npm stops the release, and nothing is tagged", () => {
		for (const npmOwners of [
			["someone"],
			["someone", "carlesandres"],
			["carlesandres", "someone"],
		]) {
			const taken = { ...bumped("0.1.0", ["0.1.0"]), npmOwners }
			const result = plan(repo(unchanged("0.2.0"), taken), sha)
			expect(released(result)).toEqual({
				pack: [],
				release: [],
				errors: [`tuibook on npm is not this repo's package: its only owner is not ${npmOwner}.`],
			})
		}
	})

	test("a version that an earlier commit set and npm doesn't have stops the release", () => {
		const result = plan(repo(bumped("0.3.0", ["0.2.0"]), { version: "0.2.0", npm: ["0.1.0"] }), sha)
		expect(result.errors).toEqual([
			`tuibook@0.2.0 was set by ${older}, not by this commit. Rerun the release run of ${older}.`,
		])
	})

	test("a version with no changelog section stops the release", () => {
		const noSection = plan(
			repo(unchanged("0.2.0"), { ...bumped("0.2.0", ["0.1.0"]), changelog: "## 0.1.0\n" }),
			sha,
		)
		expect(noSection.errors).toEqual([
			"packages/tuibook/CHANGELOG.md has no ## 0.2.0: set versions through the version pull request.",
		])
		const noFile = plan(
			repo(unchanged("0.2.0"), { ...bumped("0.2.0", ["0.1.0"]), changelog: undefined }),
			sha,
		)
		expect(noFile.errors).toHaveLength(1)
		// The heading must be the whole line.
		const prefix = plan(
			repo(unchanged("0.2.0"), { ...bumped("0.2.0", ["0.1.0"]), changelog: "## 0.2.0-x\n" }),
			sha,
		)
		expect(prefix.errors).toHaveLength(1)
	})

	test("only stable versions are released", () => {
		for (const version of ["0.3.0-beta.1", "1.0", "01.0.0", "0.3.0\n::error::x"]) {
			const result = plan(repo(bumped(version, ["0.2.0"]), unchanged("0.1.0")), sha)
			expect(result.errors).toEqual([
				`@carlesandres/tui-kit: only stable versions are released, not ${JSON.stringify(version)}.`,
			])
		}
	})

	test("a package whose name changed stops the release", () => {
		const result = plan(
			repo({ ...bumped("0.3.0", ["0.2.0"]), manifest: { name: "tui-kit" } }, unchanged("0.1.0")),
			sha,
		)
		expect(result.errors).toEqual([
			`packages/tui-kit/package.json names "tui-kit", not @carlesandres/tui-kit.`,
		])
	})

	test("a public package without publishConfig or the repo's url stops the release", () => {
		const result = plan(
			repo(unchanged("0.2.0"), {
				...bumped("0.2.0", ["0.1.0"]),
				manifest: { publishConfig: undefined },
			}),
			sha,
		)
		expect(result.errors[0]).toContain(
			`"publishConfig": { "access": "public", "provenance": true }`,
		)
		const fork = plan(
			repo(unchanged("0.2.0"), {
				...bumped("0.2.0", ["0.1.0"]),
				manifest: {
					repository: {
						url: "git+https://github.com/someone/tui-kit.git",
						directory: "packages/tuibook",
					},
				},
			}),
			sha,
		)
		expect(fork.errors[0]).toContain(`"url": "${repositoryUrl}"`)
	})

	test("a public package that release.yml doesn't know stops the release; a private one doesn't", () => {
		const extra = plan(
			repo(unchanged("0.2.0"), unchanged("0.1.0"), { extraDirs: { "packages/other": {} } }),
			sha,
		)
		expect(extra.errors).toEqual([
			"packages/other is not private, but release.yml can't publish it: add it to dev/release.ts.",
		])
		const privateExtra = plan(
			repo(unchanged("0.2.0"), unchanged("0.1.0"), {
				extraDirs: { "packages/other": { private: true } },
			}),
			sha,
		)
		expect(privateExtra.errors).toEqual([])
	})

	test("an npm error other than E404 stops the release", () => {
		const result = plan(
			repo(bumped("0.3.0", ["0.2.0"]), unchanged("0.1.0"), { npmFails: true }),
			sha,
		)
		expect(result.errors[0]).toBe(
			"@carlesandres/tui-kit: could not plan its release, so nothing is released: npm ERR! code ETIMEDOUT",
		)
		expect(result.pack).toEqual([])
	})

	test("GITHUB_SHA must be a commit", () => {
		expect(plan(repo(unchanged("0.2.0"), unchanged("0.1.0")), "main").errors).toEqual([
			'GITHUB_SHA is not a commit: "main"',
		])
	})
})

describe("parseItems", () => {
	const item = plan(repo(bumped("0.3.0", ["0.2.0"]), bumped("0.1.1", ["0.1.0"])), sha).pack

	test("reads what plan writes", () => {
		expect(parseItems(JSON.stringify(item))).toEqual(item)
		expect(parseItems("[]")).toEqual([])
	})

	test("refuses anything plan would not write", () => {
		const changed = (change: Record<string, unknown>) => JSON.stringify([{ ...item[0], ...change }])
		for (const change of [
			{ name: "left-pad" },
			{ dir: "packages/tuibook" },
			{ dir: "../elsewhere" },
			{ version: "0.3.0-x" },
			{ tag: "tuibook@0.3.0" },
			{ tarball: "../carlesandres-tui-kit-0.3.0.tgz" },
			{ action: "delete" },
		])
			expect(() => parseItems(changed(change))).toThrow("not an item the plan makes")
		expect(() => parseItems("{}")).toThrow("not an array")
	})

	test("drops fields plan doesn't write", () => {
		expect(parseItems(JSON.stringify([{ ...item[0], sha256: "f".repeat(64), extra: 1 }]))).toEqual([
			item[0]!,
		])
	})
})

test("oneLine keeps error text from starting a line of its own", () => {
	expect(oneLine("npm error code E500\n::add-mask::x\r\n  more ")).toBe(
		"npm error code E500 ::add-mask::x more",
	)
})

test("tarball names follow npm pack", () => {
	expect(tarballName("@carlesandres/tui-kit", "0.2.0")).toBe("carlesandres-tui-kit-0.2.0.tgz")
	expect(tarballName("tuibook", "0.1.0")).toBe("tuibook-0.1.0.tgz")
})

describe("this repo", () => {
	const here = gitRepo(new URL("..", import.meta.url).pathname)

	test("every package is either private or one release.yml publishes", () => {
		const known = releasable.map((pkg) => pkg.dir as string)
		for (const dir of here.packageDirs())
			if (!known.includes(dir))
				expect({ dir, private: (here.manifest(dir) as { private?: unknown }).private }).toEqual({
					dir,
					private: true,
				})
	})

	// So a pull request that makes a package public finds out here, not in the release.
	test("every public package has what the release needs", () => {
		for (const pkg of releasable) {
			const manifest = here.manifest(pkg.dir) as { name: string; private?: boolean }
			expect(manifest.name).toBe(pkg.name)
			if (manifest.private !== true) expect(manifestProblems(pkg, manifest)).toEqual([])
		}
	})
})

// release.yml runs it before installing anything, with Bun's auto-install off.
test("dev/release.ts imports only Node's built-in modules", () => {
	const source = readFileSync(new URL("../dev/release.ts", import.meta.url), "utf8")
	const imports = [...source.matchAll(/^import .* from "([^"]+)"/gm)].map((match) => match[1])
	expect(imports.length).toBeGreaterThan(0)
	expect(imports.filter((name) => !name?.startsWith("node:"))).toEqual([])
})
