import { join } from "node:path"
import { expect, test } from "bun:test"
import { run } from "./project.ts"

// committed/docs/stories was made on one machine and committed, so this fails when another
// machine, such as CI's Linux, draws the same stories differently. To make it again, in packages/tuibook:
//   bun src/cli.ts capture --config test/committed/stories.config.tsx
test("the committed pictures, text copies and pages of the test stories match on this machine", () => {
	const { code, out, err } = run(join(import.meta.dir, "committed"), "capture", "--check")
	expect(err).toBe("")
	expect(out).toContain("All 11 files in docs/stories match the stories.")
	expect(code).toBe(0)
})
