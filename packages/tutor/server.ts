// The tutor on the server: what a topic is for one caller, and the tutor workspace with its teaching instructions.
import {
	type Ctx,
	defineFacet,
	epochOf,
	forbidden,
	invalid,
	type PiRoamPrincipal,
	reportError,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import {
	ServerRuntime,
	serveSelections,
	setRowFacts,
	Things,
	thingServer,
	workspaceServer,
} from "@earendil-works/pi-roam/v1/server";
import { AllTopics, type NoteState, TopicKind, TutorApp, TutorSpace } from "./contract.ts";
import { notesCommand, serveKeeper } from "./keeper.ts";
import { type Keeping, NoteStore, serveNoteStore } from "./note-store.ts";
import { dropRecord, exportRecord, lookAt, nameOfNote, PAUSE, serveNoteWatch, TAKES } from "./notes.ts";
import { answered, emptyTopic, LOG_MAX, placed, planned, RuleError } from "./rules.ts";
import { serveSessions } from "./sessions.ts";
import { Sitting, serveSitting } from "./sitting.ts";
import { START } from "./teaching.ts";
import { EMPTY, type Stored, TopicValue } from "./topic-value.ts";

export default defineFacet((host) => {
	serveNoteStore(host);
	serveSessions(host);
	serveSitting(host);
	serveKeeper(host);
	serveNoteWatch(host);
	serveSelections(host, [AllTopics]);
	workspaceServer(host, TutorSpace, {
		// Private: what someone gets wrong while learning is theirs to share.
		making: async () => ({
			private: true,
			// So links to the workspace and what is in it open in the Tutor app.
			opensWith: { kind: "app", app: TutorApp },
			things: [{ kind: InstructionsKind, name: "How to tutor", input: { text: START }, fixed: false }],
		}),
	});
	thingServer(host, TopicKind, {
		values: [TopicValue],
		implement: ({ thing, workspace, self }) => {
			const stored = TopicValue.at(self, thing);
			const store = self.get(NoteStore, {});
			const runtime = self.registry(ServerRuntime);
			const sitting = self.get(Sitting, { topic: thing });
			const linked = async (ctx: Ctx<PiRoamPrincipal>) =>
				(await store.linked.one.page({ topic: thing }, 1, ctx)).items[0];
			const keptBy = async (ctx: Ctx<PiRoamPrincipal>) =>
				(await store.keeping.one.page({ topic: thing }, 1, ctx)).items[0];
			/** Says something new is for the note; only a topic someone studies has one. */
			const due = async (ctx: Ctx<PiRoamPrincipal>, at = Date.now()) => {
				if ((await linked(ctx)) !== undefined && (await notesCommand()) !== undefined)
					await store.change({ topic: thing, dueAt: at }, ctx);
			};
			/** The learner opens the topic: from now on it has a note, theirs. Only the owner's: the notes on this machine are theirs. */
			const begin = async (ctx: Ctx<PiRoamPrincipal>) => {
				const { person, name } = learner(ctx);
				if ((await linked(ctx)) !== undefined) return;
				if (person !== (await (await ctx.get(Things, {})).owner({}, ctx))) return;
				await store.link(
					{ topic: thing, workspace, person, personName: name, path: "", question: "", seen: "" },
					ctx,
				);
				// With what they showed before there were notes, if anything.
				await store.change({ topic: thing }, ctx);
				if (stored.value.value.log.length > 0) await due(ctx);
			};
			/** Has Pi's lists say that the topic was studied at `at`. The answer stands, whatever becomes of that. */
			const touched = (at: number, ctx: Ctx<PiRoamPrincipal>) =>
				runtime.value.host
					.root(
						async (server) =>
							setRowFacts(
								await server.get(Things, {}),
								TopicKind,
								{ row: thing, touchedAt: epochOf(at) },
								server,
							),
						ctx,
					)
					.catch((error: unknown) => reportError("tutor: saying when a topic was studied", error));
			/** Changes the stored value by the rules, and the record beside the learner's notes with it. */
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
				if (refusal !== undefined) throw refused(refusal);
				const path = (await linked(ctx))?.path ?? "";
				if (path !== "") await record(path, stored.value.value);
				return null;
			};
			return {
				topic: () => self.derive([stored.value], ([now]) => now.topic),
				log: () => self.derive([stored.value], ([now]) => now.log),
				noteName: () =>
					self.derive([self.liveQuery(store.linked.one, { topic: thing }, { first: 1 })], ([{ rows }]) =>
						nameOfNote(rows[0]?.path ?? ""),
					),
				noteState: () =>
					self.derive(
						[
							self.liveQuery(store.linked.one, { topic: thing }, { first: 1 }),
							self.liveQuery(store.keeping.one, { topic: thing }, { first: 1 }),
						],
						([linked, keeping]) => noteState(linked.rows[0]?.path ?? "", keeping.rows[0]),
					),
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
					// The keeper grades what the note already has, and is no lesson.
					const session = ctx.principal?.kind === "worker" ? ctx.principal.session : undefined;
					const fromNote = session !== undefined && (await keptBy(ctx))?.session === session;
					await change((now) => {
						const { topic, answer } = answered(now.topic, given, at);
						outcome = { from: answer.from, to: answer.to };
						const log = [...now.log, answer].slice(-LOG_MAX);
						return { ...now, topic, log, studiedAt: fromNote ? now.studiedAt : at };
					}, ctx);
					if (!fromNote) await due(ctx, at);
					await touched(at, ctx);
					return outcome;
				},
				study: async (_args, ctx) => {
					const { person, name } = learner(ctx);
					await begin(ctx);
					return sitting.open({ workspace, person, name }, ctx);
				},
				keep: async (_args, ctx) => {
					await begin(ctx);
					// As if the pause was over already.
					if ((await linked(ctx)) !== undefined)
						await store.change({ topic: thing, since: 0, dueAt: Date.now() - PAUSE }, ctx);
					return workspace;
				},
				ask: async ({ note, question }, ctx) => {
					// It names a file of the owner's, which is read then: for the note's keeper alone.
					const session = ctx.principal?.kind === "worker" ? ctx.principal.session : undefined;
					if (session === undefined || (await keptBy(ctx))?.session !== session)
						throw forbidden("tutor: only the note's keeper says where it is");
					const row = await linked(ctx);
					if (row === undefined) throw refused("This topic has no note: the learner hasn't opened it yet.");
					const seen = await lookAt(note, question).catch((error: unknown) => {
						throw error instanceof RuleError ? refused(error.message) : error;
					});
					await store.link({ ...row, path: note, question, seen }, ctx);
					await store.done({ topic: thing }, ctx);
					if (row.path !== "" && row.path !== note)
						await dropRecord(row.path).catch((error: unknown) =>
							reportError("tutor: removing an old record", error),
						);
					await record(note, stored.value.value);
					return {};
				},
			};
		},
		making: async ({ thing, input }, ctx) => {
			await TopicValue.start(
				thing,
				{ ...EMPTY, topic: emptyTopic(input.goal?.trim() ?? "", input.full === true ? 5 : 4) },
				ctx,
			);
		},
		// The note and its record are the learner's: they stay.
		deleted: async (thing, ctx) => {
			await (await ctx.get(NoteStore, {})).clear({ topic: thing }, ctx);
		},
	});
});

/** How the note stands. A keeper that never came to its end failed. */
function noteState(path: string, row: Keeping | undefined): NoteState {
	if (row !== undefined && row.since > 0) return Date.now() - row.since < TAKES ? "writing" : "failed";
	if (row !== undefined && row.dueAt > 0) return "due";
	return path === "" ? "none" : "kept";
}

const refused = (why: string) => invalid("args", `tutor: ${why}`);

/** The person calling: study sessions are people's. */
function learner({ principal }: Ctx<PiRoamPrincipal>) {
	if (principal?.kind !== "person") throw forbidden("tutor: only a person starts a study session");
	return principal;
}

/** The record beside the notes is a copy: a disk that refuses it loses no progress here. */
async function record(path: string, stored: Stored): Promise<void> {
	await exportRecord(path, stored).catch((error: unknown) => reportError("tutor: writing the learning record", error));
}
