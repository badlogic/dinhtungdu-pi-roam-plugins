// The note's keeper: one background session per topic, given work at the learner's pauses and when they answered in the
// note. The lesson's own session never hears of it.
import { access } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { type Ctx, type FacetHost, method, nullable, obj, type PiRoamPrincipal, str } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { NoteEntry, TopicId } from "./contract.ts";
import { answerGiven, keeping, UPDATE } from "./keeping.ts";
import { NoteStore } from "./note-store.ts";
import { tutorPlugin } from "./plugin.ts";
import { isLive, makeSession, tell } from "./session.ts";

export const Keeper = tutorPlugin.local("keeper", {
	version: 1,
	params: { topic: TopicId },
	members: {
		/** Gives the keeper work: an answer from the note, or (`null`) what the lessons brought. `id`: a retry's own. */
		work: method(obj({ answered: nullable(obj({ question: str(), answer: str() })), id: str() })),
	},
});

/** Who gives it work: the plugin does by itself. */
const BY = { kind: "plugin", plugin: tutorPlugin.name, name: "Tutor" } as const;

/** The notes app's command on this machine; none: no notes are kept. */
export async function notesCommand(): Promise<string | undefined> {
	for (const path of [join(homedir(), ".local/bin/markup"), "/Applications/Markup.app/Contents/Helpers/markup"]) {
		const there = await access(path).then(
			() => true,
			() => false,
		);
		if (there) return path;
	}
	return undefined;
}

export function serveKeeper(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Keeper, ({ topic }, self) => {
		const runtime = self.registry(ServerRuntime);
		return {
			work: async ({ answered, id }, ctx: Ctx<PiRoamPrincipal>) => {
				const store = await ctx.get(NoteStore, {});
				const linked = (await store.linked.one.page({ topic }, 1, ctx)).items[0];
				const command = await notesCommand();
				if (linked === undefined || command === undefined) return null;
				const { workspace, person, path } = linked;
				const topicName = (await (await ctx.get(Things, {})).nameOf({ thing: topic }, ctx)) ?? "Topic";
				let session = (await store.keeping.one.page({ topic }, 1, ctx)).items[0]?.session ?? null;
				if (session === null || !(await isLive(session, ctx))) {
					session = await makeSession({ topic, workspace, name: `Notes: ${topicName}`, person }, ctx);
					await store.change({ topic, session }, ctx);
				}
				const now = Date.now();
				// Before the send, so a quick keeper's end isn't overwritten.
				await store.change({ topic, since: now, ...(answered === null ? {} : { answeredAt: now }) }, ctx);
				const where = path === "" ? "There is no note yet, as far as is known." : `The note: ${path}`;
				const what = answered === null ? UPDATE : answerGiven(answered.question, answered.answer);
				const entry = { kind: NoteEntry.kind, data: { answer: answered?.answer ?? null } };
				// The whole of it each time: the session lives long, and its older messages may have been summarized.
				const text = `${what}\n\nTopic: "${topicName}" (topic: ${topic}). ${where}\n\n${keeping(command)}`;
				await tell(runtime.value.host, session, BY, { text, entry, id }, ctx);
				return null;
			},
		};
	});
}
