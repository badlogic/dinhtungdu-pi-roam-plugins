// The learner's note on disk: watched for an answer under its open question, and a copy of the learning record kept
// beside the notes, so the progress is theirs without this plugin.
import { createHash } from "node:crypto";
import { access, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	reportError,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { type Linked, NoteStore } from "./note-store.ts";
import { answerUnder } from "./note-text.ts";
import { tutorPlugin } from "./plugin.ts";
import { RuleError } from "./rules.ts";
import { Sitting } from "./sitting.ts";
import type { Stored } from "./topic-value.ts";

/** How often the notes are looked at, and how long one has to be left alone before an answer in it counts. */
const LOOK = Number(process.env.TUTOR_NOTE_LOOK_MS ?? 5_000);
const QUIET = Number(process.env.TUTOR_NOTE_QUIET_MS ?? 90_000);

/** The most topics with a note that are watched. */
const WATCHED = 200;

export const nameOfNote = (path: string): string => basename(path, ".md");

/** What stands under `question` in the note at `path` now; refused in words the tutor can act on. */
export async function lookAt(path: string, question: string): Promise<string> {
	if (!isAbsolute(path) || !path.endsWith(".md")) throw new RuleError("Give the note's full path, ending in .md.");
	const text = await readFile(path, "utf8").catch(() => {
		throw new RuleError(`There is no note at ${path}.`);
	});
	if (question === "") return "";
	const answer = answerUnder(text, question);
	if (answer === undefined)
		throw new RuleError("That question isn't in the note as a callout. Write it there first, word for word.");
	return answer;
}

/** Watches every linked note while the plugin runs. */
export function serveNoteWatch(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tutorPlugin.id("note-watch"), (self) => {
		self.onLive(async (ctx) => {
			let looking = false;
			const timer = setInterval(() => {
				if (looking) return;
				looking = true;
				void look(ctx)
					.catch((error: unknown) => reportError("tutor: looking at the notes", error))
					.finally(() => {
						looking = false;
					});
			}, LOOK);
			await untilAborted(ctx).finally(() => clearInterval(timer));
		});
		return {};
	});
}

async function look(ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const store = await ctx.get(NoteStore, {});
	const { items } = await store.rows.all.page({}, WATCHED, ctx);
	for (const row of items) if (row.path !== "" && row.question !== "") await answeredIn(row, ctx);
}

/** Tells the tutor of a new answer in the note of `row`, once it was left alone for a while. */
async function answeredIn(row: Linked, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	// Not there now: moved, renamed, or not downloaded from iCloud yet.
	const at = await stat(row.path).catch(() => undefined);
	if (at === undefined || Date.now() - at.mtimeMs < QUIET) return;
	const answer = answerUnder(await readFile(row.path, "utf8"), row.question);
	if (answer === undefined || answer === "" || answer === row.seen) return;
	const id = createHash("sha256").update(`${row.topic}\n${row.question}\n${answer}`).digest("hex");
	const text = `I answered the open question in my note (${row.path}).\n\nQuestion: ${row.question}\n\nMy answer:\n${answer}`;
	const sitting = await ctx.get(Sitting, { topic: row.topic });
	await sitting.open(
		{ workspace: row.workspace, person: row.person, name: row.personName, say: { text, answer, id } },
		ctx,
	);
	// After the send: a failure before this is tried again, and the id keeps it to one message. The tutor may have
	// asked the next question meanwhile, which has a row of its own.
	const store = await ctx.get(NoteStore, {});
	const now = (await store.rows.one.page({ topic: row.topic }, 1, ctx)).items[0];
	if (now?.question === row.question) await store.put({ ...now, seen: answer }, ctx);
}

/** Writes the learning record of the note at `path` to its folder's `.agents/learning/`; without such a folder, nothing. */
export async function exportRecord(path: string, { topic, log }: Stored): Promise<void> {
	const root = await notesFolder(dirname(path));
	if (root === undefined) return;
	const folder = join(root, ".agents", "learning");
	await mkdir(folder, { recursive: true });
	const file = join(folder, `${nameOfNote(path)}.json`);
	const { notes, ...rest } = topic;
	await writeFile(`${file}.tmp`, `${JSON.stringify({ ...rest, tutorNotes: notes, answers: log }, null, "\t")}\n`);
	await rename(`${file}.tmp`, file);
}

/** The notes folder `at` is in: the nearest one upward that a notes app marked. */
async function notesFolder(at: string): Promise<string | undefined> {
	for (const mark of [".markup", ".obsidian"]) {
		const found = await access(join(at, mark)).then(
			() => true,
			() => false,
		);
		if (found) return at;
	}
	const up = dirname(at);
	return up === at ? undefined : notesFolder(up);
}
