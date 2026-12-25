// The messages that wait, on a session's worker: changed where they stand in Pi's own queue, each time in one commit, so
// none is ever lost, doubled or half changed, whatever ends meanwhile. Once the agent took one it is out of that queue,
// and nothing here finds it.
import {
	type Context,
	defineFacet,
	epochNow,
	epochPlus,
	forbidden,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	until,
} from "@earendil-works/pi-roam/v1";
import {
	conversationId,
	type ExpandedMention,
	inputChat,
	inputDraft,
	type PlacedMention,
} from "@earendil-works/pi-roam/v1/harness";
import { MENTIONS_MAX } from "@earendil-works/pi-roam/v1/mentions";
import { SAID_MAX, type SendPart } from "@earendil-works/pi-roam/v1/sessions";
import {
	admitBySessionAccess,
	ConversationBusy,
	fitImages,
	type ImageProcessor,
	InboxDoc,
	type InboxState,
	imageLimits,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Expansion } from "@earendil-works/pi-roam/v1/worker/mentions";
import { type Outcome, Waiting } from "./waiting.ts";
import { isOwn, ordered } from "./waiting-line.ts";

/** How long what a message mentions may take to read, as Pi gives a send. */
const EXPAND_MS = 10_000;

export default defineFacet((host) => {
	host.serve(
		Waiting,
		({ conversation }, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const runtime = self.registry(WorkerRuntime);
			const id = conversationId(conversation);
			const open = async (ctx: Context) => {
				const { durable } = (await until(harness, (found) => found !== undefined, ctx))!;
				const found = await durable.conversation(id, ctx);
				if (found === undefined) throw invalid("args", `studio: no conversation ${conversation} here`);
				return { durable, found };
			};
			/** Has `does` at the queue in one commit: what it does and what the agent takes come one after the other. */
			const commit = async <T>(does: (queue: Items) => T, ctx: Context): Promise<T> => {
				const { durable } = await open(ctx);
				return durable.commit(async (tx) => does((await tx.doc(InboxDoc, id)).items), ctx);
			};
			return {
				change: async ({ item, parts }, ctx) => {
					const author = personOf(ctx.principal);
					const { text, mentions } = said(parts);
					const { person } = author;
					const { durable } = await open(ctx);
					// Asked first, as what it mentions may take a while to read. The commit asks again.
					const now = await durable.snapshot(InboxDoc, id, ctx);
					if (own(now?.items ?? [], item, person) === undefined) return "gone";
					const full =
						mentions.length === 0 && !text.startsWith("/")
							? { text, mentions: [] }
							: await (await ctx.get(Expansion, {})).expand(
									{ conversation, text, mentions, deadline: epochPlus(epochNow(), EXPAND_MS) },
									ctx,
								);
					const expanded = await fitted(full.mentions, runtime.value.images);
					return commit((items): Outcome => {
						const found = own(items, item, person);
						if (found === undefined) return "gone";
						// What people had said to each other when it was sent goes with it, as before.
						const heard = inputChat(found.entry);
						const talk = heard === undefined ? undefined : textOf(found.content, 1);
						const chat = heard === undefined || talk === undefined ? undefined : { ...heard, text: talk };
						const { content, entry } = inputDraft(author, full.text, expanded, undefined, chat);
						found.content = content as unknown as typeof found.content;
						found.entry = entry as unknown as NonNullable<typeof found.entry>;
						return "done";
					}, ctx);
				},
				order: async ({ items: wanted }, ctx) => {
					const { person } = personOf(ctx.principal);
					await commit((items) => {
						// Copies: a row of the queue can't stand in two places of it, as it would in between.
						const now = copied(items);
						for (const [at, item] of ordered(now, wanted, person).entries())
							if (item.id !== now[at]?.id) items[at] = item;
					}, ctx);
					return null;
				},
				now: async ({ item }, ctx) => {
					const { person } = personOf(ctx.principal);
					return commit((items): Outcome => {
						const found = own(items, item, person);
						if (found === undefined) return "gone";
						// After what the agent is to have next already.
						const now = copied(items).filter(({ id }) => id !== item);
						const after = now.findLastIndex(({ mode }) => mode === "steer") + 1;
						const next = { ...copied([found])[0], mode: "steer" } as Items[number];
						items.splice(items.indexOf(found), 1);
						items.splice(after, 0, next);
						return "done";
					}, ctx);
				},
				goOn: async (ctx) => {
					const { person } = personOf(ctx.principal);
					const { durable, found } = await open(ctx);
					const now = await durable.snapshot(InboxDoc, id, ctx);
					if (now?.items.some((each) => isOwn(each, person)) !== true) return null;
					try {
						await found.submit({ type: "continue" }, ctx);
					} catch (error) {
						// It goes on already.
						if (!(error instanceof ConversationBusy)) throw error;
					}
					return null;
				},
			};
		},
		{ admit: admitBySessionAccess(Waiting) },
	);
});

type Items = InboxState["items"];
type Input = Exclude<Items[number], { mode: "write" }>;

const copied = (items: Items): Items => JSON.parse(JSON.stringify(items));

/** `person`'s message `item` among `items`, if it still waits. */
function own(items: Readonly<Items>, item: number, person: PersonId): Input | undefined {
	const found = items.find(({ id }) => id === item);
	return found !== undefined && found.mode !== "write" && isOwn(found, person) ? found : undefined;
}

/** Who asks: as whom a message is sent, so nobody changes another's. */
function personOf(caller: PiRoamPrincipal | undefined) {
	if (caller?.kind !== "person") throw forbidden("studio: only the person who sent a message changes it");
	return { kind: "person", person: caller.person, name: caller.name } as const;
}

/** What `parts` say, each mention as `@` and its label, and where the mentions stand: as Pi reads a send. */
function said(parts: readonly SendPart[]): { readonly text: string; readonly mentions: PlacedMention[] } {
	let text = "";
	const mentions: PlacedMention[] = [];
	for (const part of parts) {
		if (typeof part === "string") {
			text += part;
			continue;
		}
		const { type, subject, label } = part;
		const at = text.length;
		text += `@${label}`;
		mentions.push({ type, subject, label, at, end: text.length });
	}
	if (text.trim() === "") throw invalid("args", "studio: a message says something");
	if (text.length > SAID_MAX || mentions.length > MENTIONS_MAX)
		throw invalid("args", "studio: the message is too long");
	return { text, mentions };
}

/** The pictures among what is mentioned, no larger than any model takes: which one answers is not known here. */
async function fitted(mentions: readonly ExpandedMention[], images: ImageProcessor): Promise<ExpandedMention[]> {
	return Promise.all(
		mentions.map(async ({ mention, content }) => {
			if (!content.some(({ type }) => type === "image")) return { mention, content };
			const fit = await fitImages(content, imageLimits(undefined), images);
			if (fit.kind === "unchanged") return { mention, content };
			const notes = fit.notes.length === 0 ? [] : [{ type: "text" as const, text: fit.notes.join(" ") }];
			return { mention, content: [...fit.content, ...notes] as ExpandedMention["content"] };
		}),
	);
}

function textOf(content: Input["content"], at: number): string | undefined {
	const part = typeof content === "string" ? undefined : content[at];
	return part?.type === "text" ? part.text : undefined;
}
