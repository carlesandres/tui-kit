/** @jsxImportSource @opentui/react */
import config from "./stories.config.tsx"

const Panel = ({ title, text }: { title: string; text: string }) => (
	<box border borderStyle="rounded" title={title} borderColor="#7aa2f7" backgroundColor="#16161e">
		<text fg="#c0caf5">{text}</text>
		<text fg="#565f89">
			<strong>esc</strong> close
		</text>
	</box>
)

const meta = config.meta({
	component: Panel,
	description: "A box with a rounded border, a title in it and two colours. See *this* <b>.",
	args: { title: "Rename", text: "notes.md" },
})

export const Plain = meta.story()
export const WideText = meta.story({
	description: "Wide characters and emoji take two cells: ada@example.com, https://example.com.",
	args: { title: "中文 😀", text: "über 日本語 ✓ 👍🏽" },
})
export const Typed = meta.story({
	render: () => (
		<box border title="Type">
			<input focused placeholder="type here" />
		</box>
	),
	play: async ({ type }) => {
		await type("hi there")
	},
})
