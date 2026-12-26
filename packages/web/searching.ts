// Who is asked, and in which order. Google comes first where a person left it so and it can be asked; the search without a
// key takes over when it doesn't answer, and says so. A service with a key is asked alone: another one never hears of a
// question that wasn't meant for it.
import type { Checked, Found, SearchFor } from "./engine/question.ts";
import type { Engine } from "./engine.ts";
import { type Google, NoGoogle } from "./google.ts";
import { hostOf } from "./material.ts";
import { KEYLESS, SERVICES, type ServiceId } from "./services.ts";
import { namedBy } from "./summary.ts";
import { searchTrouble } from "./trouble.ts";

export type Narrowed = Omit<SearchFor, "query">;
export type Choice = {
	readonly service: ServiceId;
	readonly key?: string | undefined;
	/** Whether this session may ask Google at all. */
	readonly google: () => Promise<boolean>;
};
export type By = { readonly by: ServiceId; readonly instead?: string };

/** Nobody answered; `message` is for the agent. */
export class NothingSearched extends Error {}

/** Whether a page at `url` is on one of `sites`, and on none that is left out. */
export function isOn(url: string, sites: readonly string[] | undefined): boolean {
	const host = hostOf(url);
	const on = (site: string) => {
		const name = site
			.trim()
			.toLowerCase()
			.replace(/^www\./, "");
		return host === name || host.endsWith(`.${name}`);
	};
	const only = (sites ?? []).filter((site) => !site.startsWith("-"));
	const never = (sites ?? []).flatMap((site) => (site.startsWith("-") ? [site.slice(1)] : []));
	return (only.length === 0 || only.some(on)) && !never.some(on);
}

export class Searching {
	readonly #engine: Engine;
	readonly #google: Google;

	constructor(engine: Engine, google: Google) {
		this.#engine = engine;
		this.#google = google;
	}

	async search(
		query: string,
		narrowed: Narrowed,
		choice: Choice,
		signal?: AbortSignal,
	): Promise<By & { readonly found: readonly Found[] }> {
		return this.#first(
			choice,
			narrowed,
			async () => ({ found: await this.#onGoogle(query, narrowed, signal) }),
			async (service, key) => {
				const answer = await this.#engine.ask({ kind: "search", query, ...narrowed }, service, key, signal);
				if (answer.kind !== "found") throw this.#failed(answer, service);
				return { found: answer.found };
			},
		);
	}

	async check(
		claim: string,
		queries: readonly string[],
		narrowed: Narrowed,
		choice: Choice,
		signal?: AbortSignal,
	): Promise<By & { readonly sources: readonly Checked[] }> {
		return this.#first(
			choice,
			narrowed,
			async () => {
				const each = await Promise.allSettled(queries.map((query) => this.#onGoogle(query, narrowed, signal)));
				const pages = new Map(
					each.flatMap((one) =>
						one.status === "fulfilled" ? one.value.map(({ url, title }) => [url, { url, title }] as const) : [],
					),
				);
				if (pages.size === 0) throw each.find((one) => one.status === "rejected")?.reason;
				// Judged by what the pages say, never by what a search says of them.
				const some = [...pages.values()].slice(0, narrowed.count);
				const answer = await this.#engine.ask({ kind: "passages", claim, pages: some }, KEYLESS, undefined, signal);
				if (answer.kind !== "checked") throw new NoGoogle("the pages it found couldn't be read");
				return { sources: answer.sources };
			},
			async (service, key) => {
				const answer = await this.#engine.ask({ kind: "check", claim, queries, ...narrowed }, service, key, signal);
				if (answer.kind !== "checked") throw this.#failed(answer, service);
				return { sources: answer.sources };
			},
		);
	}

	/** `google` where it comes first and can be asked, else, or when that fails, the service that takes its place. */
	async #first<T>(
		{ service, key, google: may }: Choice,
		{ since }: Narrowed,
		google: () => Promise<T>,
		other: (service: ServiceId, key: string | undefined) => Promise<T>,
	): Promise<By & T> {
		if (service !== "google") return { by: service, ...(await other(service, key)) };
		if (!(await may())) return { by: KEYLESS, ...(await other(KEYLESS, undefined)) };
		let instead: string;
		try {
			// It can't be held to a time, and what it answers doesn't show whether it kept to it.
			if (since !== undefined) throw new NoGoogle("it can't be held to a time");
			return { by: service, ...(await google()) };
		} catch (error) {
			if (!(error instanceof NoGoogle)) throw error;
			instead = `Google wasn't used: ${error.message}.`;
		}
		return { by: KEYLESS, instead, ...(await other(KEYLESS, undefined)) };
	}

	async #onGoogle(query: string, { count, sites }: Narrowed, signal?: AbortSignal): Promise<readonly Found[]> {
		const only = (sites ?? []).filter((site) => !site.startsWith("-")).map((site) => `site:${site}`);
		const never = (sites ?? []).filter((site) => site.startsWith("-")).map((site) => `-site:${site.slice(1)}`);
		const asked = [query, only.join(" OR "), ...never].filter((part) => part !== "").join(" ");
		const rested = await this.#google.search(asked, signal);
		const answer = await this.#engine.ask(
			{ kind: "resolve", urls: rested.map(({ via }) => via) },
			KEYLESS,
			undefined,
			signal,
		);
		const urls = answer.kind === "resolved" ? answer.urls : [];
		// Two of its addresses may lead to one page.
		const pages = new Map<string, Found>();
		for (const [nth, { text }] of rested.entries()) {
			const url = urls[nth];
			if (!url || !isOn(url, sites)) continue;
			const said = [pages.get(url)?.text ?? "", text].filter((part) => part !== "").join(" ");
			pages.set(url, { url, title: namedBy(url), text: said });
		}
		if (pages.size === 0) throw new NoGoogle("it found nothing");
		return [...pages.values()].slice(0, count);
	}

	#failed(answer: { readonly kind: string; readonly why?: string }, service: ServiceId): NothingSearched {
		const { name, key } = SERVICES[service];
		return new NothingSearched(searchTrouble(answer.why ?? "it answered something else", name, key !== undefined));
	}
}
