import { readFileSync } from "node:fs"
import { expect, test } from "bun:test"

const folder = new URL("../../../docs/stories/", import.meta.url)
const read = (name: string) => readFileSync(new URL(name, folder), "utf8")

// `bun run test` checks that the pictures are current, so comparing them compares the stories.
test("no two stories give the same picture", () => {
	const { files } = JSON.parse(read("stories.json")) as { files: string[] }
	const pictures = files.filter((name) => name.endsWith(".svg"))
	expect(pictures.length).toBeGreaterThan(1)
	// Each picture names its story in a <title>, which is all that would differ between two copies.
	const byLook = new Map<string, string>()
	for (const name of pictures) {
		const look = read(name).replace(/<title>.*?<\/title>/s, "")
		expect({ name, sameAs: byLook.get(look) }).toEqual({ name, sameAs: undefined })
		byLook.set(look, name)
	}
})
