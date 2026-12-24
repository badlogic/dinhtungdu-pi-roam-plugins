// The tutor on the server: what a topic is for one caller, and the tutor workspace with its teaching instructions.
import {
	type Ctx,
	defineFacet,
	forbidden,
	invalid,
	type PiRoamPrincipal,
	reportError,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { thingServer, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { TopicKind, TutorApp, TutorSpace } from "./contract.ts";
import { KEEPING } from "./keeping.ts";
import { NoteStore, serveNoteStore } from "./note-store.ts";
import { exportRecord, lookAt, nameOfNote, serveNoteWatch } from "./notes.ts";
import { answered, emptyTopic, LOG_MAX, placed, planned, RuleError } from "./rules.ts";
import { Sitting, serveSitting } from "./sitting.ts";
import { TEACHING } from "./teaching.ts";
import { EMPTY, type Stored, TopicValue } from "./topic-value.ts";

export default defineFacet((host) => {
	serveNoteStore(host);
	serveSitting(host);
	serveNoteWatch(host);
	workspaceServer(host, TutorSpace, {
		// Private: what someone gets wrong while learning is theirs to share.
		making: async () => ({
			private: true,
			// So links to the workspace and what is in it open in the Tutor app.
			opensWith: { kind: "app", app: TutorApp },
			things: [{ kind: InstructionsKind, name: "How to tutor", input: { text: TEACHING }, fixed: false }],
		}),
	});
	thingServer(host, TopicKind, {
		values: [TopicValue],
		implement: ({ thing, workspace, self }) => {
			const stored = TopicValue.at(self, thing);
			const store = self.get(NoteStore, {});
			const sitting = self.get(Sitting, { topic: thing });
			const linked = async (ctx: Ctx<PiRoamPrincipal>) =>
				(await store.rows.one.page({ topic: thing }, 1, ctx)).items[0];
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
					self.derive([self.liveQuery(store.rows.one, { topic: thing }, { first: 1 })], ([{ rows }]) =>
						nameOfNote(rows[0]?.path ?? ""),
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
					await change((now) => {
						const { topic, answer } = answered(now.topic, given, at);
						outcome = { from: answer.from, to: answer.to };
						return { ...now, topic, log: [...now.log, answer].slice(-LOG_MAX), studiedAt: at };
					}, ctx);
					return outcome;
				},
				study: (_args, ctx) => {
					const { person, name } = learner(ctx);
					return sitting.open({ workspace, person, name, say: null }, ctx);
				},
				keep: async (_args, ctx) => {
					const { person, name } = learner(ctx);
					// First, so the tutor's `ask` finds whose note it is.
					if ((await linked(ctx)) === undefined)
						await store.put(
							{ topic: thing, workspace, person, personName: name, path: "", question: "", seen: "" },
							ctx,
						);
					const say = {
						text: `Keep this topic in my notes.\n\n${KEEPING}`,
						answer: null,
						id: `keep:${thing}:${Date.now()}`,
					};
					return sitting.open({ workspace, person, name, say }, ctx);
				},
				ask: async ({ note, question }, ctx) => {
					const row = await linked(ctx);
					if (row === undefined) throw refused("The learner hasn't asked to keep this topic in their notes.");
					const seen = await lookAt(note, question).catch((error: unknown) => {
						throw error instanceof RuleError ? refused(error.message) : error;
					});
					await store.put({ ...row, path: note, question, seen }, ctx);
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
