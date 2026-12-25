// Writes a line in the main conversation of this worker's session (`lines.ts`): an entry that is only shown.
import { allow, constant, deny, type FacetHost, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import { SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Did, DidEntry } from "./contract.ts";
import { Lines } from "./lines.ts";

export function serveLines(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Lines,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			return {
				write: async ({ id, data }, ctx) => {
					const open = await until(harness, (value) => value !== undefined, ctx);
					const known = await until(settings, (value) => value?.known === true || value?.ended === true, ctx);
					if (open === undefined || known?.known !== true || known.main === null)
						throw new Error("tasks: this session has no conversation to write in");
					// Even what is only shown can set Durable's scheduler going.
					await open.ready(ctx);
					const main = conversationId(known.main);
					const conversation = await open.durable.conversation(main, ctx);
					if (conversation === undefined || open.closing) throw new Error("tasks: this session's work ended");
					await conversation.commit(async (tx) => {
						if ((await tx.submissionByRequest(main, id)) !== undefined) return;
						await conversation.admit(tx, {
							type: "write",
							requestId: id,
							entry: { kind: DidEntry.kind, data: data as Did },
						});
					}, ctx);
					return null;
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("tasks: the server alone writes here")),
		},
	);
}
