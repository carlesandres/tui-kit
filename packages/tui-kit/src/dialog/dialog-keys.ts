import type { KeyEvent, Renderable } from "@opentui/core"
import { useRenderer } from "@opentui/react"
import { type RefObject, useEffectEvent, useLayoutEffect } from "react"

export interface DialogKeyOptions {
	/** The dialog's outer box: only an element focused inside it gets keys while it is open. */
	readonly frame: RefObject<Renderable | null>
	readonly onClose: () => void
	readonly closeOnEscape: boolean
	readonly onKey: ((key: KeyEvent) => void) | undefined
}

const isCtrlC = (key: KeyEvent): boolean => key.ctrl && key.name === "c"

const isInside = (node: Renderable, root: Renderable | null): boolean => {
	for (let at: Renderable | null = node; at; at = at.parent) if (at === root) return true
	return false
}

/**
 * Keeps keys away from the screen behind an open dialog. OpenTUI gives a key first to every
 * listener on `renderer.keyInput` (the app's `useKeyboard` handlers), in the order they were added,
 * and then to the focused element, unless a listener stopped it. Stopping it for the app's listeners
 * also stops it for an input inside the dialog, so this listener goes ahead of all others, stops
 * every key, and gives it itself to the app's `onKey`, to the default Esc, and then to the element
 * focused inside the dialog, as OpenTUI would have. A dialog opened over another one adds its
 * listener later, so it goes first, and the one below gets nothing until it closes.
 *
 * ctrl+c is left alone, so it reaches the app and OpenTUI as if no dialog were open. Pasted text is
 * not a key: it goes to the app's `usePaste` handlers and the focused element, as before.
 */
export const useDialogKeys = ({ frame, onClose, closeOnEscape, onKey }: DialogKeyOptions): void => {
	const renderer = useRenderer()
	const handle = useEffectEvent((key: KeyEvent) => {
		onKey?.(key)
		if (key.defaultPrevented) return
		if (closeOnEscape && key.name === "escape") {
			key.preventDefault()
			onClose()
			return
		}
		const focused = renderer.currentFocusedRenderable
		if (!focused || !isInside(focused, frame.current)) return
		focused.onKeyDown?.(key)
		if (!key.defaultPrevented) focused.handleKeyPress?.(key)
	})
	// A layout effect, so the listener is in place as soon as the dialog is on screen.
	useLayoutEffect(() => {
		const listener = (key: KeyEvent) => {
			if (isCtrlC(key)) return
			key.stopPropagation()
			handle(key)
		}
		renderer.keyInput.prependListener("keypress", listener)
		return () => {
			renderer.keyInput.off("keypress", listener)
		}
	}, [renderer])
}
