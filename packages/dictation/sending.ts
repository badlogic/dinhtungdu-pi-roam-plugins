// What this page has sent and the server hasn't got whole yet: a moment, or as long as there is no connection. It is kept
// on the device as well, without its sound, so a page that is thrown away meanwhile loses nothing that was typed.
import { checkValue, type Host, map, str } from "@earendil-works/pi-roam/v1";
import { plugin, slotOf } from "@earendil-works/pi-roam/v1/web";
import type { Around } from "./field.ts";
import { dictationPlugin } from "./plugin.ts";
import { type Recording, tell } from "./recorder.ts";
import { type Item, Order } from "./route.ts";

/** Until the server's own word of it is here too. */
const HANDED_MS = 400;

/** By the recording, its `Order` as JSON. */
type Orders = Readonly<Record<string, string>>;
const Unsent = plugin(dictationPlugin.name).pageSlot<Orders>("unsent", {
	initial: {},
	stored: { version: 1, schema: map(str()) },
});

let now: readonly Item[] = [];
const listeners = new Set<() => void>();
const change = (next: readonly Item[]) => {
	now = next;
	for (const listener of listeners) listener();
	// A tab that is closed asks first; a phone doesn't, and has it kept.
	if (next.length > 0) addEventListener("beforeunload", stay);
	else removeEventListener("beforeunload", stay);
};
const stay = (event: Event) => event.preventDefault();

export const leaving = {
	read: () => now,
	subscribe: (listener: () => void): (() => void) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
};

/** The last one of each place: the server hears of them as they were said. */
const last = new Map<string, Promise<unknown>>();

type To = Pick<Order, "session" | "conversation" | "whenBusy" | "to">;

/** Leaves `recording` to the server, with what was typed `around` it. `false`: the server won't have it. */
export async function send(host: Host, recording: Recording, to: To, around: Around) {
	const { id, place } = recording;
	const orders = slotOf(host, Unsent);
	change([...now, { id, place, seconds: Math.round(recording.seconds) }]);
	const before = last.get(place) ?? Promise.resolve();
	const done = recording.hand({ ...to, ...around }, before, (order) =>
		orders.set((all) => ({ ...all, [id]: JSON.stringify(order) })),
	);
	last.set(place, done);
	const taken = await done;
	orders.set((all) => without(all, id));
	const gone = () => change(now.filter((each) => each.id !== id));
	if (taken) setTimeout(gone, HANDED_MS);
	else gone();
	return taken;
}

/**
 * Tells the server of what an earlier page couldn't any more: what has all its sound there is sent, the rest comes back.
 * What it won't have, from `place`, is typed again by `put`.
 */
export async function resend(host: Host, place: string, put: (around: Around) => void): Promise<void> {
	const orders = slotOf(host, Unsent);
	for (const [id, text] of Object.entries(orders.read())) {
		if (now.some((each) => each.id === id)) continue;
		const order: unknown = JSON.parse(text);
		// Storage gives what anybody put there.
		if (checkValue(Order, order) === undefined && !(await tell(id, order as Order))) {
			const { session, conversation } = order as Order;
			if (`${session}/${conversation}` !== place) continue;
			put(order as Order);
		}
		orders.set((all) => without(all, id));
	}
}

const without = (all: Orders, id: string): Orders =>
	Object.fromEntries(Object.entries(all).filter(([key]) => key !== id));
