// The read on the server: whether the asking session's agents may read the session (their own answer on its agent, Read,
// as Pi's `SessionAccess` gives it), then its entries through Pi's transcript read, as the server, made into what a
// debugger needs: each message's words, tool calls with their arguments, results and errors.
import {
	type Ctx,
	callerKeyOf,
	forbidden,
	type PiRoamPrincipal,
	type SessionId,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import type { Read, ReadFrom, Said } from "./own.ts";

const ELEVATE = "pi__things__workspace__ask_elevation";

/** The most one part (a text, a tool's arguments or result) and one answer keep, in characters. */
const PART = 3000;
const WHOLE = 60_000;

const cut = (text: string, most = PART) =>
	text.length > most ? `${text.slice(0, most)}… [${text.length - most} more]` : text;
const json = (value: unknown) => {
	try {
		return JSON.stringify(value) ?? "";
	} catch {
		return String(value);
	}
};

type Part = { type: string; text?: string; name?: string; arguments?: unknown };
type Message = {
	role: string;
	content?: string | Part[];
	toolName?: string;
	isError?: boolean;
	stopReason?: string;
	errorMessage?: string;
};
/** A transcript entry, as much of it as is read here (Durable's `EntryRecord`). */
export type Recorded = { id: number; kind: string; model?: Message[]; data?: unknown };

/** Kinds that say nothing a debugger needs and weigh much: the system prompt as sent. */
const QUIET = new Set(["pi.system"]);

function partsOf(content: Message["content"]): string[] {
	if (typeof content === "string") return [cut(content)];
	return (content ?? []).flatMap((part) => {
		if (part.type === "text") return [cut(part.text ?? "")];
		if (part.type === "toolCall") return [`→ ${part.name}(${cut(json(part.arguments), 1500)})`];
		if (part.type === "image") return ["[image]"];
		return [];
	});
}

/** What one entry says: each model message's words, calls and results, or a bookkeeping entry's kind and data. */
export function saidIn(record: Recorded): Said[] {
	if (record.model === undefined || record.model.length === 0) {
		if (QUIET.has(record.kind)) return [];
		const data = record.data === undefined ? "" : cut(json(record.data), 400);
		return [{ entry: record.id, kind: record.kind, text: data }];
	}
	return record.model.flatMap((message) => {
		const parts = partsOf(message.content);
		if (message.role === "toolResult")
			parts.unshift(`← ${message.toolName ?? "tool"}${message.isError ? " [error]" : ""}`);
		if (message.stopReason === "error" || message.stopReason === "aborted")
			parts.push(`[${message.stopReason}${message.errorMessage ? `: ${cut(message.errorMessage, 1000)}` : ""}]`);
		const text = parts.join("\n");
		return text === "" ? [] : [{ entry: record.id, kind: message.role, text }];
	});
}

/** The newest of `said` that fit in `WHOLE` characters, oldest first. */
function fitting(said: Said[]): Said[] {
	const kept: Said[] = [];
	let size = 0;
	for (const one of [...said].reverse()) {
		size += one.text.length + 40;
		if (size > WHOLE) break;
		kept.unshift(one);
	}
	return kept;
}

/** Whether session `from`'s agents may read session `session`: Read in their own answer on its agent. */
async function mayRead(from: SessionId, session: SessionId, root: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const access = await root.get(SessionAccess, { session, callerKey: callerKeyOf({ kind: "agent", session: from }) });
	try {
		const answer = await until(access.answer, (value) => value !== undefined, root);
		return answer?.ticks.includes("read") === true;
	} finally {
		access.release();
	}
}

/** Session `session`'s entries as `from`'s agents asked for them, read in `root` (the server's) once they may. */
export async function readHistory(
	from: SessionId,
	{ session, conversation = "1", entry, before, limit = 30 }: ReadFrom,
	root: Ctx<PiRoamPrincipal>,
): Promise<Read> {
	if (!(await mayRead(from, session, root)))
		throw forbidden(
			`history: your agents may not read session ${session}. Ask the person for it with ${ELEVATE} ` +
				"(the project it is in, with why), then read it again.",
		);
	const ref = await root.get(AgentConversation, { session, conversation: conversation as never });
	try {
		// The server is given every tick: only a conversation that isn't there leaves it unread.
		const it = withTicks(ref, "read");
		if (it === undefined) throw forbidden(`history: no conversation ${conversation} in session ${session}`);
		let records: Recorded[];
		let more: boolean;
		if (entry !== undefined) {
			const half = Math.ceil(limit / 2);
			const older = await it.entries({ maxEntry: entry as never, order: "descending", limit: half }, root);
			const newer = await it.entries(
				{ minEntry: (entry + 1) as never, order: "ascending", limit: limit - half },
				root,
			);
			records = [...older.items, ...newer.items] as Recorded[];
			more = older.more;
		} else {
			const got = await it.entries(
				{ ...(before === undefined ? {} : { maxEntry: (before - 1) as never }), order: "descending", limit },
				root,
			);
			records = got.items as Recorded[];
			more = got.more;
		}
		// Oldest first, whichever way a page came.
		const all = [...records].sort((a, b) => a.id - b.id).flatMap(saidIn);
		const entries = fitting(all);
		const first = entries[0]?.entry;
		return {
			session,
			conversation,
			entries,
			...(first === undefined ? {} : { first }),
			more: more || entries.length < all.length,
		};
	} finally {
		ref.release();
	}
}
