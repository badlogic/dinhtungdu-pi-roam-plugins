// Tutor's tile on Home, beside Coding. Home draws one such tile, the first in plugin order, and Pi's own Show me around
// (pi.onboarding) comes first: Tutor's shows while that plugin is off.
import { homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { HomePart, HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect } from "react";
import { TutorApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";

/** A question mark on the brand's pixel grid. */
const QUESTION: PixelGlyph = {
	columns: 4,
	cells: [
		[0, 1, "coral"],
		[0, 2, "coral"],
		[1, 0, "coral"],
		[1, 3, "yellow"],
		[2, 2, "yellow"],
		[4, 2, "blue"],
	],
};

/** Draws nothing: it tells Home the tile, before the page paints. */
function TutorTile({ onTile }: HomeTileProps) {
	const { t } = useMessages(messages);
	const title = t("app");
	useLayoutEffect(() => {
		onTile({ title, glyph: QUESTION, path: homePath([], TutorApp) });
		return () => onTile(null);
	}, [onTile, title]);
	return null;
}

export const TUTOR_HOME_TILE: HomePart = { slot: "tile", part: tutorPlugin.id("home-tile"), component: TutorTile };
