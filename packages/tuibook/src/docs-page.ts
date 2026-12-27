/**
 * The docs page of one component, in Markdown: its title, then the name, description and picture of each of
 * its stories. A story's text is escaped, so a title or description can't add markup or a link.
 */

export interface DocsPageStory {
	readonly id: string
	readonly name: string
	readonly description: string | undefined
}

/** ASCII punctuation: Markdown reads each such character after a backslash as itself. */
const punctuation = /[!-/:-@[-`{-~]/

/**
 * GitHub links a URL, a `www.` address or an email address, turns `:name:` into an emoji and `$x$`
 * into maths, even when their characters are escaped. It finds none of them across an HTML element,
 * and an empty one shows nothing, so one goes before each of these characters that follows other
 * text.
 */
const breaks = new Set([".", ":", "@", "$"])
const empty = "<span></span>"
/**
 * GitHub also draws a paragraph or heading whose text is `$$x$$` as maths, whatever elements are in
 * it, but not when an invisible zero-width space comes first.
 */
const zeroWidthSpace = "&#8203;"

/**
 * A story's text as one line of plain Markdown text: spaces and line breaks become single spaces,
 * control characters become U+FFFD, and every ASCII punctuation character is escaped.
 */
export const markdownText = (text: string): string => {
	let markdown = ""
	let previous = " "
	for (const character of text
		.replace(/\s+/gu, " ")
		.trim()
		.replace(/\p{Cc}/gu, "\ufffd")) {
		if (breaks.has(character) && previous !== " ") markdown += empty
		markdown += punctuation.test(character) ? `\\${character}` : character
		previous = character
	}
	return markdown.startsWith("\\$") ? `${zeroWidthSpace}${markdown}` : markdown
}

/** Image text, which GitHub shows as it is, so it needs only the escapes. */
const altText = (text: string): string =>
	markdownText(text).replaceAll(empty, "").replace(zeroWidthSpace, "")

/** A description's paragraphs, which blank lines separate, each as one line. */
const paragraphs = (text: string): string[] =>
	text
		.split(/\n\s*\n/u)
		.map(markdownText)
		.filter((paragraph) => paragraph !== "")

/** The docs page of the component `title`, with its stories in the order given. */
export const docsPage = (title: string, stories: readonly DocsPageStory[]): string =>
	[
		`# ${markdownText(title)}`,
		...stories.flatMap(({ id, name, description }) => [
			`## ${markdownText(name)}`,
			...paragraphs(description ?? ""),
			`![${altText(`${title}: ${name}`)}](${encodeURIComponent(`${id}.svg`)})`,
		]),
	].join("\n\n") + "\n"
