// The message that is changed in the field now, by conversation and on this device: a page that loads again finds it
// still being changed, and not a new one.
import { type PageSlotOptions, plugin, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { queuePlugin } from "./plugin.ts";
import type { Written } from "./waiting-words.ts";

/** Which it is, what it said, and what stood in the field before. */
export type Editing = { readonly item: number; readonly said: string; readonly before: Written };
type Kept = { readonly now: Editing | null };

const OPTIONS: PageSlotOptions<Kept> = { initial: { now: null }, stored: { version: 1, parse: keptOf } };
const Edited = plugin(queuePlugin.name).pageSlot("edited", OPTIONS);
/** Where it was kept while the queue was a part of Studio: what was begun then goes on here, once. */
const BeganInStudio = plugin("tung.studio").pageSlot("edited", OPTIONS);

/** The message changed in the conversation `where`, and how to say it is another, or none. */
export function useEditing(where: string): readonly [Editing | null, (now: Editing | null) => void] {
	const [{ now }, set] = usePageSlot(Edited, where);
	const [{ now: began }, setBegan] = usePageSlot(BeganInStudio, where);
	return [
		now ?? began,
		(next) => {
			set({ now: next });
			if (began !== null) setBegan({ now: null });
		},
	];
}

/** What another version stored, or anyone, may be anything. */
export function keptOf(kept: unknown): Kept | undefined {
	const { now } = (kept ?? {}) as { readonly now?: Partial<Editing> | null };
	if (now === null) return { now };
	const { item, said, before } = now ?? {};
	return typeof item === "number" && typeof said === "string" && Array.isArray(before)
		? { now: { item, said, before } }
		: undefined;
}
