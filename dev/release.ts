/**
 * The choices `.github/workflows/release.yml` makes for each package, so they can be tested here
 * (test/release.test.ts). Only the "Test and pack" job runs this file; the publish job runs no code
 * from the repo. docs/releasing.md has the whole process.
 *
 *   bun dev/release.ts plan                 # which package versions this commit releases
 *   bun dev/release.ts pack <dir>           # pack those into <dir> and record each tarball's SHA-256
 *   bun dev/release.ts check <dir>          # check each tarball in <dir> from a throwaway project
 *
 * `plan` reads GITHUB_SHA, and `pack` and `check` read PACK, the list `plan` wrote. `plan` and `pack`
 * write their lists to GITHUB_OUTPUT as one line of JSON.
 */
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

/** The packages that release.yml can publish, and the tag each version gets. */
export const releasable = [
	{ dir: "packages/tui-kit", name: "@carlesandres/tui-kit", tagPrefix: "v" },
	{ dir: "packages/tuibook", name: "tuibook", tagPrefix: "tuibook@" },
] as const

export type Releasable = (typeof releasable)[number]

/**
 * What a release does with one package version:
 * - `publish`: pack it, publish it to npm and tag it.
 * - `by-hand`: pack it and tag it, but publish nothing. The package is not on npm yet, and npm
 *   accepts a Trusted Publisher only for a package that exists, so a person publishes its first
 *   version from this run's tarball, and a rerun of the tag job then tags it.
 * - `tag`: it is on npm already, from an earlier attempt of this run, so only tag it.
 */
export type Action = "publish" | "by-hand" | "tag"

export type Item = {
	name: Releasable["name"]
	dir: Releasable["dir"]
	version: string
	tag: string
	tarball: string
	action: Action
}

export type Repo = {
	/** The package's package.json, parsed. */
	manifest: (dir: string) => unknown
	/** The commit whose diff last changed a `"version":` line in the package's package.json. */
	versionSetter: (dir: string) => string
	/** The package's CHANGELOG.md, or undefined when it has none. */
	changelog: (dir: string) => string | undefined
	/** The folders in packages/ that hold a package.json, as `packages/<name>`. */
	packageDirs: () => string[]
	/** `npm view <spec> <field>`: its output, or undefined when npm answers E404. Throws otherwise. */
	npmView: (spec: string, field: string) => string | undefined
	/** The account names `npm owner ls <name>` lists, one per line before each email. Throws on error. */
	npmOwners: (name: string) => string[]
}

export type Plan = {
	/** Versions to pack: `publish` and `by-hand`. */
	pack: Item[]
	/** Versions to tag: all of them. */
	release: Item[]
	/** One line each, for the log. */
	notices: string[]
	warnings: string[]
	/** Any error stops the release of every package in this run. */
	errors: string[]
}

export const repositoryUrl = "git+https://github.com/carlesandres/tui-kit.git"

/**
 * The npm account that owns every package here, alone. `npm owner ls` reads the package's owners,
 * which only its owners can change. Not `npm view <name> maintainers`, which comes from the newest
 * version's data, and not repository.url, which any publisher writes.
 */
export const npmOwner = "carlesandres"

const stable = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/
const commit = /^[0-9a-f]{40}$/

/** npm pack's file name: `@scope/name` becomes `scope-name-<version>.tgz`. */
export const tarballName = (name: string, version: string) =>
	`${name.replace(/^@/, "").replace("/", "-")}-${version}.tgz`

type Manifest = {
	name?: unknown
	version?: unknown
	private?: unknown
	publishConfig?: { access?: unknown; provenance?: unknown }
	repository?: { url?: unknown; directory?: unknown }
}

/**
 * What a package.json must say for release.yml to publish it, found before anything reaches npm:
 * Trusted Publishing needs `repository.url` to match the repo, and `publishConfig` makes a person's
 * `npm publish` ask for provenance too, as release.yml's does.
 */
export const manifestProblems = (pkg: Releasable, manifest: Manifest): string[] => {
	const problems: string[] = []
	if (manifest.publishConfig?.access !== "public" || manifest.publishConfig.provenance !== true)
		problems.push(
			`${pkg.dir}/package.json needs "publishConfig": { "access": "public", "provenance": true }`,
		)
	if (manifest.repository?.url !== repositoryUrl || manifest.repository.directory !== pkg.dir)
		problems.push(
			`${pkg.dir}/package.json needs "repository": { "url": "${repositoryUrl}", "directory": "${pkg.dir}" }`,
		)
	return problems
}

export const plan = (repo: Repo, sha: string): Plan => {
	const result: Plan = { pack: [], release: [], notices: [], warnings: [], errors: [] }
	if (!commit.test(sha)) {
		result.errors.push(`GITHUB_SHA is not a commit: ${JSON.stringify(sha)}`)
		return result
	}
	const known = new Set<string>(releasable.map((pkg) => pkg.dir))
	for (const dir of repo.packageDirs()) {
		if (known.has(dir)) continue
		let manifest: Manifest
		try {
			manifest = repo.manifest(dir) as Manifest
		} catch (error) {
			result.errors.push(
				`${dir}/package.json can't be read: ${error instanceof Error ? error.message : String(error)}`,
			)
			continue
		}
		if (manifest.private !== true)
			result.errors.push(
				`${dir} is not private, but release.yml can't publish it: add it to dev/release.ts.`,
			)
	}
	for (const pkg of releasable) {
		try {
			planPackage(repo, sha, pkg, result)
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			result.errors.push(
				`${pkg.name}: could not plan its release, so nothing is released: ${message}`,
			)
		}
	}
	return result
}

const planPackage = (repo: Repo, sha: string, pkg: Releasable, result: Plan) => {
	const manifest = repo.manifest(pkg.dir) as Manifest
	if (manifest.name !== pkg.name) {
		result.errors.push(
			`${pkg.dir}/package.json names ${JSON.stringify(manifest.name)}, not ${pkg.name}.`,
		)
		return
	}
	if (manifest.private === true) {
		result.notices.push(`${pkg.name} is private: not released.`)
		return
	}
	const version = manifest.version
	if (version === "0.0.0") {
		result.notices.push(
			`${pkg.name} is at 0.0.0, the placeholder before its first version: not released.`,
		)
		return
	}
	if (typeof version !== "string" || !stable.test(version)) {
		result.errors.push(
			`${pkg.name}: only stable versions are released, not ${JSON.stringify(version)}.`,
		)
		return
	}
	const problems = manifestProblems(pkg, manifest)
	if (problems.length > 0) {
		result.errors.push(...problems.map((problem) => `${pkg.name}: ${problem}.`))
		return
	}
	const item = (action: Action): Item => ({
		name: pkg.name,
		dir: pkg.dir,
		version,
		tag: `${pkg.tagPrefix}${version}`,
		tarball: tarballName(pkg.name, version),
		action,
	})
	// Publishes only from the commit that set the version, so npm never gets code that came later.
	const setter = repo.versionSetter(pkg.dir)
	// npm answers E404 for an unknown package, and E404 or nothing for an unknown version.
	const exists = repo.npmView(pkg.name, "name") !== undefined
	// A name someone else took first: never publish to it or tag its versions as this repo's.
	if (exists && repo.npmOwners(pkg.name).join() !== npmOwner) {
		result.errors.push(
			`${pkg.name} on npm is not this repo's package: its only owner is not ${npmOwner}.`,
		)
		return
	}
	if (repo.npmView(`${pkg.name}@${version}`, "version") === version) {
		if (setter === sha) {
			result.notices.push(`${pkg.name}@${version} is on npm already: only tagging it.`)
			result.release.push(item("tag"))
		} else result.notices.push(`${pkg.name}@${version} is on npm already: nothing to release.`)
		return
	}
	if (setter !== sha) {
		if (exists)
			result.errors.push(
				`${pkg.name}@${version} was set by ${setter}, not by this commit. Rerun the release run of ${setter}.`,
			)
		// The first version waits for a person, and later pushes must not fail meanwhile.
		else
			result.warnings.push(
				`${pkg.name} is not on npm yet: publish ${version} by hand from the release run of ${setter} (docs/releasing.md).`,
			)
		return
	}
	const changelog = repo.changelog(pkg.dir)
	if (changelog === undefined || !changelog.split("\n").includes(`## ${version}`)) {
		result.errors.push(
			`${pkg.dir}/CHANGELOG.md has no ## ${version}: set versions through the version pull request.`,
		)
		return
	}
	const next = item(exists ? "publish" : "by-hand")
	if (!exists)
		result.warnings.push(
			`${pkg.name} is not on npm yet: its first version, ${version}, is packed but not published. Publish it by hand (docs/releasing.md).`,
		)
	result.pack.push(next)
	result.release.push(next)
}

/** Reads a list that `plan` wrote, refusing anything `plan` would not have written. */
export const parseItems = (json: string): Item[] => {
	const items: unknown = JSON.parse(json)
	if (!Array.isArray(items)) throw new Error("the list is not an array")
	return items.map((value: Partial<Item>) => {
		const pkg = releasable.find((known) => known.name === value.name && known.dir === value.dir)
		const version = String(value.version)
		if (
			pkg === undefined ||
			!stable.test(version) ||
			value.tag !== `${pkg.tagPrefix}${version}` ||
			value.tarball !== tarballName(pkg.name, version) ||
			!["publish", "by-hand", "tag"].includes(String(value.action))
		)
			throw new Error(`not an item the plan makes: ${JSON.stringify(value)}`)
		// Rebuilt, so no field the plan doesn't make reaches the publish job.
		return {
			name: pkg.name,
			dir: pkg.dir,
			version,
			tag: value.tag,
			tarball: value.tarball,
			action: value.action as Action,
		}
	})
}

const root = join(import.meta.dir, "..")

const run = (command: string[], cwd = root) => {
	const result = Bun.spawnSync(command, { cwd, stdout: "pipe", stderr: "pipe" })
	return {
		ok: result.exitCode === 0,
		stdout: result.stdout.toString(),
		stderr: result.stderr.toString(),
	}
}

export const gitRepo = (cwd: string): Repo => ({
	manifest: (dir) => JSON.parse(readFileSync(join(cwd, dir, "package.json"), "utf8")),
	versionSetter: (dir) => {
		// Merge commits show no diff here, which is fine while main allows only squash merges.
		const log = run(
			["git", "log", "-1", "--format=%H", '-G"version":', "--", `${dir}/package.json`],
			cwd,
		)
		if (!log.ok) throw new Error(`git log failed: ${log.stderr}`)
		return log.stdout.trim()
	},
	changelog: (dir) => {
		const file = join(cwd, dir, "CHANGELOG.md")
		return existsSync(file) ? readFileSync(file, "utf8") : undefined
	},
	packageDirs: () =>
		readdirSync(join(cwd, "packages"))
			.map((name) => `packages/${name}`)
			.filter((dir) => existsSync(join(cwd, dir, "package.json")))
			.sort(),
	npmView: (spec, field) => {
		const view = run(["npm", "view", spec, field])
		if (view.ok) return view.stdout.trim() || undefined
		if (view.stderr.includes("E404")) return undefined
		throw new Error(view.stderr.trim())
	},
	npmOwners: (name) => {
		const owners = run(["npm", "owner", "ls", name])
		if (!owners.ok) throw new Error(owners.stderr.trim())
		// Each line is "<name> <email>"; only the names leave this function, so no email is printed.
		return owners.stdout
			.split("\n")
			.filter(Boolean)
			.map((line) => line.split(" ")[0] ?? "")
	},
})

/** Text on one line, with each run of whitespace, newlines included, as one space. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim()

const output = (values: Record<string, unknown>) => {
	const file = process.env["GITHUB_OUTPUT"]
	if (!file) throw new Error("GITHUB_OUTPUT is not set")
	for (const [key, value] of Object.entries(values))
		appendFileSync(file, `${key}=${JSON.stringify(value)}\n`)
}

const main = (command: string | undefined, folder: string | undefined) => {
	if (command === "plan") {
		const result = plan(gitRepo(root), process.env["GITHUB_SHA"] ?? "")
		// One line each: npm's or git's error text must not start a line of its own, which Actions
		// could read as a workflow command.
		for (const line of result.notices) console.log(oneLine(line))
		for (const line of result.warnings)
			console.log(`::warning title=Not published::${oneLine(line)}`)
		for (const line of result.errors) console.log(`::error title=Not released::${oneLine(line)}`)
		if (result.errors.length > 0) return 1
		for (const item of result.pack)
			console.log(`To pack: ${item.name}@${item.version} (${item.action}).`)
		output({ pack: result.pack, release: result.release })
		return 0
	}
	if ((command !== "pack" && command !== "check") || !folder) {
		console.error("Usage: bun dev/release.ts plan | pack <dir> | check <dir>")
		return 2
	}
	const dir = resolve(folder)
	const items = parseItems(process.env["PACK"] ?? "")
	if (command === "pack") {
		// Writes the type files and packs with --ignore-scripts, as the publish does (each package's
		// dev/check-pack.ts), then records the tarball's hash before `check` runs packages that no
		// lockfile pins. The publish job publishes only a tarball with this hash.
		const publish = []
		for (const item of items) {
			const packed = run([process.execPath, "run", "--cwd", item.dir, "pack:check", "--out", dir])
			const tarball = join(dir, item.tarball)
			if (!packed.ok || !existsSync(tarball)) {
				console.error(`${packed.stdout}${packed.stderr}`)
				console.log(`::error title=Not packed::${item.name}@${item.version}`)
				return 1
			}
			const sha256 = new Bun.CryptoHasher("sha256").update(readFileSync(tarball)).digest("hex")
			console.log(`${item.tarball}: ${sha256}`)
			if (item.action === "publish") publish.push({ ...item, sha256 })
		}
		output({ publish })
		return 0
	}
	// Checks every tarball, even after one fails, so each package reports.
	let failed = 0
	for (const item of items) {
		console.log(`::group::pack:check of ${item.tarball}`)
		const checked = Bun.spawnSync(
			[
				process.execPath,
				"run",
				"--cwd",
				item.dir,
				"pack:check",
				"--tarball",
				join(dir, item.tarball),
			],
			{ cwd: root, stdout: "inherit", stderr: "inherit" },
		)
		console.log("::endgroup::")
		if (checked.exitCode !== 0) {
			console.log(`::error title=pack:check failed::${item.name}@${item.version}`)
			failed = 1
		}
	}
	return failed
}

if (import.meta.main) process.exit(main(process.argv[2], process.argv[3]))
