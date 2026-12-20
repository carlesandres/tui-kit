import { createTheme } from "../create-theme.ts";

/** The official light theme: near-white surfaces, with a dark blue selection band so the selected row stands out. */
export const defaultLight = createTheme({
	mode: "light",
	background: { bg: "#ffffff", text: "#1b1e24", mutedText: "#5b6270" },
	panel: { bg: "#f3f4f6", text: "#1b1e24", mutedText: "#565d6b" },
	overlay: { bg: "#fbfbfc", text: "#1b1e24", mutedText: "#5b6270" },
	muted: { bg: "#e9ebef", text: "#1b1e24", mutedText: "#565d6b" },
	selection: { bg: "#2c58c0", text: "#ffffff", mutedText: "#d9e3ff" },
	primary: { bg: "#1f4fb8", text: "#ffffff", mutedText: "#d4dfff" },
	accent: "#1d5bd0",
	success: "#18793a",
	warning: "#8f5a00",
	error: "#c0302b",
	title: ["bold"],
	strong: ["bold"],
	border: "#d5d8de",
	borderStrong: "#6b7280",
	scrim: "#1b1e2466",
});
