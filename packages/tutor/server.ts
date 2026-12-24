// The tutor on the server: a topic's state and answers in one value (so an answer and the level it leads to are one
// write), the study sessions, and the tutor workspace with its teaching instructions.
import {
	arr,
	type Ctx,
	defineFacet,
	forbidden,
	int,
	invalid,
	nullable,
	obj,
	type PiRoamPrincipal,
	type Static,
	sessionOf,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { makeWorkspace, ServerRuntime, Things, thingServer, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	Answer,
	StudyEntry,
	type StudyStart,
	Topic,
	type TopicId,
	TopicKind,
	TutorApp,
	TutorSpace,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import { answered, emptyTopic, LOG_MAX, placed, planned, RuleError } from "./rules.ts";
import { TEACHING } from "./teaching.ts";

/** How long a study session stays the one Continue opens: later, a new one starts with a fresh context. */
const SITTING = 6 * 3_600_000;

const Stored = obj({
	topic: Topic,
	/** The newest answers, oldest first. */
	log: arr(Answer),
	/** The latest study session, and when it was started or last recorded an answer. */
	session: nullable(WorkspaceId),
	studiedAt: int(),
});
type Stored = Static<typeof Stored>;

const EMPTY: Stored = { topic: emptyTopic(), log: [], session: null, studiedAt: 0 };

const TopicValue = tutorPlugin.thingValue(TopicKind, "topic-state", { version: 1, schema: Stored, empty: EMPTY });

export default defineFacet((host) => {
	workspaceServer(host, TutorSpace, {
		// Private: what someone gets wrong while learning is theirs to share.
		making: async () => ({
			private: true,
			// So the workspace's row in the coding app's sidebar, and links to what is in it, open in the Tutor app.
			opensWith: { kind: "app", app: TutorApp },
			things: [{ kind: InstructionsKind, name: "How to tutor", input: { text: TEACHING }, fixed: false }],
		}),
	});
	thingServer(host, TopicKind, {
		values: [TopicValue],
		implement: ({ thing, workspace, self }) => {
			const stored = TopicValue.at(self, thing);
			const runtime = self.registry(ServerRuntime);
			/** Changes the stored value by the rules; a rule's refusal reaches the tutor in its words. */
			const change = async (fn: (now: Stored) => Stored, ctx: Ctx<PiRoamPrincipal>): Promise<null> => {
				let refusal: string | undefined;
				await stored.update((now) => {
					refusal = undefined;
					try {
						return fn(now);
					} catch (error) {
						if (!(error instanceof RuleError)) throw error;
						refusal = error.message;
						return now;
					}
				}, ctx);
				if (refusal !== undefined) throw invalid("args", `tutor: ${refusal}`);
				return null;
			};
			// One start at a time: two devices pressing Continue together share the session.
			let starting: Promise<WorkspaceId> | undefined;
			return {
				topic: () => self.derive([stored.value], ([now]) => now.topic),
				log: () => self.derive([stored.value], ([now]) => now.log),
				plan: ({ skills }, ctx) => change((now) => ({ ...now, topic: planned(now.topic, skills) }), ctx),
				place: (ctx) =>
					change((now) => {
						const count = now.log.filter((answer) => answer.purpose === "diagnostic").length;
						return { ...now, topic: placed(now.topic, count) };
					}, ctx),
				note: ({ notes }, ctx) => change((now) => ({ ...now, topic: { ...now.topic, notes } }), ctx),
				record: async (given, ctx) => {
					const at = Date.now();
					let outcome = { from: 0, to: 0 };
					await change((now) => {
						const { topic, answer } = answered(now.topic, given, at);
						outcome = { from: answer.from, to: answer.to };
						return { ...now, topic, log: [...now.log, answer].slice(-LOG_MAX), studiedAt: at };
					}, ctx);
					return outcome;
				},
				study: (_args, ctx) => {
					starting ??= study(ctx).finally(() => {
						starting = undefined;
					});
					return starting;
				},
			};

			async function study(ctx: Ctx<PiRoamPrincipal>): Promise<WorkspaceId> {
				const principal = ctx.principal;
				if (principal?.kind !== "person") throw forbidden("tutor: only a person starts a study session");
				const things = await ctx.get(Things, {});
				const { session, studiedAt } = stored.value.value;
				if (session !== null && Date.now() - studiedAt < SITTING) {
					const [state] = await things.archivedOf({ workspaces: [session] }, ctx);
					if (state?.archived === false) return session;
				}
				if ((await nearestDefaults(workspace, ctx)).model === null)
					throw forbidden("tutor: no default model", { message: messages.message("noModel") });
				const name = (await things.nameOf({ thing }, ctx)) ?? "Topic";
				const by = { kind: "person", person: principal.person } as const;
				const made = await makeWorkspace(things, SessionWorkspace, { workspace, name, input: {}, by }, ctx);
				await runtime.value.host.root(
					async (root) =>
						(await root.get(SessionControl, { session: sessionOf(made.workspace) })).send(
							{
								text: opening(name, thing),
								author: { kind: "person", person: principal.person, name: principal.name },
								entry: { kind: StudyEntry.kind, data: { name } satisfies StudyStart },
								requestId: `${thing}:${made.workspace}`,
							},
							root,
						),
					ctx,
				);
				// Kept only once its first message is in: a start that failed is started again, never reopened empty.
				await stored.update((now) => ({ ...now, session: made.workspace, studiedAt: Date.now() }), ctx);
				return made.workspace;
			}
		},
		making: async ({ thing, input }, ctx) => {
			await TopicValue.start(
				thing,
				{ ...EMPTY, topic: emptyTopic(input.goal?.trim() ?? "", input.full === true ? 5 : 4) },
				ctx,
			);
		},
	});
});

/** What the agent reads of the learner's first message; the transcript shows `StudyEntry`, without the id. */
const opening = (name: string, topic: TopicId): string => `Let's study "${name}" (topic: ${topic}).`;
