// Serves `asker.ts` on a session's worker: withdraws a request this session raised, and looks for a card in its main
// conversation.
import {
	allow,
	constant,
	deny,
	type FacetHost,
	type PiRoamPrincipal,
	type RequestId,
	SessionRequestWrites,
	until,
} from "@earendil-works/pi-roam/v1";
import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import { WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { Asker } from "./asker.ts";
import { type News, NewsEntry } from "./contract.ts";

const PAGE = 100;
const PAGES = 50;
/** The entry Pi stores for a request's card. */
const CARD = "pi.things.request";

export function serveAsker(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Asker,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			const { session } = self.registry(WorkerRuntime).value;
			const requests = self.get(SessionRequestWrites, { session });
			return {
				withdraw: async ({ request }, ctx) => {
					await requests.withdraw({ request: request as RequestId }, ctx);
					return null;
				},
				find: async ({ request, task, at }, ctx) => {
					const open = await until(harness, (value) => value !== undefined, ctx);
					const known = await until(settings, (value) => value?.known === true || value?.ended === true, ctx);
					if (open === undefined || known?.known !== true || known.main === null) return 0;
					const id = conversationId(known.main);
					const conversation = await open.durable.conversation(id, ctx);
					if (conversation === undefined || open.closing) return 0;
					const isIt = (kind: string, data: unknown): boolean => {
						if (kind === CARD) return (data as { readonly request?: string } | null)?.request === request;
						if (kind !== NewsEntry.kind) return false;
						const { drawn, lines } = data as { readonly drawn?: News; readonly lines?: News["lines"] };
						return (drawn?.lines ?? lines ?? []).some((line) => line.task === task && line.at === at);
					};
					return conversation.commit(async (tx) => {
						const query = { conversationId: id, order: "descending" } as const;
						let page = await tx.scanEntries(query, PAGE);
						for (let nth = 1; ; nth++) {
							const found = page.items.find((entry) => isIt(entry.kind, entry.data));
							if (found !== undefined) return Number(found.id);
							if (page.next === undefined || nth === PAGES) return 0;
							page = await tx.scanEntries(query, PAGE, page.next);
						}
					}, ctx);
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("tasks: the server alone asks this")),
		},
	);
}
