import { type BoxRenderable, type KeyEvent, RGBA, TextAttributes } from "@opentui/core"
import { useTerminalDimensions } from "@opentui/react"
import { type ReactNode, useRef } from "react"
import { truncateText } from "../text/truncate-text.ts"
import { colors, dialogColors } from "../theme/colors.ts"
import { useDialogKeys } from "./dialog-keys.ts"

export interface DialogProps {
	readonly title: string
	/** Shown after the title, after ` · `, and shortened to the room the title leaves. */
	readonly detail?: string
	/**
	 * `"inside"` (the default) puts the title on its own row inside the frame, over a rule; `"border"`
	 * sets it into the top border line, with no title row and no rule.
	 */
	readonly titlePosition?: "inside" | "border"
	/** The frame's width in cells, border included. The content is 6 cells narrower. */
	readonly width: number
	/**
	 * The frame's height in cells, border included. Without it, the frame fits its content. Either
	 * way it is no taller than the terminal leaves after `marginY`.
	 */
	readonly height?: number
	/**
	 * The rows kept free of the dialog above it and below it, counted from the terminal's edges: 2 by
	 * default. Content that doesn't fit is cut. On a terminal too short for it, the margin gives way
	 * before the title, the hints or the first row of content.
	 */
	readonly marginY?: number
	/** The row under the last rule, for the keys the dialog takes. */
	readonly hints: ReactNode
	/** Where the hints sit in their row: `"left"` (the default) or `"right"`. */
	readonly hintsAlignment?: "left" | "right"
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
/**
 * The rows a frame needs besides its content: the border, the rule and the hints, and with the title
 * inside, the title row and its rule.
 */
const CHROME_ROWS = { inside: 6, border: 4 } as const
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

/** The title, bold, then ` · ` and the detail. None of it can be selected with the mouse. */
const TitleText = ({ title, detail }: { readonly title: string; readonly detail: string }) => {
	const theme = dialogColors()
	return (
		<>
			<text
				fg={theme.text.base}
				attributes={TextAttributes.BOLD}
				wrapMode="none"
				selectable={false}
			>
				{title}
			</text>
			{detail && (
				<text fg={theme.text.muted} wrapMode="none" selectable={false}>
					{DETAIL_SEPARATOR}
				</text>
			)}
			{detail && (
				<text fg={theme.text.base} wrapMode="none" selectable={false}>
					{detail}
				</text>
			)}
		</>
	)
}

/**
 * A window over the page, centred, with the page dimmed behind it: the title, and an optional
 * detail, inside the frame or in its top border, a rule, the content, a rule, and a row for key
 * hints. It stays `marginY` rows clear of the terminal's top and bottom edges. While it is open,
 * keys go to it and to the element focused inside it, not to the screen behind (see
 * `dialog-keys.ts`). Render it as a child of the box that fills the terminal.
 */
export const Dialog = ({
	title,
	detail,
	titlePosition = "inside",
	width,
	height,
	marginY = 2,
	hints,
	hintsAlignment = "left",
	children,
	onClose,
	closeOnEscape = true,
	onKey,
}: DialogProps) => {
	const frame = useRef<BoxRenderable>(null)
	useDialogKeys({ frame, onClose, closeOnEscape, onKey })
	const theme = dialogColors()
	const terminal = useTerminalDimensions()
	const chrome = CHROME_ROWS[titlePosition]
	// The margin gives way first: a frame always has room for its chrome and one row of content.
	const tallest = Math.max(chrome + 1, terminal.height - 2 * Math.max(0, marginY))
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
				height={height === undefined ? "auto" : Math.min(height, tallest)}
				maxHeight={tallest}
				flexDirection="column"
				paddingLeft={2}
				paddingRight={2}
			>
				{titlePosition === "border" ? (
					fittedTitle && (
						// Over the top border, from the cell after `┌─`; a space either side, on the dialog's
						// background, so the line shows around it.
						<box
							position="absolute"
							top={-1}
							left={1}
							height={1}
							flexDirection="row"
							backgroundColor={theme.background.base}
						>
							<text wrapMode="none" selectable={false}>
								{" "}
							</text>
							<TitleText title={fittedTitle} detail={fittedDetail} />
							<text wrapMode="none" selectable={false}>
								{" "}
							</text>
						</box>
					)
				) : (
					<>
						<box height={1} flexShrink={0} flexDirection="row" overflow="hidden">
							<TitleText title={fittedTitle} detail={fittedDetail} />
						</box>
						<Rule color={theme.border.base} />
					</>
				)}
				{/* The only part that shrinks: content taller than the room left is cut at the bottom. */}
				<box flexGrow={1} flexShrink={1} minHeight={1} overflow="hidden" flexDirection="column">
					<box flexGrow={1} flexShrink={0} flexDirection="column">
						{children}
					</box>
				</box>
				<Rule color={theme.border.base} />
				<box
					height={1}
					flexShrink={0}
					flexDirection="row"
					justifyContent={hintsAlignment === "right" ? "flex-end" : "flex-start"}
					overflow="hidden"
				>
					{hints}
				</box>
			</box>
		</box>
	)
}
