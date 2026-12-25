// What one person said in a conversation, out of its view as the page holds it: how a message field that is Pi's own is known
// to have sent something.
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { type ChatData, ChatEntry } from "@earendil-works/pi-roam/v1/sessions";
import type { ConversationView } from "@earendil-works/pi-roam/v1/web";

/** What `person` said in the conversation, to its agent or to the people there, also what still waits for the agent. */
export function wordsBy(view: unknown, person: string): ReadonlySet<string> {
	type Said = { readonly id: number; readonly kind: string; readonly data?: unknown };
	const { entries, docs } = (view ?? {}) as Partial<ConversationView>;
	const queued = (docs?.["pi.inbox"] as { readonly items?: readonly { id: number; entry?: Said }[] } | undefined)
		?.items;
	const by = (entry: Omit<Said, "id"> | undefined) => {
		const author = entry?.kind === ChatEntry.kind ? (entry.data as Partial<ChatData>).author : inputAuthor(entry);
		return author?.kind === "person" && author.person === person;
	};
	return new Set([
		...((entries ?? []) as unknown as readonly Said[]).filter(by).map(({ id }) => `said ${id}`),
		...(queued ?? []).filter(({ entry }) => by(entry)).map(({ id }) => `waits ${id}`),
	]);
}
