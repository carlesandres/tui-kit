/** A page of text with a dialog over it, as an app draws one, and ways to read the dialog's frame. */
import type { ReactNode } from "react"
import { Dialog, type DialogProps } from "../src/dialog/Dialog.tsx"
import { colors, dialogColors } from "../src/theme/colors.ts"
import { rows, type Screen } from "./render.tsx"

export const BEHIND = "The page behind the dialog, with words on every row. "

export type TestDialogProps = Partial<Omit<DialogProps, "children">> & {
	readonly children?: ReactNode
}

/** A rename dialog, with any of its props replaced. */
export const TestDialog = ({ children, ...props }: TestDialogProps) => (
	<Dialog
		title="Rename"
		detail="notes/2026/weekly-review.md"
		width={40}
		hints={<text fg={dialogColors().text.muted}>{"enter rename  esc cancel"}</text>}
		onClose={() => {}}
		{...props}
	>
		{children ?? <text fg={dialogColors().text.base}>New name</text>}
	</Dialog>
)

export const Page = (props: TestDialogProps) => (
	<box width="100%" height="100%" backgroundColor={colors.background.base}>
		{Array.from({ length: 30 }, (_, row) => (
			<text key={row} fg={colors.text.base} wrapMode="none">
				{BEHIND.repeat(4)}
			</text>
		))}
		<TestDialog {...props} />
	</box>
)

/** Where the frame's top-left corner is. */
export const corner = (screen: Screen) => {
	const all = rows(screen)
	const y = all.findIndex((row) => row.includes("┌"))
	return { x: all[y]!.indexOf("┌"), y }
}

/**
 * The frame's rows, from its top border to its bottom one. A wide character is one place in a
 * captured row but two cells, so each row is cut at its own right border.
 */
export const frameRows = (screen: Screen) => {
	const all = rows(screen)
	const { x, y } = corner(screen)
	const bottom = all.findIndex((row) => row.includes("└"))
	return all.slice(y, bottom + 1).map((row) => {
		const frame = row.slice(x)
		return frame.slice(0, Math.max(...["┐", "│", "┘"].map((edge) => frame.lastIndexOf(edge))) + 1)
	})
}
