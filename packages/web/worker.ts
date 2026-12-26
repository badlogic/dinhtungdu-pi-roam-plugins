// The web tools in a session: those the nearest Web thing has on, asked of that thing on the server. A call is judged
// again as it is made, so one that was switched off meanwhile is refused.
import { type Context, defineFacet, forbidden, until, withTicks } from "@earendil-works/pi-roam/v1";
import {
	againWhen,
	type HeldThing,
	managedPart,
	switchesTools,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { SWITCHES, switchOf, TOOLS, type ToolName, WebKind } from "./contract.ts";
import { type Asked, DESCRIPTION, INSTRUCTIONS, webTools } from "./tools.ts";

type Held = HeldThing<typeof WebKind>;

export default defineFacet((_host, self) => {
	switchesTools(self, WebKind, { description: DESCRIPTION, instructions: INSTRUCTIONS, names: SWITCHES, seed: "Web" });

	/** The one in effect, as the part was last given it. */
	let nearest: Held | undefined;
	const asked = async (tool: ToolName, context: Context): Promise<Asked> => {
		const held = nearest;
		// Loading says nothing about whether they may: a moment's lost line, or a reload.
		if (held?.ref.state.value.kind === "loading")
			await until(held.ref.state, (now) => now.kind !== "loading", context).catch(() =>
				context.abortSignal?.throwIfAborted(),
			);
		const use = held?.ref.state.value.kind === "live" && held === nearest ? withTicks(held.ref, "use") : undefined;
		if (use === undefined) throw forbidden("web: the web tools aren't given here any more");
		if (use.disabled.value.includes(switchOf(tool))) throw forbidden(`web: ${tool} is switched off here`);
		return use;
	};
	const tools = webTools(asked);

	thingHarness(self, WebKind, (things) => {
		nearest = things.at(-1);
		const use = nearest === undefined ? undefined : withTicks(nearest.ref, "use");
		if (use === undefined) return {};
		const off = use.disabled.value;
		return {
			tools: TOOLS.filter((name) => !off.includes(switchOf(name))).map((name) => tools[name]),
			...managedPart(off),
			again: againWhen([use.disabled], (now) => [...now].sort().join(",")),
		};
	});
});
