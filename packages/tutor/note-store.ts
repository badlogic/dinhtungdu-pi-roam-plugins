// Which topics have a note, whose it is, and the open question in it. Server code of this plugin only: it checks no
// caller. The note itself is the learner's file; nothing of it is kept here but the answer last seen.
import {
	eq,
	type FacetHost,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { TopicId } from "./contract.ts";
import { tutorPlugin } from "./plugin.ts";

const COLUMNS = {
	topic: TopicId,
	/** Where the topic was opened: its lessons are made there. */
	workspace: WorkspaceId,
	/** Who asked to keep it: an answer in the note is theirs. */
	person: PersonId,
	personName: str(),
	/** The note's full path, `""` until the tutor made it. */
	path: str(),
	/** The open question in it, `""` for none. */
	question: str(),
	/** What stood under the question when last looked at: anything else is a new answer. */
	seen: str(),
};

export const Linked = obj(COLUMNS);
export type Linked = Static<typeof Linked>;

const Rows = tutorPlugin.table("notes", { version: 1, columns: COLUMNS, key: ["topic"] });

export const NoteStore = tutorPlugin.local("note-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(Linked, { one: obj({ topic: TopicId }), all: obj({}) }),
		put: method(Linked),
		clear: method(obj({ topic: TopicId })),
	},
});

export function serveNoteStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(NoteStore, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{
					reads: ["topic", "workspace", "person", "personName", "path", "question", "seen"],
					map: ({ topic, workspace, person, personName, path, question, seen }) => ({
						topic,
						workspace,
						person,
						personName,
						path,
						question,
						seen,
					}),
				},
				{
					one: ({ topic }: { topic: TopicId }) => query(Rows).where((row) => eq(row.topic, topic)),
					all: (_params: Record<string, never>) => query(Rows).orderBy((row) => row.topic, "asc"),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
			clear: ({ topic }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, { topic });
					return null;
				}, ctx),
		};
	});
}
