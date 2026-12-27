/** @jsxImportSource @opentui/react */
import config from "./stories.config.tsx"

const meta = config.meta({
	render: (_, { theme }) => (
		<box flexDirection="column">
			<text>{`theme ${theme}`}</text>
			<text>┌─┬─┐ ━━ ║ ░▒▓█ ▀▄</text>
			<text>
				<span fg="#ff0000">red</span> <u>under</u> <i>italic</i> <span attributes={2}>dim</span>
			</text>
		</box>
	),
})

export const Shapes = meta.story()
