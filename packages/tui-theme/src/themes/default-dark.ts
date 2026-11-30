import { defineTheme } from "../define-theme.ts";

/** The official dark theme: cool greys, with a light selection band so the selected row stands out. */
export const defaultDark = defineTheme({
	mode: "dark",
	background: { bg: "#15171c", text: "#e4e7ec", muted: "#9ba3b0" },
	panel: { bg: "#1c1f26", text: "#e4e7ec", muted: "#9ba3b0" },
	overlay: { bg: "#252932", text: "#eef0f4", muted: "#a7aebb" },
	selection: { bg: "#9ab8f5", text: "#0d1220", muted: "#2c3650" },
	primary: { bg: "#2f5bc4", text: "#ffffff", muted: "#d6e2ff" },
	accent: "#82aaff",
	success: "#62d48b",
	warning: "#e8bf5a",
	error: "#ff7f7f",
	title: { color: "#ffffff", emphasis: ["bold"] },
	strong: { color: "#eef0f4", emphasis: ["bold"] },
	border: "#353a45",
	borderStrong: "#7b8494",
	scrim: "#000000a0",
});
