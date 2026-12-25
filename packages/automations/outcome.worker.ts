// Says how a run in this worker's session went (`outcome.ts`), by what Pi keeps of its message: whether that waits, was
// answered, or ended without an answer and why. And writes the line of a quiet one that failed: an entry that is only
// shown, which starts nothing and leaves the session as read as it was.
import {
	allow,
	type Ctx,
	constant,
	deny,
	type FacetHost,
	type PiRoamPrincipal,
	until,
} from "@earendil-works/pi-roam/v1";
import { conversationId, drawnInput } from "@earendil-works/pi-roam/v1/harness";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Failed, FailedEntry, type Said } from "./contract.ts";
import { Outcome, type Went } from "./outcome.ts";
import { automationsPlugin } from "./plugin.ts";

/** The id Pi keeps a run's message under: what `SessionControl.send` makes of its sender and the id it was given. */
const messageOf = (run: string) => `inputs:plugin:${automationsPlugin.name}:${run}`;

const as = (went: Went["went"], why = ""): Went => ({ went, why });

export function serveOutcome(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Outcome,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			/** The session's main conversation. `writes`: once it is ready for that, as also a line can set Pi's scheduler going. */
			const main = async (ctx: Ctx<PiRoamPrincipal>, writes = false) => {
				const open = await until(harness, (value) => value !== undefined, ctx);
				const known = await until(settings, (value) => value?.known === true || value?.ended === true, ctx);
				if (open === undefined || known?.known !== true || known.main === null)
					throw new Error("automations: this session has no conversation to look at");
				if (writes) await open.ready(ctx);
				const id = conversationId(known.main);
				const conversation = await open.durable.conversation(id, ctx);
				if (conversation === undefined || open.closing) throw new Error("automations: this session's work ended");
				return { id, conversation };
			};
			return {
				of: async ({ run }, ctx) => {
					const { id, conversation } = await main(ctx);
					return conversation.commit(async (tx) => {
						const message = await tx.submissionByRequest(id, messageOf(run));
						if (message === undefined) return as("gone");
						if (message.status === "unanswered") {
							if (message.reason === "aborted") return as("stopped");
							return as("failed", typeof message.detail === "string" ? message.detail : message.reason);
						}
						if (message.status !== "done" || message.answer === undefined) return as("on");
						return as(endsWell(await tx.entry(message.answer)) ? "done" : "silent");
					}, ctx);
				},
				failed: async ({ run, why }, ctx) => {
					const { id, conversation } = await main(ctx, true);
					await conversation.commit(async (tx) => {
						const requestId = `failed:${run}`;
						const message = await tx.submissionByRequest(id, messageOf(run));
						const entry = message?.entry === undefined ? undefined : await tx.entry(message.entry);
						const input = drawnInput(entry);
						const said = input?.data as unknown as Said | undefined;
						if (said?.quiet?.told !== true || (await tx.submissionByRequest(id, requestId)) !== undefined) return;
						const { prompt, due, late, name = "" } = said;
						const data: Failed = { name, prompt, due, late, at: entry?.model?.[0]?.timestamp ?? 0, why };
						await conversation.admit(tx, { type: "write", requestId, entry: { kind: FailedEntry.kind, data } });
					}, ctx);
					return null;
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("automations: the server alone asks here")),
		},
	);
}

/** Whether what ended a run says something, or is the step it was ended by. */
function endsWell(answer: EntryRecord | undefined): boolean {
	const said = answer?.model?.[0];
	return (
		said?.role === "assistant" &&
		said.content.some((part) => part.type === "toolCall" || (part.type === "text" && part.text.trim() !== ""))
	);
}
