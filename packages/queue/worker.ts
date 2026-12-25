// The messages that wait, on a session's worker: who asks, and what of it is done where (`inbox.ts`, `as-sent.ts`).
import { type Context, defineFacet, forbidden, invalid, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import { admitBySessionAccess, ConversationBusy, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Author, asSent } from "./as-sent.ts";
import { inboxOf } from "./inbox.ts";
import { Waiting } from "./waiting.ts";

export default defineFacet((host) => {
	host.serve(
		Waiting,
		({ conversation }, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const runtime = self.registry(WorkerRuntime);
			const id = conversationId(conversation);
			const open = async (ctx: Context) => {
				const { durable } = (await until(harness, (found) => found !== undefined, ctx))!;
				const found = await durable.conversation(id, ctx);
				if (found === undefined) throw invalid("args", `queue: no conversation ${conversation} here`);
				return { found, inbox: inboxOf(durable, id) };
			};
			return {
				change: async ({ item, parts }, ctx) => {
					const author = authorOf(ctx.principal);
					const { inbox } = await open(ctx);
					// Asked first, as what it mentions may take a while to read. The commit asks again.
					if (!(await inbox.waits(author.person, item, ctx))) return "gone";
					const next = await asSent(parts, conversation, runtime.value.images, ctx);
					return inbox.change(item, author, next, ctx);
				},
				order: async ({ items }, ctx) => {
					const { person } = authorOf(ctx.principal);
					await (await open(ctx)).inbox.order(items, person, ctx);
					return null;
				},
				now: async ({ item }, ctx) => {
					const { person } = authorOf(ctx.principal);
					return (await open(ctx)).inbox.hurry(item, person, ctx);
				},
				goOn: async (ctx) => {
					const { person } = authorOf(ctx.principal);
					const { found, inbox } = await open(ctx);
					if (!(await inbox.waits(person, undefined, ctx))) return null;
					try {
						await found.submit({ type: "continue" }, ctx);
					} catch (error) {
						// It goes on already.
						if (!(error instanceof ConversationBusy)) throw error;
					}
					return null;
				},
			};
		},
		{ admit: admitBySessionAccess(Waiting) },
	);
});

/** Who asks: as whom a message is sent, so nobody changes another's. */
function authorOf(caller: PiRoamPrincipal | undefined): Author {
	if (caller?.kind !== "person") throw forbidden("queue: only the person who sent a message changes it");
	return { kind: "person", person: caller.person, name: caller.name };
}
