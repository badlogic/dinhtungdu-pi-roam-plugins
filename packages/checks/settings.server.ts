// The switch on the server: each thing's own, and which of them counts for a session. It checks no caller.
import {
	type Ctx,
	type FacetHost,
	idOf,
	type PiRoamPrincipal,
	ThingsList,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { checksPlugin } from "./plugin.ts";
import { FIRST, Settings, SettingsKind } from "./settings.ts";

const Kept = checksPlugin.thingValue(SettingsKind, "settings-state", {
	version: 1,
	schema: Settings,
	empty: FIRST,
});

export function serveSettings(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, SettingsKind, {
		values: [Kept],
		making: async ({ thing, input: { on = FIRST.on } }, ctx) => {
			await Kept.start(thing, { on }, ctx);
		},
		implement: ({ thing, self }) => {
			const kept = Kept.at(self, thing);
			return {
				settings: () => kept.value,
				change: (settings, ctx) => kept.update(() => settings, ctx),
			};
		},
	});
}

/** Whether work in `workspace` is proven by itself: by the nearest switch at or above it, and where there is none too. */
export async function provesIn(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const listed = await (await ctx.get(ThingsList, { workspace, kind: SettingsKind.name, from: "" })).list.watch(ctx);
	const nearest = listed.value.rows.at(-1);
	await listed.stop();
	// Disabled there, as Pi calls it, is off.
	if (nearest?.hidden) return false;
	const thing = nearest === undefined ? undefined : idOf(SettingsKind, nearest);
	if (thing === undefined) return FIRST.on;
	const held = withTicks(await ctx.get(SettingsKind.contract, { workspace, thing }), "read");
	return (held?.settings.value ?? FIRST).on;
}
