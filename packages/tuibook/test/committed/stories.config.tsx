/**
 * Test stories whose files are committed in docs/stories, which `test/committed.test.ts` checks
 * with `tuibook capture --check`: files made on one machine must match on another.
 */
import { defineConfig } from "../../src/react.tsx"

export default defineConfig({
	stories: "*.stories.tsx",
	themes: ["dark", "light"],
	size: { width: 36, height: 7 },
})
