#!/usr/bin/env bun
/**
 * The `tuibook` command. For now its only subcommand is `capture`:
 *
 *   tuibook capture [--config <file>] [--theme <name>] [--check]
 */
import { parseArgs } from "node:util"
import { capture } from "./capture.ts"

const usage = `Usage: tuibook capture [--config <file>] [--theme <name>] [--check]

Draws every story and saves <id>.svg and <id>.txt of each, and a docs page, <title>.md, for each
component, in the config's output folder, and deletes the files it saved there for stories that
are gone.

  --config <file>  the config file; stories.config.tsx or stories.config.ts here when missing
  --theme <name>   draw every story in this theme of the config, instead of its own
  --check          write and delete nothing; list each file a run would change, and exit with 1
                   if a file differs or a story fails
  --help           show this help`

const parse = () => {
	try {
		return parseArgs({
			args: process.argv.slice(2),
			allowPositionals: true,
			options: {
				config: { type: "string" },
				theme: { type: "string" },
				check: { type: "boolean" },
				help: { type: "boolean" },
			},
		})
	} catch (error) {
		console.error(`tuibook: ${error instanceof Error ? error.message : String(error)}\n\n${usage}`)
		process.exit(2)
	}
}

const { values, positionals } = parse()
if (values.help) {
	console.log(usage)
	process.exit(0)
}
if (positionals.length !== 1 || positionals[0] !== "capture") {
	console.error(
		`${positionals.length === 0 ? "tuibook: no command" : `tuibook: no command "${positionals.join(" ")}"`}\n\n${usage}`,
	)
	process.exit(2)
}
// Exits even if a story left a timer running.
process.exit(
	await capture({
		cwd: process.cwd(),
		...(values.config === undefined ? {} : { config: values.config }),
		...(values.theme === undefined ? {} : { theme: values.theme }),
		check: values.check === true,
	}),
)
