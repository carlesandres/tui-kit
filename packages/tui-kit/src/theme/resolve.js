// Turns an opencode V2 theme into its tokens. This is opencode's own code from @opencode/theme 2.5.1
// (MIT, see LICENSE-OPENCODE): dist/tui/select.js, expand.js and resolve.js, cut to what
// resolveThemeDocument needs. That package reads three lists of names from effect's Schema, and so
// loads all of effect at start-up (the cost is in tui-kit's docs/philosophy.md); here those lists are
// written out. The other changes: only resolveThemeDocument and themeModes stay exported;
// OPENCODE_THEME_VERSION is added, and `literals` is exported for test/resolve.test.ts; expand.js's
// isRecord is renamed isPlainRecord; and oxfmt's spacing and comments. That test checks that this
// gives exactly what opencode's resolveThemeDocument gives, for every bundled theme and tone. To
// update it with a new release of @opencode/theme, copy the same functions again and change
// OPENCODE_THEME_VERSION. It is JavaScript, as opencode publishes it, so that it diffs cleanly
// against that release; resolve.d.ts gives its types.
import { RGBA } from "@opentui/core"

/** The release of @opencode/theme this was copied from. Apps pin the same version. */
export const OPENCODE_THEME_VERSION = "2.5.1"

// From schema.js, where each is a `Schema.Literals` of these values.
const HueStep = { literals: [100, 200, 300, 400, 500, 600, 700, 800, 900] }
const ActionVariant = { literals: ["primary", "secondary", "destructive"] }
const ActionState = { literals: ["disabled", "pressed", "focused", "selected", "hovered"] }
export const literals = { HueStep, ActionVariant, ActionState }

// select.js

function selectThemeMode(document, mode = "light") {
	const modes = themeModes(document)
	const selectedMode = modes.includes(mode) ? mode : modes[0]
	const selected = document[selectedMode]
	if (!selected) throw new Error("Theme must provide at least one mode")
	return { theme: mergeTheme(document.base, selected), mode: selectedMode }
}
export function themeModes(document) {
	return ["light", "dark"].filter((mode) => document[mode] !== undefined)
}

// expand.js

function expandTheme(definition) {
	return {
		...definition,
		...expandTokens(definition),
		...(definition["@dialog"] ? { "@dialog": expandDialog(definition["@dialog"]) } : {}),
	}
}
function expandDialog(definition) {
	return {
		...expandTokens(definition),
		...(definition["@footer"] ? { "@footer": expandTokens(definition["@footer"]) } : {}),
	}
}
function expandTokens(definition) {
	return {
		...definition,
		text: expandText(definition.text),
		background: expandBackground(definition.background),
	}
}
function mergeTheme(...values) {
	return values.reduce((result, value) => {
		if (!isPlainRecord(value)) return result
		return Object.entries(value).reduce((next, [key, item]) => {
			if (item === undefined) return next
			return {
				...next,
				[key]: isPlainRecord(item) ? mergeTheme(next[key], item) : item,
			}
		}, result)
	}, {})
}
function expandText(definition) {
	if (!definition) return
	return {
		...definition,
		muted: definition.muted ?? (definition.base ? "$text.base" : undefined),
		faint: definition.faint ?? (definition.muted || definition.base ? "$text.muted" : undefined),
		// Selected text reads like the focused row of a list unless the theme picks its own colors.
		selection:
			definition.selection ?? (definition.base ? "$text.action.primary.$focused" : undefined),
		action: expandActions(definition.action, "text.action"),
		formfield: expandFormfield(definition.formfield, "text.formfield"),
		feedback: definition.feedback
			? Object.fromEntries(
					Object.entries(definition.feedback).map(([kind, feedback]) => {
						return [
							kind,
							{
								...feedback,
								muted:
									feedback.muted ?? (feedback.base ? `$text.feedback.${kind}.base` : undefined),
							},
						]
					}),
				)
			: undefined,
	}
}
function expandBackground(definition) {
	if (!definition) return
	return {
		...definition,
		selection:
			definition.selection ?? (definition.base ? "$background.action.primary.$focused" : undefined),
		action: expandActions(definition.action, "background.action"),
		formfield: expandFormfield(definition.formfield, "background.formfield"),
	}
}
function expandFormfield(definition, path) {
	if (!definition?.base) return definition
	return {
		...definition,
		...Object.fromEntries(
			ActionState.literals.map((state) => [
				`$${state}`,
				definition[`$${state}`] ?? `$${path}.base`,
			]),
		),
	}
}
function expandActions(definition, path) {
	if (!definition) return
	return Object.fromEntries(
		Object.entries(definition).map(([variant, value]) => {
			if (!value?.base) return [variant, value]
			return [
				variant,
				{
					...value,
					...Object.fromEntries(
						ActionState.literals.map((state) => [
							`$${state}`,
							value[`$${state}`] ?? `$${path}.${variant}.base`,
						]),
					),
				},
			]
		}),
	)
}
// Named isRecord in expand.js; resolve.js has a different isRecord, below.
function isPlainRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

// resolve.js

export function resolveThemeDocument(document, mode) {
	const selected = selectThemeMode(document, mode)
	const definition = expandTheme(selected.theme)
	return resolveExpandedTheme(definition)
}
function resolveExpandedTheme(definition) {
	const hue = resolveHue(definition.hue)
	const categorical = definition.categorical.map((name) => {
		const scale = hue[name]
		if (!scale) throw new Error(`Categorical hue "${name}" was not found`)
		return scale
	})
	const hueSteps = compileHueSteps(hue)
	const base = tokens(definition)
	const views = {}
	const view = (tokens) => ({
		...resolveView(tokens, hue, categorical, hueSteps),
		surface: (name) => views[name],
	})
	const dialog = definition["@dialog"]
	const dialogTokens = dialog ? contextualize(base, tokens(dialog)) : base
	views.dialog = view(dialogTokens)
	// The footer override layers on the dialog surface, so footers keep every dialog token they don't override.
	const footer = dialog?.["@footer"]
	views["dialog.footer"] = footer ? view(contextualize(dialogTokens, footer)) : views.dialog
	return view(base)
}
function tokens(definition) {
	return {
		text: definition.text,
		background: definition.background,
		border: definition.border,
		scrollbar: definition.scrollbar,
		diff: definition.diff,
		// Optional: an unset key must stay absent, since the resolver rejects undefined values.
		...(definition.find ? { find: definition.find } : {}),
		syntax: definition.syntax,
		markdown: definition.markdown,
	}
}
function contextualize(base, override) {
	const result = mergeTheme(base, override)
	const text = result["text"]
	const background = result["background"]
	return {
		...result,
		text: { ...text, action: contextualActions(base.text?.action, override.text?.action) },
		background: {
			...background,
			action: contextualActions(base.background?.action, override.background?.action),
		},
	}
}
function contextualActions(base, surface) {
	return Object.fromEntries(
		ActionVariant.literals.map((variant) => {
			const baseVariant = base?.[variant]
			const surfaceVariant = surface?.[variant]
			return [
				variant,
				Object.fromEntries(
					["base", ...ActionState.literals].map((state) => {
						const key = state === "base" ? undefined : `$${state}`
						return [
							key ?? "base",
							(key ? surfaceVariant?.[key] : undefined) ??
								surfaceVariant?.base ??
								(key ? baseVariant?.[key] : undefined) ??
								baseVariant?.base,
						]
					}),
				),
			]
		}),
	)
}
function resolveView(definition, hue, categorical, hueSteps) {
	const source = { hue, ...definition }
	const resolved = createResolver(source)(source, "theme")
	// Themes may leave any find color unset.
	const find = resolved.find
	return {
		...resolved,
		hue,
		categorical,
		text: {
			...resolved.text,
			action: statefulActions(resolved.text.action),
			formfield: statefulColor(resolved.text.formfield),
		},
		background: {
			...resolved.background,
			action: statefulActions(resolved.background.action),
			formfield: statefulColor(resolved.background.formfield),
		},
		// Other matches sit on the highest raised surface; the current match looks like a focused action.
		find: {
			text: { current: find?.text?.current ?? resolved.text.action.primary.focused },
			background: {
				match: find?.background?.match ?? resolved.background.raised.max,
				current: find?.background?.current ?? resolved.background.action.primary.focused,
			},
		},
		...hueSteps,
	}
}
function statefulActions(actions) {
	return Object.fromEntries(
		ActionVariant.literals.map((variant) => [variant, statefulColor(actions[variant])]),
	)
}
function statefulColor(color) {
	return {
		...color,
		state: (states) => color[ActionState.literals.find((state) => states[state]) ?? "base"],
	}
}
function compileHueSteps(hue) {
	const index = new WeakMap()
	for (const [name, scale] of Object.entries(hue)) {
		HueStep.literals.forEach((step, position) =>
			index.set(scale[step], { hue: name, step, position }),
		)
	}
	const shift = (color, amount) => {
		const match = index.get(color)
		if (!match) return color
		const offset = Number.isFinite(amount) ? Math.trunc(amount) : 0
		const position = Math.max(0, Math.min(HueStep.literals.length - 1, match.position + offset))
		return hue[match.hue][HueStep.literals[position]]
	}
	return {
		source: (color) => {
			const match = index.get(color)
			return match ? { hue: match.hue, step: match.step } : undefined
		},
		increase: (color, amount = 1) => shift(color, amount),
		decrease: (color, amount = 1) => shift(color, -amount),
	}
}
function resolveHue(definition) {
	const source = definition
	const cache = new Map()
	function resolve(name, stack) {
		const hit = cache.get(name)
		if (hit) return hit
		if (stack.includes(name))
			throw new Error(`Circular hue reference: ${[...stack, name].join(" -> ")}`)
		const value = source[name]
		if (typeof value === "string") {
			const match = /^\$hue\.(.+)$/.exec(value)
			if (!match?.[1]) throw new Error(`Hue alias "${value}" must reference a hue scale`)
			if (source[match[1]] === undefined)
				throw new Error(`Hue alias "${value}" references a missing hue`)
			const target = resolve(match[1], [...stack, name])
			const result = Object.fromEntries(
				HueStep.literals.map((step) => [step, RGBA.clone(target[step])]),
			)
			cache.set(name, result)
			return result
		}
		if (!isRecord(value)) throw new Error(`Hue "${name}" was not found`)
		const result = Object.fromEntries(
			HueStep.literals.map((step) => {
				const color = value[step]
				if (typeof color !== "string" || !isHex(color))
					throw new Error(`Invalid hue color at "hue.${name}.${step}"`)
				return [step, RGBA.fromHex(color)]
			}),
		)
		for (const step of Object.keys(value)) {
			if (!HueStep.literals.includes(Number(step)))
				throw new Error(`Unknown hue step at "hue.${name}.${step}"`)
		}
		cache.set(name, result)
		return result
	}
	return Object.fromEntries(Object.keys(source).map((name) => [name, resolve(name, [])]))
}
function createResolver(source) {
	const cache = new Map()
	function resolve(value, path, stack = []) {
		if (value instanceof RGBA) return value
		if (typeof value === "string") return resolveColor(value, path, stack)
		if (typeof value === "number") return value
		if (!isRecord(value)) throw new Error(`Invalid theme value at "${path}"`)
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [
				resolvedKey(key),
				resolve(item, `${path}.${key}`, stack),
			]),
		)
	}
	function resolveColor(value, path, stack) {
		// oxlint-disable-next-line theme/no-hard-coded-color -- a theme's "transparent", not a colour
		if (value === "transparent") return RGBA.fromInts(0, 0, 0, 0)
		if (isHex(value)) return RGBA.fromHex(value)
		if (!value.startsWith("$")) throw new Error(`Invalid color "${value}" at "${path}"`)
		const target = value.slice(1)
		const hit = cache.get(target)
		if (hit) return hit
		if (stack.includes(target))
			throw new Error(`Circular theme reference: ${[...stack, target].join(" -> ")}`)
		const result = resolve(readColor(source, target), target, [...stack, target])
		if (!(result instanceof RGBA))
			throw new Error(`Theme reference "${value}" at "${path}" is not a color`)
		cache.set(target, result)
		return result
	}
	return (value, path) => resolve(value, path)
}
function readColor(source, path) {
	const match = /^hue\.(.+)\.(100|200|300|400|500|600|700|800|900)$/.exec(path)
	if (!match?.[1] || !match[2]) return read(source, path)
	const scales = source.hue
	const scale = isRecord(scales) ? scales[match[1]] : undefined
	const color = isRecord(scale) ? scale[match[2]] : undefined
	if (color === undefined) throw new Error(`Theme reference "$${path}" was not found`)
	return color
}
function resolvedKey(key) {
	if (!key.startsWith("$")) return key
	const state = key.slice(1)
	return ActionState.literals.includes(state) ? state : key
}
function read(source, path) {
	const result = path
		.split(".")
		.reduce((value, key) => (isRecord(value) ? value[key] : undefined), source)
	if (result === undefined) throw new Error(`Theme reference "$${path}" was not found`)
	return result
}
function isHex(value) {
	return /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)
}
function isRecord(value) {
	return (
		typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof RGBA)
	)
}
