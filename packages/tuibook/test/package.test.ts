import { readFileSync } from "node:fs"
import { expect, test } from "bun:test"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")

// npm packs only files inside the package's folder, so the package holds its own copy.
test("the package's LICENSE is the repo's", () => {
	expect(read("../LICENSE")).toBe(read("../../../LICENSE"))
})
