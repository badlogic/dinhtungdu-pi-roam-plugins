// Says how the main conversation of this worker's session is getting on (`sight.ts`), read from what is committed.
import {
	allow,
	constant,
	deny,
	type FacetHost,
	type PiRoamPrincipal,
	SessionRequests,
	until,
} from "@earendil-works/pi-roam/v1";
import { conversationId, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { InboxDoc, LiveDoc, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { DecidedEntry } from "./contract.ts";
import { doingOf } from "./doing.ts";
import { DecisionRequest } from "./request.ts";
import { Sight } from "./sight.ts";

/** How far back it looks: far enough for what was done last, and for when a person last wrote. */
const PAGE = 100;
const PAGES = 10;

export function serveSight(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Sight,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			const requests = self.get(SessionRequests, { session: self.registry(WorkerRuntime).value.session });
			return {
				look: async ({ person: wanted }, ctx) => {
					const open = await until(harness, (value) => value !== undefined, ctx);
					const known = await until(settings, (value) => value?.known === true || value?.ended === true, ctx);
					if (open === undefined || known?.known !== true || known.main === null)
						throw new Error("tasks: this session has no conversation to look at");
					const id = conversationId(known.main);
					const conversation = await open.durable.conversation(id, ctx);
					if (conversation === undefined || open.closing) throw new Error("tasks: this session's work ended");
					const now = await conversation.commit(async (tx) => {
						const { run } = await tx.doc(LiveDoc, id);
						const { items } = await tx.doc(InboxDoc, id);
						const query = { conversationId: id, order: "descending" } as const;
						const first = run?.first;
						const newest = await tx.scanEntries(query, PAGE);
						let [at, answer, person, asked] = [0, "", 0, false];
						let last: string | undefined;
						for (let page = newest, nth = 1; ; nth++) {
							for (const entry of page.items) {
								const message = entry.model?.at(-1);
								at ||= message?.timestamp ?? 0;
								if (answer === "" && message?.role === "assistant" && message.stopReason === "stop")
									answer = message.content
										.flatMap((part) => (part.type === "text" ? [part.text] : []))
										.join("");
								const by = inputAuthor(entry)?.kind;
								// An answer to its question is no talk: it goes on with its piece by it.
								last ??= by === "person" && entry.kind === DecidedEntry.kind ? "plugin" : by;
								if (person === 0 && by === "person") {
									person = message?.timestamp ?? 0;
									asked = run !== undefined && (first === undefined || entry.id >= first);
								}
							}
							// While it works a glance is enough: this is asked of every session at work, again and again.
							const enough = wanted ? person !== 0 : last !== undefined || run !== undefined;
							if (enough || page.next === undefined || nth === PAGES) break;
							page = await tx.scanEntries(query, PAGE, page.next);
						}
						return {
							working: run !== undefined,
							waiting: items.filter(({ mode }) => mode !== "write").length,
							at,
							doing: inWords(doingOf({ entries: newest.items.toReversed() })),
							answer: answer.slice(0, 8_000),
							person,
							asked,
							talks: last === "person",
						};
					}, ctx);
					const usage = await open.durable.usage(ctx);
					const spent = [...Object.values(usage.models), ...Object.values(usage.tools)];
					const { rows } = await requests.page({ closed: false, limit: 20 }, ctx);
					return {
						...now,
						cost: spent.reduce((sum, one) => sum + (one.cost?.total ?? 0), 0),
						// A decision is followed on its own (`decide`, `settling.ts`).
						requests: rows
							.filter(({ type }) => type !== DecisionRequest.name)
							.map(({ request, type }) => ({ request, type })),
					};
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("tasks: the server alone looks here")),
		},
	);
}

const VERBS = { reading: "reads", editing: "edits", running: "runs", using: "uses" } as const;

function inWords(now: ReturnType<typeof doingOf>): string {
	if (now === undefined) return "";
	if (now.kind === "script") return "runs a script";
	return now.kind === "said" ? `said "${now.text}"` : `${VERBS[now.verb]} ${now.what}`;
}
