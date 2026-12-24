// OpenUI's look taken from the page's own tokens, so a drawing has the colours and type of whatever theme Pi wears.
import type { ThemeProps } from "@openuidev/react-ui";

const ink = (part: number) => `color-mix(in srgb, var(--semantic-color-text-primary) ${part}%, transparent)`;
const SANS = "var(--primitive-font-family-sans-serif)";

export const THEME: NonNullable<ThemeProps["lightTheme"]> = {
	background: "var(--semantic-color-background-canvas)",
	foreground: "var(--semantic-color-background-canvas)",
	popoverBackground: "var(--semantic-color-background-canvas)",
	sunkLight: ink(2.5),
	sunk: ink(4),
	sunkDeep: ink(8),
	elevatedLight: ink(4),
	elevated: ink(7),
	elevatedStrong: ink(14),
	highlightSubtle: ink(2.5),
	highlight: ink(5),
	highlightStrong: ink(9),
	invertedBackground: "var(--semantic-color-background-fill-inverse)",
	textNeutralPrimary: "var(--semantic-color-text-primary)",
	textNeutralSecondary: "var(--semantic-color-text-secondary)",
	textNeutralTertiary: ink(40),
	textNeutralLink: "var(--semantic-color-text-link)",
	textAccentPrimary: "var(--semantic-color-text-on-primary-fill)",
	interactiveAccentDefault: "var(--semantic-color-background-fill-primary)",
	interactiveAccentHover: "var(--semantic-color-background-fill-primary-hover)",
	interactiveAccentPressed: "var(--semantic-color-background-fill-primary-active)",
	borderDefault: ink(10),
	borderInteractive: ink(14),
	borderInteractiveEmphasis: ink(30),
	fontBody: SANS,
	fontHeading: SANS,
	fontLabel: SANS,
	fontNumbers: SANS,
	fontCode: "var(--primitive-font-family-mono)",
};

/**
 * A chart's colours, Pi's and three beside them. A chart takes them from the middle outwards: one series is the fourth,
 * two are the third and the fifth.
 */
const charts = (colors: string[]) => ({ ...THEME, defaultChartPalette: colors });
export const LIGHT = charts(["#26a9d6", "#27ad82", "#8a6bf0", "#3a7bf0", "#f2b33d", "#f0705c", "#8b93a1"]);
export const DARK = charts(["#58c8ee", "#4fd0a5", "#a68dff", "#6b9dff", "#ffc857", "#ff8571", "#9aa1ad"]);
