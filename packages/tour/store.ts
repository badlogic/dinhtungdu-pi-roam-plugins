// What a session keeps for each conversation: its latest tour with a mark of each file as it was read, and whether one
// is being made. This plugin's only: it checks no caller.
import {
	bool,
	type FacetHost,
	keyed,
	map,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	str,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { MAKING_MAX, Now, Problem, Tour } from "./contract.ts";
import { tourPlugin } from "./plugin.ts";

const Kept = obj({
	now: Now,
	/** Each file's mark by its path. */
	marks: map(str()),
});

const KeptTour = tourPlugin.document("kept", {
	schema: Kept,
	version: 1,
	keyed: true,
	persist: true,
	initial: () => ({ now: { tour: null, making: null, problem: null }, marks: {} }),
	// Written whole, once for each tour: only the latest is kept.
	checkpointWhen: () => true,
});

const ofConversation = { conversation: ConversationKey };

export const Store = tourPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		kept: keyed(Kept),
		/** One is being made from now on; `begun: false` when one is already. */
		begin: method(obj(ofConversation), obj({ begun: bool() })),
		done: method(obj({ ...ofConversation, tour: Tour, marks: map(str()) })),
		/** None came of it: the one before stays. `null`: stopped, with nothing to say. */
		failed: method(obj({ ...ofConversation, problem: nullable(Problem) })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const kept = self.document(KeptTour);
		return {
			kept,
			begin: ({ conversation }, ctx) =>
				self.tx(async (tx) => {
					const { now } = await tx.draft(kept, conversation);
					if (now.making !== null && Date.now() - now.making < MAKING_MAX) return { begun: false };
					now.making = Date.now();
					now.problem = null;
					return { begun: true };
				}, ctx),
			done: ({ conversation, tour, marks }, ctx) =>
				self.tx(async (tx) => {
					const draft = await tx.draft(kept, conversation);
					draft.now = { tour, making: null, problem: null };
					draft.marks = marks;
					return null;
				}, ctx),
			failed: ({ conversation, problem }, ctx) =>
				self.tx(async (tx) => {
					const { now } = await tx.draft(kept, conversation);
					now.making = null;
					now.problem = problem;
					return null;
				}, ctx),
		};
	});
}
