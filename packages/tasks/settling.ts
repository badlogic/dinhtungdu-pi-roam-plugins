// Follows every decision's request until it is settled, wherever that is done: an answer given in the Inbox reaches who
// asked at once, with no page of the project open, and one given while Pi was off as it is back.
import {
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	type RequestId,
	reportError,
	until,
} from "@earendil-works/pi-roam/v1";
import { RequestOutcomeOf, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { Asked } from "./asked.ts";
import { Crew } from "./crew.ts";
import { tasksPlugin } from "./plugin.ts";

/** After something went wrong with one (ms). */
const AGAIN = 30_000;

export function serveSettling(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tasksPlugin.id("settling"), (self) => {
		const asked = self.get(Asked, {});
		const runtime = self.registry(ServerRuntime);
		const waiting = self.liveQuery(asked.rows.all, {}, { first: 500 });
		self.open(
			async (context) => {
				const followed = new Set<string>();
				const isOver = () => context.abortSignal?.aborted === true;
				const follow = async ({ request, list, workspace, decision }: (typeof waiting.value.rows)[number]) => {
					await runtime.value.host.root(async (ctx) => {
						const held = await ctx.get(RequestOutcomeOf, { request: request as RequestId });
						const outcome = await until(held.outcome, ({ kind }) => kind !== "open", ctx);
						const crew = await ctx.get(Crew, { list });
						const [one] = outcome.kind === "resolved" ? outcome.answers : [];
						const text = (one?.answer as { readonly text?: string } | null | undefined)?.text ?? "";
						await crew.settled(
							{
								workspace,
								decision,
								how: outcome.kind === "resolved" ? "answered" : isLeft(outcome.kind) ? "left" : "closed",
								text,
								by:
									one !== undefined
										? { person: one.person, name: one.name ?? "" }
										: outcome.kind === "declined"
											? { person: outcome.by, name: outcome.name ?? "" }
											: null,
							},
							ctx,
						);
						await asked.settled({ request }, ctx);
					}, context);
				};
				const begin = (row: (typeof waiting.value.rows)[number]) => {
					followed.add(row.request);
					void follow(row).catch((error: unknown) => {
						if (isOver()) return;
						reportError(`tasks: following decision ${row.decision}`, error);
						setTimeout(() => (isOver() ? undefined : begin(row)), AGAIN);
					});
				};
				void (async () => {
					while (!isOver()) {
						const { rows } = await until(
							waiting,
							(now) => now.rows.some(({ request }) => !followed.has(request)),
							context,
						);
						for (const row of rows) if (!followed.has(row.request)) begin(row);
					}
				})().catch((error: unknown) => {
					if (!isOver()) reportError("tasks: following the decisions", error);
				});
			},
			() => undefined,
		);
	});
}

/** Declined, or nobody answered as long as Pi keeps one. */
const isLeft = (kind: string) => kind === "declined" || kind === "expired";
