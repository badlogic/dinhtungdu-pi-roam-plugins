// What Cmd+K offers on a project's page, on its home as on Pi's own view of it: its name, the Archive, deleting it, and what
// new sessions there start with. The commands are Pi's own, with whatever keys the person gave them, called by their
// names (`commands.tsx` of the coding plugin); so are the pages they open.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Command, useCommand } from "@earendil-works/pi-roam/v1/web";
import { PlaceDefaultsCommands, PlacePage, usePlaceActs } from "@earendil-works/pi-roam/v1/web/sessions";
import { messages } from "./messages.ts";

/** Its title is Pi's: this one shows nowhere. */
const named = (id: string): Command => ({ id: `pi.coding.${id}`, title: messages.message("home") });
const Rename = named("rename-project");
const Archive = named("archive-project");
const Delete = named("delete-project");

export function PlaceCommands({ place }: { readonly place: WorkspaceId }) {
	const acts = usePlaceActs(place);
	const page = (action: "rename" | "archive" | "delete") => () => ({
		page: <PlacePage action={action} place={place} />,
	});
	useCommand(Rename, acts?.rename ? page("rename") : undefined);
	useCommand(Archive, acts?.move ? page("archive") : undefined);
	useCommand(Delete, acts?.move ? page("delete") : undefined);
	return <PlaceDefaultsCommands place={place} />;
}
