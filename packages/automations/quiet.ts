// Which quiet runs a turn was asked for, out of the messages it answers. A rule on its own, so it is tested without a
// session: one message that isn't a quiet run's, and the turn has to be answered.
import { drawnInput } from "@earendil-works/pi-roam/v1/harness";
import { type Quiet, type Said, SaidEntry } from "./contract.ts";
import { automationsPlugin } from "./plugin.ts";

type Entry = { readonly kind: string; readonly data?: unknown };

export function quietOnes(inputs: readonly Entry[]): readonly Quiet[] | undefined {
	const runs: Quiet[] = [];
	for (const entry of inputs) {
		const said = entry.kind === SaidEntry.kind ? drawnInput(entry) : undefined;
		const { author } = said ?? {};
		if (author?.kind !== "plugin" || author.plugin !== automationsPlugin.name) return undefined;
		const { quiet } = said?.data as unknown as Said;
		if (quiet === undefined) return undefined;
		runs.push(quiet);
	}
	return runs.length === 0 ? undefined : runs;
}
