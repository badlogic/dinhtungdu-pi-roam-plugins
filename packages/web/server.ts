// The web on the server: which tools are on, which service searches with which key, and the questions themselves. A
// session's worker only passes on what its agent asks: the key and the engine stay here.
import { randomUUID } from "node:crypto";
import { pluginFile } from "@earendil-works/chord/plugins";
import {
	arr,
	BACKGROUND_CONTEXT,
	type Ctx,
	defineFacet,
	forbidden,
	invalid,
	obj,
	type PiRoamPrincipal,
	reportError,
	type SessionId,
	str,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { wayTo } from "./address.ts";
import { type Part, ServiceName, SWITCHES, Switch, WebKind } from "./contract.ts";
import { Engine } from "./engine.ts";
import { Google } from "./google.ts";
import { Kept, type KeptPage, serveKept } from "./kept.ts";
import { material, NOTE, SUMMARY_NOTE, titled } from "./material.ts";
import { messages } from "./messages.ts";
import { partOf, placesOf } from "./pages.ts";
import { webPlugin } from "./plugin.ts";
import { type Choice, NothingSearched, Searching } from "./searching.ts";
import { FIRST, KEYLESS, SERVICE_IDS, SERVICES, type ServiceId } from "./services.ts";
import { pageTrouble } from "./trouble.ts";
import { ownersAlone } from "./whose.ts";

/** What a search says of one page, at most. */
const WORDS = 1500;
const PASSAGE = 600;
/** How often it is looked at whether Google can be asked. */
const LOOKED = 10 * 60_000;
const rest = (ms: number) => new Promise<false>((resolve) => setTimeout(() => resolve(false), ms).unref());

const Settings = webPlugin.thingValue(WebKind, "settings", {
	version: 1,
	/** `keys`: under which token Pi's vault has each service's. */
	schema: obj({ disabled: arr(Switch), service: ServiceName, keys: arr(obj({ service: ServiceName, token: str() })) }),
	empty: { disabled: [], service: FIRST, keys: [] },
});

const inOrder = (off: readonly Switch[]): Switch[] =>
	([...SWITCHES, "manage"] as const).filter((name) => off.includes(name));

/** Only an agent asks, and what it opened is its session's. */
function sessionOf(ctx: Ctx<PiRoamPrincipal>): SessionId {
	const asker = ctx.principal as PiRoamPrincipal | undefined;
	if (asker?.kind !== "worker") throw forbidden("web: only a session's agents ask");
	return asker.session;
}

const part = (page: KeptPage, from: number): Part => {
	const { text, next } = partOf(page.text, from);
	return {
		...{ page: page.id, note: NOTE, title: page.title, url: page.url, length: page.text.length },
		text: material(page.url, text),
		...(next === undefined ? {} : { next }),
	};
};

export default defineFacet((host) => {
	const engine = new Engine(pluginFile("."));
	const google = new Google();
	const searching = new Searching(engine, google);
	serveKept(host);
	thingServer(host, WebKind, {
		values: [Settings],
		implement: ({ thing, self }) => {
			const settings = Settings.at(self, thing);
			const secrets = self.get(Secrets, {});
			const kept = self.get(Kept, {});
			const runtime = self.registry(ServerRuntime);
			const googles = self.writable(false);
			// Looked at while anybody has this open or works with it, so no search waits for it.
			self.onLive(async (ctx) => {
				const ended = untilAborted(ctx).then(
					() => true,
					() => true,
				);
				do {
					const there = await google.isThere();
					if (there !== googles.value) googles.set(there);
				} while (!(await Promise.race([ended, rest(LOOKED)])));
			});

			const drop = async (token: string | undefined, ctx: Ctx<PiRoamPrincipal>) => {
				if (token === undefined) return;
				await secrets
					.remove({ thing, token }, ctx)
					.catch((error: unknown) => reportError("web: an old key stays for now", error));
			};
			const tokenOf = (service: ServiceId) =>
				settings.value.value.keys.find((one) => one.service === service)?.token;

			/** Who is asked in `session`, with the key where one is needed, for as long as `use` runs. */
			const choosing = async <T>(
				session: SessionId,
				ctx: Ctx<PiRoamPrincipal>,
				use: (choice: Choice) => Promise<T>,
			): Promise<T> => {
				const { service } = settings.value.value;
				const may = async () =>
					(await google.isThere()) &&
					(await runtime.value.host.root((server) => ownersAlone(session, server), BACKGROUND_CONTEXT));
				const saying = async (choice: Choice) => {
					try {
						return await use(choice);
					} catch (error) {
						throw error instanceof NothingSearched ? invalid("args", error.message) : error;
					}
				};
				if (SERVICES[service].key === undefined) return saying({ service, google: may });
				const token = tokenOf(service);
				if (token === undefined)
					throw invalid("args", "web: the search service has no key", { message: messages.message("noKey") });
				return withSecret(
					secrets,
					{ thing, token },
					(bytes) => saying({ service, key: new TextDecoder().decode(bytes), google: may }),
					ctx,
				);
			};

			return {
				disabled: () => self.derive([settings.value], ([{ disabled }]) => inOrder(disabled)),
				service: () => self.derive([settings.value], ([{ service }]) => service),
				keys: () =>
					self.derive([settings.value], ([{ keys }]) =>
						SERVICE_IDS.filter((id) => keys.some(({ service }) => service === id)),
					),
				switchTool: async ({ tool, on }, ctx) => {
					let written: Switch[] = [];
					await settings.update((now) => {
						written = inOrder(on ? now.disabled.filter((name) => name !== tool) : [...now.disabled, tool]);
						return { ...now, disabled: written };
					}, ctx);
					return written;
				},
				choose: async ({ service }, ctx) => {
					await settings.update((now) => {
						if (SERVICES[service].key !== undefined && !now.keys.some((one) => one.service === service))
							throw invalid("args", "web: no key for this service", { message: messages.message("noKey") });
						return { ...now, service };
					}, ctx);
					return null;
				},
				keep: async ({ service, key }, ctx) => {
					const value = new TextEncoder().encode(key.trim());
					if (SERVICES[service].key === undefined || value.length === 0)
						throw invalid("args", "web: no key to keep", { message: messages.message("noKey") });
					const token = await secrets.put({ thing, value }, ctx);
					value.fill(0);
					let before: string | undefined;
					try {
						await settings.update((now) => {
							before = now.keys.find((one) => one.service === service)?.token;
							const others = now.keys.filter((one) => one.service !== service);
							return { ...now, service, keys: [...others, { service, token }] };
						}, ctx);
					} catch (error) {
						await drop(token, ctx);
						throw error;
					}
					await drop(before, ctx);
					return null;
				},
				forget: async ({ service }, ctx) => {
					let before: string | undefined;
					await settings.update((now) => {
						before = now.keys.find((one) => one.service === service)?.token;
						return {
							...now,
							service: now.service === service ? FIRST : now.service,
							keys: now.keys.filter((one) => one.service !== service),
						};
					}, ctx);
					await drop(before, ctx);
					return null;
				},
				google: () => self.derive([googles], ([there]) => there),
				search: async ({ query, count = 5, since, sites }, ctx) => {
					const { by, instead, found } = await choosing(sessionOf(ctx), ctx, (choice) =>
						searching.search(query, { count, since, sites }, choice, ctx.abortSignal),
					);
					const results = found.slice(0, count).map(({ title, url, text }) => ({
						title: titled(title, url),
						url,
						text: text === "" ? "" : material(url, text.slice(0, WORDS)),
					}));
					return {
						by: SERVICES[by].name,
						...(instead === undefined ? {} : { instead }),
						note: by === "google" ? SUMMARY_NOTE : NOTE,
						words: by === "google" ? ("summary" as const) : ("pages" as const),
						results,
					};
				},
				check: async ({ claim, queries, count = 5, since, sites }, ctx) => {
					const asked = queries === undefined || queries.length === 0 ? [claim] : queries;
					const { by, instead, sources } = await choosing(sessionOf(ctx), ctx, (choice) =>
						searching.check(claim, asked, { count, since, sites }, choice, ctx.abortSignal),
					);
					return {
						by: SERVICES[by].name,
						...(instead === undefined ? {} : { instead }),
						note: NOTE,
						sources: sources.slice(0, count * asked.length).map(({ title, url, passages, unread }) => ({
							title: titled(title, url),
							url,
							passages: passages.map((passage) => material(url, passage.slice(0, PASSAGE))),
							...(unread === undefined ? {} : { unread: pageTrouble(unread, url) }),
						})),
					};
				},
				open: async ({ url, raw = false }, ctx) => {
					const session = sessionOf(ctx);
					const way = wayTo(url);
					if ("refused" in way) throw invalid("args", way.refused);
					// A page is read by this machine: no service hears of it.
					const answer = await engine.ask(
						{ kind: "open", url: way.url, raw },
						KEYLESS,
						undefined,
						ctx.abortSignal,
					);
					if (answer.kind !== "page")
						throw invalid("args", pageTrouble(answer.kind === "failed" ? answer.why : "", url));
					const { text } = answer.page;
					const page: KeptPage = {
						...{ session, id: randomUUID().slice(0, 8), at: Date.now(), url: url.trim(), text },
						title: titled(answer.page.title, url),
					};
					await kept.put(page, ctx);
					return part(page, 0);
				},
				readOn: async ({ page: id, from = 0, find }, ctx) => {
					const session = sessionOf(ctx);
					const page = await kept.one({ session, id }, ctx);
					if (page === null)
						throw invalid(
							"args",
							"This page isn't kept any more, or this session never opened it. Open its address again.",
						);
					if (find === undefined) {
						if (from >= page.text.length && from > 0)
							throw invalid("args", `The page ends at ${page.text.length}.`);
						return part(page, from);
					}
					const { text, places } = placesOf(page.text, find);
					return { ...part(page, page.text.length), text: material(page.url, text), places };
				},
			};
		},
		making: async ({ thing, input }, ctx) => {
			await Settings.start(thing, { disabled: inOrder(input.disabled), service: FIRST, keys: [] }, ctx);
		},
	});
});
