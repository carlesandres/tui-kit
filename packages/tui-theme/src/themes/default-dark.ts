import { createTheme } from "../create-theme.ts";

/** The official dark theme: cool greys, with a light selection band so the selected row stands out. */
export const defaultDark = createTheme({
	mode: "dark",
	background: { bg: "#15171c", text: "#e4e7ec", mutedText: "#9ba3b0" },
	panel: { bg: "#1c1f26", text: "#e4e7ec", mutedText: "#9ba3b0" },
	overlay: { bg: "#252932", text: "#eef0f4", mutedText: "#a7aebb" },
	muted: { bg: "#2b303b", text: "#eef0f4", mutedText: "#a7aebb" },
	selection: { bg: "#9ab8f5", text: "#0d1220", mutedText: "#2c3650" },
	primary: { bg: "#2f5bc4", text: "#ffffff", mutedText: "#d6e2ff" },
	accent: "#82aaff",
	success: "#62d48b",
	warning: "#e8bf5a",
	error: "#ff7f7f",
	title: ["bold"],
	strong: ["bold"],
	border: "#353a45",
	borderStrong: "#7b8494",
	scrim: "#000000a0",
});
