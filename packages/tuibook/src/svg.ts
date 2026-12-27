/**
 * Turns a screen, as OpenTUI's `captureSpans` gives it, into an SVG picture that looks the same in
 * any browser and with any monospace font:
 *
 * - each run of text gets the exact width of its cells (`textLength`), and a wide character gets
 *   a run of its own, so every run starts and ends on its column;
 * - box-drawing lines and block characters are drawn as rectangles, so borders join with no gaps;
 * - every character of the story's text is escaped, and ones XML can't hold are replaced.
 *
 * It writes the same elements in the same order, with no floating-point sums, so the same screen
 * always gives the same bytes.
 */
import { type CapturedFrame, type CapturedSpan, type RGBA, TextAttributes } from "@opentui/core"
import { terminalBackground } from "./open-story.ts"

export const cellWidth = 10
export const cellHeight = 20
const fontSize = 16
const baseline = 15
const fontFamily = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace"

/** The colours a story leaves to the terminal: one fixed dark terminal, the same everywhere. */
export const terminal = {
	background: terminalBackground,
	foreground: "#ffffff",
	/** The standard 16 colours, as xterm and VGA have them. */
	ansi: [
		"#000000",
		"#800000",
		"#008000",
		"#808000",
		"#000080",
		"#800080",
		"#008080",
		"#c0c0c0",
		"#808080",
		"#ff0000",
		"#00ff00",
		"#ffff00",
		"#0000ff",
		"#ff00ff",
		"#00ffff",
		"#ffffff",
	],
} as const

type Rgb = readonly [number, number, number]

const parseHex = (hex: string): Rgb => [
	Number.parseInt(hex.slice(1, 3), 16),
	Number.parseInt(hex.slice(3, 5), 16),
	Number.parseInt(hex.slice(5, 7), 16),
]
const toHex = (rgb: Rgb): string =>
	`#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`
/** `top` over `under`, `amount` of the way: 0 gives `under`, 1 gives `top`. */
const mix = (top: string, under: string, amount: number): string => {
	const [a, b] = [parseHex(top), parseHex(under)]
	return toHex([0, 1, 2].map((at) => b[at]! + (a[at]! - b[at]!) * amount) as unknown as Rgb)
}

/** A colour as the picture draws it: the terminal's own where the story leaves it to the terminal. */
const colorOf = (color: RGBA, fallback: string, under: string): string => {
	if (color.intent === "default") return fallback
	if (color.intent === "indexed" && color.slot < 16) return terminal.ansi[color.slot]!
	const [r, g, b, a] = color.toInts()
	const hex = toHex([r, g, b])
	return a >= 255 ? hex : mix(hex, under, a / 255)
}

const escapes: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&apos;",
}

/**
 * Text for an SVG document: `&`, `<` and `>` escaped, and the characters XML 1.0 can't hold, or
 * that would change the layout (control characters, lone surrogates), replaced with U+FFFD.
 */
export const escapeXml = (text: string): string =>
	Array.from(text, (char) => {
		const code = char.codePointAt(0)!
		if (code < 0x20 || (code >= 0x7f && code <= 0x9f) || (code >= 0xd800 && code <= 0xdfff))
			return "\ufffd"
		if (code === 0xfffe || code === 0xffff) return "\ufffd"
		return escapes[char] ?? char
	}).join("")

/** Each box-drawing character's arms, left, right, up and down: 0 none, 1 light, 2 heavy, 3 double. */
const lineArms: Record<string, string> = {}
const lineChars: [first: number, arms: string][] = [
	[0x2500, "1100 2200 0011 0022"],
	[
		0x250c,
		"0101 0201 0102 0202 1001 2001 1002 2002 0110 0210 0120 0220 1010 2010 1020 2020 0111 0211 0121 0112 0122 0221 0212 0222 1011 2011 1021 1012 1022 2021 2012 2022 1101 2101 1201 2201 1102 2102 1202 2202 1110 2110 1210 2210 1120 2120 1220 2220 1111 2111 1211 2211 1121 1112 1122 2121 1221 2112 1212 2221 2212 2122 1222 2222",
	],
	[
		0x2550,
		"3300 0033 0301 0103 0303 3001 1003 3003 0310 0130 0330 3010 1030 3030 0311 0133 0333 3011 1033 3033 3301 1103 3303 3310 1130 3330 3311 1133 3333 0101 1001 1010 0110",
	],
	[0x2574, "1000 0010 0100 0001 2000 0020 0200 0002 1200 0012 2100 0021"],
]
for (const [first, list] of lineChars)
	list.split(" ").forEach((arms, at) => {
		lineArms[String.fromCodePoint(first + at)] = arms
	})
const rounded = new Set(["╭", "╮", "╯", "╰"])

/** Each block character's filled part of the cell, in eighths: left, top, width, height. */
const blockParts: Record<string, readonly (readonly [number, number, number, number])[]> = {
	"▀": [[0, 0, 8, 4]],
	"▔": [[0, 0, 8, 1]],
	"▐": [[4, 0, 4, 8]],
	"▕": [[7, 0, 1, 8]],
	"▖": [[0, 4, 4, 4]],
	"▗": [[4, 4, 4, 4]],
	"▘": [[0, 0, 4, 4]],
	"▝": [[4, 0, 4, 4]],
	"▙": [
		[0, 0, 4, 8],
		[4, 4, 4, 4],
	],
	"▚": [
		[0, 0, 4, 4],
		[4, 4, 4, 4],
	],
	"▛": [
		[0, 0, 8, 4],
		[0, 4, 4, 4],
	],
	"▜": [
		[0, 0, 8, 4],
		[4, 4, 4, 4],
	],
	"▞": [
		[4, 0, 4, 4],
		[0, 4, 4, 4],
	],
	"▟": [
		[4, 0, 4, 8],
		[0, 4, 4, 4],
	],
}
// ▁ to █ fill from the bottom, █ to ▏ from the left.
for (let eighths = 1; eighths <= 8; eighths++) {
	blockParts[String.fromCodePoint(0x2580 + eighths)] = [[0, 8 - eighths, 8, eighths]]
	blockParts[String.fromCodePoint(0x2590 - eighths)] = [[0, 0, eighths, 8]]
}
/** ░, ▒ and ▓: the cell filled with the text colour, a quarter, half or three quarters over. */
const shades: Record<string, number> = { "░": 0.25, "▒": 0.5, "▓": 0.75 }

interface Box {
	readonly x: number
	readonly y: number
	width: number
	height: number
	readonly fill: string
}
/** A shape: a rectangle, or the SVG of a path. */
type Shape = Box | string

const rect = (x: number, y: number, width: number, height: number, fill: string): Box => ({
	x,
	y,
	width,
	height,
	fill,
})

/**
 * Joins rectangles of one colour that continue each other, first along rows, then down columns, so
 * a border is a few long rectangles instead of two for each cell. Shapes never overlap from one
 * cell into the next, so the order they are drawn in doesn't change the picture.
 */
const joined = (shapes: readonly Shape[]): Shape[] => {
	const join = (
		list: readonly Shape[],
		key: (box: Box) => string,
		start: (box: Box) => number,
		end: (box: Box) => number,
		grow: (box: Box, by: Box) => void,
	): Shape[] => {
		const out: Shape[] = []
		const open = new Map<string, Box>()
		for (const shape of list) {
			if (typeof shape === "string") {
				out.push(shape)
				continue
			}
			const before = open.get(`${key(shape)} ${start(shape)}`)
			if (before) {
				open.delete(`${key(before)} ${end(before)}`)
				grow(before, shape)
				open.set(`${key(before)} ${end(before)}`, before)
			} else {
				const box = { ...shape }
				out.push(box)
				open.set(`${key(box)} ${end(box)}`, box)
			}
		}
		return out
	}
	const rows = join(
		shapes,
		(box) => `${box.y} ${box.height} ${box.fill}`,
		(box) => box.x,
		(box) => box.x + box.width,
		(box, by) => {
			box.width += by.width
		},
	)
	return join(
		rows,
		(box) => `${box.x} ${box.width} ${box.fill}`,
		(box) => box.y,
		(box) => box.y + box.height,
		(box, by) => {
			box.height += by.height
		},
	)
}

const shapeSvg = (shape: Shape): string =>
	typeof shape === "string"
		? shape
		: `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" fill="${shape.fill}"/>`

/** The pixel spans a line of each weight covers across its own direction, from the cell's centre. */
const across = (weight: string, centre: number): [number, number] =>
	weight === "2"
		? [centre - 1, centre + 2]
		: weight === "3"
			? [centre - 2, centre + 3]
			: [centre, centre + 1]

/** A box-drawing character, as rectangles that run to the cell's edges, so neighbours join. */
const lineShapes = (arms: string, x: number, y: number, fill: string): Box[] => {
	const [left, right, up, down] = [...arms] as [string, string, string, string]
	const cx = x + cellWidth / 2
	const cy = y + cellHeight / 2
	const out: Box[] = []
	const horizontal = (from: number, to: number, row: number, height: number) =>
		to > from && out.push(rect(from, row, to - from, height, fill))
	const vertical = (from: number, to: number, column: number, width: number) =>
		to > from && out.push(rect(column, from, width, to - from, fill))
	// What the lines of the other direction cover, which a single or heavy line runs across.
	const verticals = [up, down].filter((arm) => arm !== "0")
	const horizontals = [left, right].filter((arm) => arm !== "0")
	const span = (arm: string[], centre: number): [number, number] | undefined =>
		arm.length === 0
			? undefined
			: arm
					.map((weight) => across(weight, centre))
					.reduce(([a, b], [c, d]) => [Math.min(a, c), Math.max(b, d)])
	const vSpan = span(verticals, cx)
	const hSpan = span(horizontals, cy)

	// A single or heavy arm: from its edge across whatever the other direction draws.
	const plain = (arm: string, side: "left" | "right" | "up" | "down") => {
		const [from, to] = across(arm, side === "left" || side === "right" ? cy : cx)
		if (side === "left")
			horizontal(x, vSpan ? vSpan[1] : right !== "0" ? cx : cx + 1, from, to - from)
		if (side === "right") horizontal(vSpan ? vSpan[0] : cx, x + cellWidth, from, to - from)
		if (side === "up") vertical(y, hSpan ? hSpan[1] : down !== "0" ? cy : cy + 1, from, to - from)
		if (side === "down") vertical(hSpan ? hSpan[0] : cy, y + cellHeight, from, to - from)
	}
	/**
	 * A double arm: two lines, each stopping at the line of the other direction on its own side, or
	 * running on to meet the opposite arm, or round the outer corner to the far line.
	 */
	const double = (side: "left" | "right" | "up" | "down") => {
		const isHorizontal = side === "left" || side === "right"
		const centre = isHorizontal ? cx : cy
		const [nearSide, farSide] = isHorizontal ? [up, down] : [left, right]
		const opposite = { left: right, right: left, up: down, down: up }[side]
		const towardsEnd = side === "right" || side === "down" ? -1 : 1
		for (const [offset, sameSide, otherSide] of [
			[-2, nearSide, farSide],
			[2, farSide, nearSide],
		] as const) {
			// The far side of the line across, seen from this arm (towards the cell's middle and past it).
			const meet = (weight: string, far: boolean): number => {
				if (weight === "3") {
					const line = centre + (far ? 2 : -2) * towardsEnd
					return towardsEnd > 0 ? line + 1 : line
				}
				const [from, to] = across(weight, centre)
				return towardsEnd > 0 ? to : from
			}
			const end =
				sameSide !== "0"
					? meet(sameSide, false)
					: opposite !== "0"
						? centre
						: otherSide !== "0"
							? meet(otherSide, true)
							: centre
			const lineAt = (isHorizontal ? cy : cx) + offset
			if (side === "left") horizontal(x, end, lineAt, 1)
			if (side === "right") horizontal(end, x + cellWidth, lineAt, 1)
			if (side === "up") vertical(y, end, lineAt, 1)
			if (side === "down") vertical(end, y + cellHeight, lineAt, 1)
		}
	}
	const sides = [
		[left, "left"],
		[right, "right"],
		[up, "up"],
		[down, "down"],
	] as const
	for (const [arm, side] of sides) {
		if (arm === "3") double(side)
		else if (arm !== "0") plain(arm, side)
	}
	return out
}

/** A rounded corner: a quarter circle between two light lines that run to the cell's edges. */
const roundedShape = (char: string, x: number, y: number, stroke: string): string => {
	const cx = x + cellWidth / 2 + 0.5
	const cy = y + cellHeight / 2 + 0.5
	const r = cellWidth / 2 - 1
	const right = char === "╭" || char === "╰"
	const down = char === "╭" || char === "╮"
	const edgeX = right ? x + cellWidth : x
	const edgeY = down ? y + cellHeight : y
	const turnX = cx + (right ? r : -r)
	const turnY = cy + (down ? r : -r)
	const sweep = char === "╮" || char === "╰" ? 1 : 0
	return `<path d="M${edgeX} ${cy}H${turnX}A${r} ${r} 0 0 ${sweep} ${cx} ${turnY}V${edgeY}" fill="none" stroke="${stroke}"/>`
}

const blockShapes = (char: string, x: number, y: number, fg: string, bg: string): Box[] => {
	const shade = shades[char]
	if (shade !== undefined) return [rect(x, y, cellWidth, cellHeight, mix(fg, bg, shade))]
	const eighth = (n: number, size: number) => Math.round((n * size) / 8)
	return (blockParts[char] ?? []).map(([left, top, width, height]) =>
		rect(
			x + eighth(left, cellWidth),
			y + eighth(top, cellHeight),
			eighth(left + width, cellWidth) - eighth(left, cellWidth),
			eighth(top + height, cellHeight) - eighth(top, cellHeight),
			fg,
		),
	)
}

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" })

interface Run {
	readonly column: number
	cells: number
	text: string
}

export interface SvgOptions {
	/** For screen readers and the browser's tab: the story's title and name. */
	readonly title?: string
}

/** The SVG picture of a captured screen. */
export const frameToSvg = (frame: CapturedFrame, { title }: SvgOptions = {}): string => {
	const width = frame.cols * cellWidth
	const height = frame.rows * cellHeight
	const backgrounds: Box[] = []
	const shapes: Shape[] = []
	const texts: string[] = []
	frame.lines.forEach((line, row) => {
		const y = row * cellHeight
		let column = 0
		// The row's last background rectangle, which the next one extends when it has the same colour.
		let last: { column: number; cells: number; fill: string } | undefined
		const flushBackground = () => {
			if (last && last.fill !== terminal.background)
				backgrounds.push(
					rect(last.column * cellWidth, y, last.cells * cellWidth, cellHeight, last.fill),
				)
			last = undefined
		}
		for (const span of line.spans) {
			const start = column
			const drawn = drawSpan(span, start, y)
			if (last && last.fill === drawn.background && last.column + last.cells === start)
				last.cells += span.width
			else {
				flushBackground()
				last = { column: start, cells: span.width, fill: drawn.background }
			}
			shapes.push(...drawn.shapes)
			texts.push(...drawn.texts)
			column = start + span.width
		}
		flushBackground()
	})
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">`,
		...(title === undefined ? [] : [`<title>${escapeXml(title)}</title>`]),
		shapeSvg(rect(0, 0, width, height, terminal.background)),
		`<g shape-rendering="crispEdges">`,
		...joined(backgrounds).map(shapeSvg),
		"</g>",
		`<g shape-rendering="crispEdges">`,
		...joined(shapes).map(shapeSvg),
		"</g>",
		`<g font-family="${fontFamily}" font-size="${fontSize}" direction="ltr" unicode-bidi="bidi-override">`,
		...texts,
		"</g>",
		"</svg>",
		"",
	].join("\n")
}

/** One span's background colour, its line and block shapes, and its runs of text. */
const drawSpan = (span: CapturedSpan, start: number, y: number) => {
	let background = colorOf(span.bg, terminal.background, terminal.background)
	let fg = colorOf(span.fg, terminal.foreground, background)
	const attributes = span.attributes
	if (attributes & TextAttributes.INVERSE) [fg, background] = [background, fg]
	if (attributes & TextAttributes.DIM) fg = mix(fg, background, 0.5)
	const shapes: Shape[] = []
	const texts: string[] = []
	const style = [
		attributes & TextAttributes.BOLD ? ' font-weight="bold"' : "",
		attributes & TextAttributes.ITALIC ? ' font-style="italic"' : "",
	].join("")
	const hidden = (attributes & TextAttributes.HIDDEN) !== 0
	let run: Run | undefined
	const flush = () => {
		if (run && run.text !== "")
			texts.push(
				`<text x="${run.column * cellWidth}" y="${y + baseline}" textLength="${run.cells * cellWidth}" lengthAdjust="spacingAndGlyphs" fill="${fg}"${style}>${escapeXml(run.text)}</text>`,
			)
		run = undefined
	}
	let column = start
	for (const { segment } of graphemes.segment(span.text)) {
		const cells = Bun.stringWidth(segment)
		const x = column * cellWidth
		const arms = lineArms[segment]
		if (hidden || segment === " ") flush()
		else if (rounded.has(segment)) {
			flush()
			shapes.push(roundedShape(segment, x, y, fg))
		} else if (arms !== undefined) {
			flush()
			shapes.push(...lineShapes(arms, x, y, fg))
		} else if (blockParts[segment] !== undefined || shades[segment] !== undefined) {
			flush()
			shapes.push(...blockShapes(segment, x, y, fg, background))
		} else if (cells === 0) {
			// A character that takes no cell of its own, such as a lone joiner, stays with the run.
			if (run) run.text += segment
		} else if (cells !== 1) {
			// A wide character gets a run of its own, the width of its two cells.
			flush()
			run = { column, cells, text: segment }
			flush()
		} else {
			run ??= { column, cells: 0, text: "" }
			run.cells += 1
			run.text += segment
		}
		column += cells
	}
	flush()
	// Underline and strikethrough as lines too, where a font would put them anywhere.
	const cellsWide = span.width * cellWidth
	if (attributes & TextAttributes.UNDERLINE)
		shapes.push(rect(start * cellWidth, y + baseline + 2, cellsWide, 1, fg))
	if (attributes & TextAttributes.STRIKETHROUGH)
		shapes.push(rect(start * cellWidth, y + cellHeight / 2, cellsWide, 1, fg))
	return { background, shapes, texts }
}
