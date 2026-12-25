// Automations' tile on Home, beside Coding. Home draws one such tile, the first in plugin order; where another plugin has
// it, the app is in the menu of apps, in Studio's bar and under Switch app… in the command menu.
import { homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { HomePart, HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect } from "react";
import { AutomationsApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { automationsPlugin } from "./plugin.ts";

/** A clock face on the brand's pixel grid. */
const CLOCK: PixelGlyph = {
	columns: 5,
	cells: [
		[0, 1, "coral"],
		[0, 2, "coral"],
		[0, 3, "coral"],
		[1, 0, "coral"],
		[1, 2, "yellow"],
		[1, 4, "blue"],
		[2, 0, "coral"],
		[2, 2, "yellow"],
		[2, 3, "yellow"],
		[2, 4, "blue"],
		[3, 0, "blue"],
		[3, 4, "blue"],
		[4, 1, "blue"],
		[4, 2, "blue"],
		[4, 3, "blue"],
	],
};

/** Draws nothing: it tells Home the tile, before the page paints. */
function Tile({ onTile }: HomeTileProps) {
	const { t } = useMessages(messages);
	const title = t("app");
	useLayoutEffect(() => {
		onTile({ title, glyph: CLOCK, path: homePath([], AutomationsApp) });
		return () => onTile(null);
	}, [onTile, title]);
	return null;
}

export const HOME_TILE: HomePart = { slot: "tile", part: automationsPlugin.id("home-tile"), component: Tile };
