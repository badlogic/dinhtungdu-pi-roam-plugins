// The one place that writes Pi's own queue (Durable's inbox of a conversation), as Pi has no call to change, move or
// hurry a message in it. Each change is one commit, so none is ever lost, doubled or half changed, whatever ends
// meanwhile. Once the agent took one it is out of the queue, and nothing here finds it.
import type { Context, PersonId } from "@earendil-works/pi-roam/v1";
import { inputChat, inputDraft } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, type Harness, InboxDoc, type InboxState } from "@earendil-works/pi-roam/v1/worker";
import type { AsSent, Author } from "./as-sent.ts";
import type { Outcome } from "./waiting.ts";
import { isOwn, ordered } from "./waiting-line.ts";

type Items = InboxState["items"];
type Input = Exclude<Items[number], { mode: "write" }>;

/** The queue of the conversation `id`. Everything is for `person`'s own messages: another's is as good as gone. */
export function inboxOf(durable: Harness, id: ConversationId) {
	/** Has `does` at the queue in one commit: what it does and what the agent takes come one after the other. */
	const commit = <T>(does: (items: Items) => T, ctx: Context): Promise<T> =>
		durable.commit(async (tx) => does((await tx.doc(InboxDoc, id)).items), ctx);
	const read = async (ctx: Context): Promise<Readonly<Items>> =>
		(await durable.snapshot(InboxDoc, id, ctx))?.items ?? [];
	return {
		/** Whether `item` waits; without one, whether any does. */
		waits: async (person: PersonId, item: number | undefined, ctx: Context): Promise<boolean> => {
			const items = await read(ctx);
			return item === undefined ? items.some((each) => isOwn(each, person)) : own(items, item, person) !== undefined;
		},
		/** Has `item` be what `author` would have sent with `next` in it. */
		change: (item: number, author: Author, next: AsSent, ctx: Context) =>
			commit((items): Outcome => {
				const found = own(items, item, author.person);
				if (found === undefined) return "gone";
				// What people had said to each other when it was sent goes with it, as before.
				const heard = inputChat(found.entry);
				const talk = heard === undefined ? undefined : textOf(found.content, 1);
				const chat = heard === undefined || talk === undefined ? undefined : { ...heard, text: talk };
				const { content, entry } = inputDraft(author, next.text, next.mentions, undefined, chat);
				found.content = content as unknown as typeof found.content;
				found.entry = entry as unknown as NonNullable<typeof found.entry>;
				return "done";
			}, ctx),
		/** Puts those named in `wanted` into that order, in the places they have together. */
		order: (wanted: readonly number[], person: PersonId, ctx: Context) =>
			commit((items) => {
				// Copies: a row of the queue can't stand in two places of it, as it would in between.
				const now = copied(items);
				for (const [at, item] of ordered(now, wanted, person).entries())
					if (item.id !== now[at]?.id) items[at] = item;
			}, ctx),
		/** Has the agent get `item` in the middle of its work, after what it is to have next already. */
		hurry: (item: number, person: PersonId, ctx: Context) =>
			commit((items): Outcome => {
				const found = own(items, item, person);
				if (found === undefined) return "gone";
				const now = copied(items).filter(({ id }) => id !== item);
				const after = now.findLastIndex(({ mode }) => mode === "steer") + 1;
				const next = { ...copied([found])[0], mode: "steer" } as Items[number];
				items.splice(items.indexOf(found), 1);
				items.splice(after, 0, next);
				return "done";
			}, ctx),
	};
}

const copied = (items: Items): Items => JSON.parse(JSON.stringify(items));

/** `person`'s message `item` among `items`, if it still waits. */
function own(items: Readonly<Items>, item: number, person: PersonId): Input | undefined {
	const found = items.find(({ id }) => id === item);
	return found !== undefined && found.mode !== "write" && isOwn(found, person) ? found : undefined;
}

function textOf(content: Input["content"], at: number): string | undefined {
	const part = typeof content === "string" ? undefined : content[at];
	return part?.type === "text" ? part.text : undefined;
}
