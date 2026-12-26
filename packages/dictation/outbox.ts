// What is sent as soon as it is written down, by the server alone: the page that asked for it may be gone. Each order lies
// beside its sound on the disk, so a Pi started anew goes on with it. It ends in one of two ways: its message is in the
// conversation, once, or it came back, with why, and nothing of it is lost.
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { checkValue, isChordError, type PersonId, reportError } from "@earendil-works/pi-roam/v1";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { ORDER, type Recordings } from "./recordings.ts";
import { type Item, Order, type Returned, type Why } from "./route.ts";

/** Under what a proxy waits for an answer, and as good as any here. */
const PATIENCE = 20_000;
/** No more sound for so long: the page that had the rest is gone, or without a connection. */
const LATE_MS = 60_000;
/** After a failure that may pass (a worker that doesn't start) it is tried again so much later. */
const AGAIN_MS = [1_000, 4_000, 15_000];

export type By = { readonly person: PersonId; readonly name: string };
/** One message as its person's page would send it. */
export type Message = Pick<Order, "session" | "conversation" | "whenBusy" | "to"> & {
	readonly parts: readonly SendPart[];
	/** The same message twice is taken once. */
	readonly requestId: string;
};
/** As it lies on the disk. */
type Kept = {
	readonly id: string;
	readonly by: By;
	readonly at: number;
	readonly order: Order;
	why?: Why;
	missing?: string;
	/** Who has what was typed around it. */
	taken?: string;
};

const keyOf = (person: string, id: string) => `${person}/${id}`;
const placeOf = ({ session, conversation }: Order) => `${session}/${conversation}`;

export class Outbox {
	readonly #root: string;
	readonly #recordings: Recordings;
	readonly #submit: (by: By, message: Message) => Promise<void>;
	readonly #changed: () => void;
	readonly #late: number;
	readonly #kept = new Map<string, Kept>();
	/** The last one of each conversation: the next waits for it, as they were said. */
	readonly #lines = new Map<string, Promise<void>>();
	/** Past being taken back. */
	readonly #out = new Set<string>();
	/** Whoever waits for something to change about one. */
	readonly #waits = new Map<string, () => void>();
	readonly #read: Promise<void>;
	#closed = false;

	/** `root`: where `recordings` are. `changed` is told whenever `list` says something else. */
	constructor(
		root: string,
		recordings: Recordings,
		submit: (by: By, message: Message) => Promise<void>,
		changed: () => void,
		late: number = LATE_MS,
	) {
		this.#root = root;
		this.#recordings = recordings;
		this.#submit = submit;
		this.#changed = changed;
		this.#late = late;
		this.#read = this.#find().catch((error) => reportError("dictation: what was to be sent", error));
	}

	/** Has `id` sent once it is all here and written down; asked again changes nothing. */
	async take(by: By, id: string, order: Order): Promise<void> {
		await this.#read;
		const key = keyOf(by.person, id);
		if (this.#kept.has(key) || (await this.#recordings.isSent(by.person, id))) return;
		const kept: Kept = { id, by, at: Date.now(), order };
		this.#kept.set(key, kept);
		await this.#recordings.begin(by.person, id, placeOf(order));
		await this.#write(kept);
		this.#changed();
		this.#go(kept);
	}

	/** More of its sound is here. */
	arrived(person: string, id: string): void {
		const kept = this.#kept.get(keyOf(person, id));
		if (kept === undefined) return;
		if (kept.why === "cut" && kept.taken === undefined) {
			// Late, and nobody has done anything about it: it goes on as it was meant to.
			delete kept.why;
			void this.#write(kept).catch(() => {});
			this.#changed();
			this.#go(kept);
		} else this.#wake(kept);
	}

	/** Doesn't send `id` if it wasn't yet, and gives `asker` what was typed around it, unless another has that. */
	async back(person: string, id: string, asker: string | undefined): Promise<Returned> {
		await this.#read;
		const kept = this.#kept.get(keyOf(person, id));
		if (kept === undefined || this.#out.has(keyOf(person, id))) return { order: null };
		if (asker === undefined || (kept.taken !== undefined && kept.taken !== asker)) {
			if (kept.why === undefined) await this.#return(kept, "undone");
			return { order: null };
		}
		kept.taken = asker;
		if (kept.why === undefined) await this.#return(kept, "undone");
		else await this.#write(kept);
		const { parts, words } = kept.order;
		return { order: { parts, words } };
	}

	/** Its words are where they belong, or nobody wants them. */
	async drop(person: string, id: string): Promise<void> {
		await this.#read;
		const kept = this.#kept.get(keyOf(person, id));
		if (kept === undefined) return;
		kept.why ??= "undone";
		this.#kept.delete(keyOf(person, id));
		this.#wake(kept);
		this.#changed();
	}

	/** What `person` has on its way or back, as it was sent. */
	list(person: string): Item[] {
		return [...this.#kept.values()]
			.filter(({ by }) => by.person === person)
			.map(({ id, order, why, missing }) => ({
				id,
				place: placeOf(order),
				seconds: order.seconds,
				...(why === undefined ? {} : { why }),
				...(missing === undefined ? {} : { missing }),
			}));
	}

	/** Begins nothing more: the next one goes on from the disk. */
	close(): void {
		this.#closed = true;
		for (const wake of this.#waits.values()) wake();
	}

	/** What an earlier Pi had begun. */
	async #find(): Promise<void> {
		const found: Kept[] = [];
		for (const person of await readdir(this.#root).catch(() => []))
			for (const id of await readdir(join(this.#root, person)).catch(() => [])) {
				const text = await readFile(join(this.#root, person, id, ORDER), "utf8").catch(() => undefined);
				if (text === undefined || (await this.#recordings.isSent(person, id))) continue;
				const kept = JSON.parse(text) as Kept;
				if (checkValue(Order, kept.order) === undefined) found.push(kept);
			}
		for (const kept of found.sort((a, b) => a.at - b.at)) {
			this.#kept.set(keyOf(kept.by.person, kept.id), kept);
			if (kept.why === undefined) this.#go(kept);
		}
		if (found.length > 0) this.#changed();
	}

	/** After those of its conversation that were sent before it. */
	#go(kept: Kept): void {
		const where = placeOf(kept.order);
		const before = this.#lines.get(where) ?? Promise.resolve();
		const now = before
			.then(() => this.#send(kept))
			.catch(async (error) => {
				reportError("dictation: not sent", error);
				if (!this.#over(kept)) await this.#return(kept, "unsent");
			})
			.catch((error) => reportError("dictation: not sent", error))
			.finally(() => {
				if (this.#lines.get(where) === now) this.#lines.delete(where);
			});
		this.#lines.set(where, now);
	}

	async #send(kept: Kept): Promise<void> {
		const { id, by, order } = kept;
		if (!(await this.#whole(kept))) return this.#over(kept) ? undefined : this.#return(kept, "cut");
		let written = await this.#recordings.finish(by.person, id, PATIENCE);
		while (written.kind === "working" && !this.#over(kept))
			written = await this.#recordings.finish(by.person, id, PATIENCE);
		if (this.#over(kept) || written.kind === "working") return;
		if (written.kind === "failed") {
			if (written.why === "setup") kept.missing = written.missing;
			return this.#return(kept, written.why === "gone" ? "broken" : written.why);
		}
		const { text } = written;
		if (text.trim() === "") return this.#return(kept, "heard");
		const { session, conversation, whenBusy, to, words } = order;
		const parts = order.parts.map((part) => (typeof part === "string" ? part.replaceAll(words, () => text) : part));
		const message = { session, conversation, whenBusy, to, parts, requestId: `dictation:${id}` };
		const key = keyOf(by.person, id);
		this.#out.add(key);
		try {
			for (let tries = 0; ; tries++) {
				try {
					await this.#submit(by, message);
					break;
				} catch (error) {
					// Pi ends: the next one sends it, and it is taken once.
					if (this.#closed) return;
					if (isChordError(error, "forbidden") || isChordError(error, "gone")) {
						this.#out.delete(key);
						return await this.#return(kept, "closed");
					}
					const wait = isChordError(error, "invalid") ? undefined : AGAIN_MS[tries];
					if (wait === undefined) throw error;
					await this.#rest(kept, wait);
					if (this.#closed) return;
				}
			}
			await this.#recordings.sent(by.person, id);
			this.#kept.delete(key);
			this.#changed();
		} finally {
			this.#out.delete(key);
		}
	}

	/** Whether all of its sound is here; `false` once no more has come for long. */
	async #whole(kept: Kept): Promise<boolean> {
		let had = -1;
		let since = Date.now();
		for (;;) {
			// Asked before it is counted: what comes meanwhile isn't missed.
			const more = this.#rest(kept, since + this.#late - Date.now());
			const has = await this.#recordings.pieces(kept.by.person, kept.id);
			if (has > had) since = Date.now();
			had = has;
			const whole = has >= kept.order.pieces;
			if (whole || this.#over(kept) || Date.now() - since >= this.#late) {
				this.#wake(kept);
				return whole && !this.#over(kept);
			}
			await more;
		}
	}

	/** Until something is new about it, `ms` at most. */
	#rest(kept: Kept, ms: number): Promise<void> {
		return new Promise((done) => {
			const timer = setTimeout(() => wake(), ms);
			const wake = () => {
				clearTimeout(timer);
				if (this.#waits.get(kept.id) === wake) this.#waits.delete(kept.id);
				done();
			};
			this.#waits.set(kept.id, wake);
		});
	}

	#wake(kept: Kept): void {
		this.#waits.get(kept.id)?.();
	}

	/** Nothing more is to be done for it here. */
	#over(kept: Kept): boolean {
		return this.#closed || kept.why !== undefined;
	}

	async #return(kept: Kept, why: Why): Promise<void> {
		kept.why = why;
		this.#wake(kept);
		this.#changed();
		await this.#write(kept);
	}

	async #write(kept: Kept): Promise<void> {
		const to = join(this.#root, kept.by.person, kept.id, ORDER);
		const by = `${to}.${crypto.randomUUID()}`;
		try {
			await writeFile(by, JSON.stringify(kept), { mode: 0o600 });
			await rename(by, to);
		} catch (error) {
			// Dropped meanwhile, folder and all.
			if (this.#kept.has(keyOf(kept.by.person, kept.id))) throw error;
		}
	}
}
