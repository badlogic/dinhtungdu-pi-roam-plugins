// A topic's study session: the one of today, or a new one. What people press and what they write in their note both come
// through here, one at a time per topic, so they share the session.
import {
	type FacetHost,
	forbidden,
	method,
	nullable,
	obj,
	PersonId,
	type PiRoamPrincipal,
	type Static,
	sessionOf,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type FromNote, NoteEntry, StudyEntry, type StudyStart, TopicId } from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import { TopicValue } from "./topic-value.ts";

/** How long a study session stays the one Continue opens: later, a new one starts with a fresh context. */
const SITTING = 6 * 3_600_000;

const Open = obj({
	workspace: WorkspaceId,
	person: PersonId,
	name: str(),
	/** What to say from the learner's notes: the agent's text, the answer the transcript shows (`null`: the ask to
	 * keep the topic there), and an id a retry repeats. Nothing: the session is opened as it is. */
	say: nullable(obj({ text: str(), answer: nullable(str()), id: str() })),
});

export const Sitting = tutorPlugin.local("sitting", {
	version: 1,
	params: { topic: TopicId },
	members: { open: method(Open, WorkspaceId) },
});

export function serveSitting(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Sitting, ({ topic }, self) => {
		const stored = TopicValue.at(self, topic);
		const runtime = self.registry(ServerRuntime);
		let last: Promise<unknown> = Promise.resolve();
		return {
			open: (args, ctx) => {
				const run = last.then(() => open(args, ctx));
				last = run.catch(() => undefined);
				return run;
			},
		};

		async function open(
			{ workspace, person, name, say }: Static<typeof Open>,
			ctx: Parameters<Parameters<typeof runtime.value.host.root>[0]>[0],
		): Promise<WorkspaceId> {
			const things = await ctx.get(Things, {});
			const topicName = (await things.nameOf({ thing: topic }, ctx)) ?? "Topic";
			const author = { kind: "person", person, name } as const;
			const send = (
				session: WorkspaceId,
				text: string,
				entry: { kind: string; data: StudyStart | FromNote },
				id: string,
			) =>
				runtime.value.host.root(
					async (root) =>
						(await root.get(SessionControl, { session: sessionOf(session) })).send(
							{ text, author, entry, requestId: id, whenBusy: "followUp" },
							root,
						),
					ctx,
				);
			const opening = `Let's study "${topicName}" (topic: ${topic}).`;
			const said =
				say === null ? undefined : { kind: NoteEntry.kind, data: { answer: say.answer } satisfies FromNote };
			const { session, studiedAt } = stored.value.value;
			if (session !== null && Date.now() - studiedAt < SITTING) {
				const [state] = await things.archivedOf({ workspaces: [session] }, ctx);
				if (state?.archived === false) {
					if (say !== null && said !== undefined) await send(session, say.text, said, say.id);
					return session;
				}
			}
			if ((await nearestDefaults(workspace, ctx)).model === null)
				throw forbidden("tutor: no default model", { message: messages.message("noModel") });
			const by = { kind: "person", person } as const;
			const made = await makeWorkspace(things, SessionWorkspace, { workspace, name: topicName, input: {}, by }, ctx);
			if (say !== null && said !== undefined) await send(made.workspace, `${opening}\n\n${say.text}`, said, say.id);
			else {
				const entry = { kind: StudyEntry.kind, data: { name: topicName } satisfies StudyStart };
				await send(made.workspace, opening, entry, `${topic}:${made.workspace}`);
			}
			// Kept only once its first message is in: a start that failed is started again, never reopened empty.
			await stored.update((now) => ({ ...now, session: made.workspace, studiedAt: Date.now() }), ctx);
			return made.workspace;
		}
	});
}
