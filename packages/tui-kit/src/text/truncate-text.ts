const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/**
 * The start of `text` in at most `width` cells. It never splits a character a user sees as one,
 * such as an emoji made of several code points, and stops before a wide one that would not fit.
 */
const startWithin = (text: string, width: number): string => {
	let start = ""
	let used = 0
	for (const { segment } of graphemes.segment(text)) {
		const next = Bun.stringWidth(segment)
		if (used + next > width) break
		start += segment
		used += next
	}
	return start
}

/**
 * `text` in at most `width` terminal cells: as it is when it fits, otherwise shortened at the end
 * with `…`. A `suffix` stays whole after the `…` when the width leaves at least one cell for the
 * text; otherwise only `…` is left. Widths are measured as OpenTUI draws them: wide characters and
 * most emoji take two cells. Tabs and other control characters are not measured, so pass text
 * without them.
 */
export const truncateText = (text: string, width: number, suffix = ""): string => {
	if (!(width > 0)) return ""
	if (Bun.stringWidth(text) <= width) return text
	const suffixWidth = Bun.stringWidth(suffix)
	if (suffixWidth + 1 >= width) return "…"
	return `${startWithin(text, width - suffixWidth - 1).trimEnd()}…${suffix}`
}
