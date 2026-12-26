// The app's tile on Home: it opens the app at home, the list of the reader's coordinators and New.

import { homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect } from "react";
import { CoordinatorApp } from "./contract.ts";
import { useCoordinators, usePiToMakeIn } from "./coordinators.ts";
import { messages } from "./messages.ts";

/** One node splitting into three, on the brand's pixel grid. */
const SPLIT: PixelGlyph = {
	columns: 5,
	cells: [
		[2, 0, "coral"],
		[2, 1, "coral"],
		[1, 2, "coral"],
		[2, 2, "coral"],
		[3, 2, "coral"],
		[0, 3, "yellow"],
		[0, 4, "yellow"],
		[2, 3, "blue"],
		[2, 4, "blue"],
		[4, 3, "cyan"],
		[4, 4, "cyan"],
	],
};

/** Tells Home the tile before the page paints; it draws nothing itself. */
export function CoordinatorTile({ onTile }: HomeTileProps) {
	const { t } = useMessages(messages);
	const coordinators = useCoordinators();
	const pi = usePiToMakeIn();
	// For whoever may make one or sees one.
	const shown = pi !== undefined || (coordinators.kind === "ready" && coordinators.rows.length > 0);
	const title = t("app");
	useLayoutEffect(
		() => onTile(shown ? { title, glyph: SPLIT, path: homePath([], CoordinatorApp) } : null),
		[onTile, title, shown],
	);
	return null;
}
