import { type BoxRenderable, type KeyEvent, RGBA, TextAttributes } from "@opentui/core"
import { type ReactNode, useRef } from "react"
import { truncateText } from "../text/truncate-text.ts"
import { colors, dialogColors } from "../theme/colors.ts"
import { useDialogKeys } from "./dialog-keys.ts"

export interface DialogProps {
	readonly title: string
	/** Shown after the title, after ` · `, and shortened to the room the title leaves. */
	readonly detail?: string
	/** The frame's width in cells, border included. The content is 6 cells narrower. */
	readonly width: number
	/** The frame's height in cells, border included. Without it, the frame fits its content. */
	readonly height?: number
	/** The row under the last rule, for the keys the dialog takes. */
	readonly hints: ReactNode
	readonly children: ReactNode
	/** Called on Esc, unless `closeOnEscape` is false or `onKey` prevented the default. */
	readonly onClose: () => void
	/** True by default. */
	readonly closeOnEscape?: boolean
	/**
	 * Every key the dialog gets, except ctrl+c, before its own: call `key.preventDefault()` to keep
	 * Esc from closing it, or a key from the element focused inside it.
	 */
	readonly onKey?: (key: KeyEvent) => void
}

const DETAIL_SEPARATOR = " · "
/** Border and padding on each side of the content. */
const FRAME_CELLS = 6
/** How much of the page shows through the layer that dims it. */
const DIM_OPACITY = 150 / 255

/**
 * The layer that dims the page behind a dialog. V2 has no token for it, so it is the page's own
 * background, partly see-through. Where a theme leaves the page to the terminal there is no colour
 * to dim with, and the dialog's background stands in.
 */
const dimColor = (): RGBA => {
	const page = colors.background.base
	const { r, g, b } = page.a > 0 ? page : dialogColors().background.base
	return RGBA.fromValues(r, g, b, DIM_OPACITY)
}

const Rule = ({ color }: { readonly color: RGBA }) => (
	<box border={["top"]} borderStyle="single" borderColor={color} height={1} flexShrink={0} />
)

/**
 * A window over the page, centred, with the page dimmed behind it: the title, and an optional
 * detail, inside the frame, a rule, the content, a rule, and a row for key hints. While it is open,
 * keys go to it and to the element focused inside it, not to the screen behind (see
 * `dialog-keys.ts`). Render it as a child of the box that fills the terminal.
 */
export const Dialog = ({
	title,
	detail,
	width,
	height,
	hints,
	children,
	onClose,
	closeOnEscape = true,
	onKey,
}: DialogProps) => {
	const frame = useRef<BoxRenderable>(null)
	useDialogKeys({ frame, onClose, closeOnEscape, onKey })
	const theme = dialogColors()
	const room = width - FRAME_CELLS
	const fittedTitle = truncateText(title, room)
	const fittedDetail = detail
		? truncateText(detail, room - Bun.stringWidth(fittedTitle) - Bun.stringWidth(DETAIL_SEPARATOR))
		: ""
	return (
		<box
			position="absolute"
			left={0}
			top={0}
			width="100%"
			height="100%"
			zIndex={20}
			alignItems="center"
			justifyContent="center"
			backgroundColor={dimColor()}
		>
			<box
				ref={frame}
				border
				borderStyle="single"
				borderColor={theme.border.base}
				backgroundColor={theme.background.base}
				width={width}
				height={height ?? "auto"}
				flexDirection="column"
				paddingLeft={2}
				paddingRight={2}
			>
				<box height={1} flexShrink={0} flexDirection="row" overflow="hidden">
					<text fg={theme.text.base} attributes={TextAttributes.BOLD} wrapMode="none">
						{fittedTitle}
					</text>
					{fittedDetail && (
						<text fg={theme.text.muted} wrapMode="none">
							{DETAIL_SEPARATOR}
						</text>
					)}
					{fittedDetail && (
						<text fg={theme.text.base} wrapMode="none">
							{fittedDetail}
						</text>
					)}
				</box>
				<Rule color={theme.border.base} />
				<box flexGrow={1} flexDirection="column">
					{children}
				</box>
				<Rule color={theme.border.base} />
				<box height={1} flexShrink={0} flexDirection="row" overflow="hidden">
					{hints}
				</box>
			</box>
		</box>
	)
}
