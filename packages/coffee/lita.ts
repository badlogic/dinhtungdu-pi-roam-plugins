// The Lita, through Lita Bridge (`lita/`) on this Mac: its files taken in, and Coffee's requests left for it.
//
// Taken in, a few times a second while the plugin runs: the running shot (`live.json`) and the machine's state
// (`status.json`) into the record `lita/now`, which the page follows live; each command's answer (`results/`). Every few
// seconds: each new shot (`shots/`) becomes a brew of the bag on the bar, with the numbers the Bar offered and what the
// machine measured (and the scale weighed), waiting for a taste; the profile on the machine's button becomes "Lita button".
//
// Left for it: commands (`commands/`: start, stop, write) and `hold.json`, which keeps it connected while a Brew screen is
// open. Only the server writes them, for a person's request: no agent reaches `shot` or `sendProfile` (server.ts).
import { watch } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	reportError,
	untilAborted,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { adviceFor } from "./advice.ts";
import type { Bean, Brew, LitaNow, Recipe } from "./contract.ts";
import { describe, lengthOf, type Machine } from "./machine.ts";
import { coffeePlugin } from "./plugin.ts";
import { allOf, type Held, Store, saved } from "./store.ts";

/** Where Lita Bridge works: the same path in `lita/main.swift`. A test gives its own in `COFFEE_LITA_DIR`. */
const bridge = () =>
	process.env.COFFEE_LITA_DIR ?? join(homedir(), "Library", "Application Support", "Coffee Lita Bridge");
/** How often the live files are looked at, and every how many looks the shots and profiles. */
const LOOK = 400;
const SLOW = 12;
/** The machine's slots: 1 the working profile a started shot runs, 2 the one on its own button (`lita/main.swift`). */
export const WORKING = 1;
export const BUTTON = 2;
const BUTTON_NAME = "Lita button";
/** A machine brew shorter than this, never tasted, is a flush or a start let go, not a shot (Lita Bridge skips them too). */
const SHORTEST = 5;
const NOW = "now";

type Shot = {
	at: string;
	source: "live" | "after";
	seconds: number;
	volume: number;
	peakPressure?: number;
	brewTemp?: number;
	points?: number[][];
	/** Grams in the cup at the end, from the scale; -1 or absent without one. */
	weight?: number;
};

/** A request for Lita Bridge. It drops one older than 15 seconds. */
export async function command(
	kind: "start" | "stop" | "write" | "tare",
	extra: { key?: number; profile?: Machine } = {},
): Promise<string> {
	const id = uuidv7();
	await mkdir(join(bridge(), "commands"), { recursive: true });
	const file = join(bridge(), "commands", `${id}.json`);
	await writeFile(`${file}.part`, JSON.stringify({ id, at: Date.now(), kind, ...extra }));
	await rename(`${file}.part`, file);
	return id;
}

/** Keeps Lita Bridge connected for the next 25 seconds. */
export async function hold(): Promise<void> {
	await mkdir(bridge(), { recursive: true });
	await writeFile(join(bridge(), "hold.json"), JSON.stringify({ until: Date.now() + 25_000 }));
}

export function serveLita(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, coffeePlugin.id("lita"), (self) => {
		self.onLive(async (ctx) => {
			let looking = false;
			let again = false;
			let turn = 0;
			const seen = { live: 0, status: 0, scale: 0, profiles: 0 };
			const run = (slow: boolean) => {
				// A look asked for while one runs runs right after it: a change is never waited on for a whole turn.
				if (looking) {
					again = true;
					return;
				}
				looking = true;
				void look(ctx, seen, slow)
					.catch((error: unknown) => reportError("coffee: the Lita's files", error))
					.finally(() => {
						looking = false;
						if (again) {
							again = false;
							run(false);
						}
					});
			};
			// The live files are taken the moment they change (macOS says so); the timer catches what a notice missed, and
			// takes the shots and profiles every few seconds.
			await mkdir(bridge(), { recursive: true });
			const watcher = watch(bridge(), (_event, name) => {
				// Lita Bridge writes through a temporary file: either name announces the change.
				if (name !== null && /^(live|scale|status)\.json/.test(name)) run(false);
			});
			watcher.on("error", () => undefined);
			const timer = setInterval(() => {
				turn++;
				run(turn % SLOW === 0);
			}, LOOK);
			await untilAborted(ctx).finally(() => {
				clearInterval(timer);
				watcher.close();
			});
		});
		return {};
	});
}

const changedAt = (file: string) =>
	stat(file).then(
		(found) => found.mtimeMs,
		() => 0,
	);
const json = async <T>(file: string): Promise<T | undefined> => {
	try {
		return JSON.parse(await readFile(file, "utf8")) as T;
	} catch {
		return undefined;
	}
};

async function look(
	ctx: Ctx<PiRoamPrincipal>,
	seen: { live: number; status: number; scale: number; profiles: number },
	slow: boolean,
): Promise<void> {
	const store = (await ctx.get(Store, {})) as unknown as Held;
	const change: Partial<LitaNow> = {};
	const live = await changedAt(join(bridge(), "live.json"));
	if (live > seen.live) {
		seen.live = live;
		const now = await json<{ active?: boolean; started?: number; points?: number[][]; last?: string }>(
			join(bridge(), "live.json"),
		);
		if (now !== undefined) {
			change.active = now.active === true;
			change.started = now.started ?? 0;
			change.points = now.points ?? [];
			if (now.last !== undefined) change.last = now.last;
		}
	}
	const status = await changedAt(join(bridge(), "status.json"));
	if (status > seen.status) {
		seen.status = status;
		const now = await json<{ at?: number; brewTemp?: number; steamTemp?: number }>(join(bridge(), "status.json"));
		if (now !== undefined)
			Object.assign(change, { seen: now.at ?? 0, brewTemp: now.brewTemp ?? 0, steamTemp: now.steamTemp ?? 0 });
	}
	// The scale on its own: it weighs with the Lita off too.
	const scale = await changedAt(join(bridge(), "scale.json"));
	if (scale > seen.scale) {
		seen.scale = scale;
		const now = await json<{ at?: number; name?: string; weight?: number }>(join(bridge(), "scale.json"));
		if (now !== undefined)
			Object.assign(change, { scale: now.name ?? "", weight: now.weight ?? -1, scaleAt: now.at ?? 0 });
	}
	for (const name of (await readdir(join(bridge(), "results")).catch(() => [] as string[])).filter((each) =>
		each.endsWith(".json"),
	)) {
		const answer = await json<{ ok?: boolean; message?: string; at?: number }>(join(bridge(), "results", name));
		await rm(join(bridge(), "results", name), { force: true });
		if (answer !== undefined)
			Object.assign(change, {
				result: answer.message ?? "",
				resultOk: answer.ok === true,
				resultAt: answer.at ?? Date.now(),
			});
	}
	if (Object.keys(change).length > 0) {
		await saved(store, "lita", { id: NOW, ...change }, ctx);
	}
	if (!slow) return;
	await takeShots(store, ctx);
	await dropFlushes(store, ctx);
	const profiles = await changedAt(join(bridge(), "profiles.json"));
	if (profiles > seen.profiles) {
		seen.profiles = profiles;
		const found = await json<{ keys: Machine[] }>(join(bridge(), "profiles.json"));
		if (found !== undefined) await takeProfiles(store, found.keys, ctx);
	}
}

/** Drops the machine's brews too short to be shots that nobody tasted: flushes, starts let go at once. */
async function dropFlushes(store: Held, ctx: Ctx): Promise<void> {
	for (const brew of (await allOf(store, "brew", ctx)) as Brew[])
		if (brew.source === "lita" && !brew.tasted && brew.rating === 0 && brew.time < SHORTEST)
			await store.drop({ part: "brew", id: brew.id }, ctx);
}

async function takeShots(store: Held, ctx: Ctx): Promise<void> {
	const shots = join(bridge(), "shots");
	const files = (await readdir(shots).catch(() => [] as string[])).filter((name) => name.endsWith(".json")).sort();
	if (files.length > 0) await mkdir(join(shots, "done"), { recursive: true });
	for (const name of files) {
		const shot = await json<Shot>(join(shots, name));
		if (shot !== undefined && shot.seconds >= SHORTEST && shot.volume >= SHORTEST) await logShot(store, shot, ctx);
		await rename(join(shots, name), join(shots, "done", name));
	}
}

/** The bag on the bar: the last one brewed while it is on the shelf, else the newest there (as the Bar has it). */
function onTheBar(beans: readonly Bean[], brews: readonly Brew[]): Bean | undefined {
	const open = beans.filter((bean) => !bean.finished);
	const last = brews.find((brew) => open.some((bean) => bean.id === brew.bean));
	return open.find((bean) => bean.id === last?.bean) ?? open[0];
}

async function logShot(store: Held, shot: Shot, ctx: Ctx): Promise<void> {
	const beans = (await allOf(store, "bean", ctx)) as Bean[];
	const brews = ((await allOf(store, "brew", ctx)) as Brew[]).sort((a, b) => b.at - a.at);
	const recipes = (await allOf(store, "recipe", ctx)) as Recipe[];
	const bean = onTheBar(beans, brews);
	// The numbers the Bar offered for this shot: the last espresso of the bag, changed as its advice asked.
	const last =
		brews.find((brew) => brew.method === "espresso" && brew.bean === (bean?.id ?? "")) ??
		brews.find((brew) => brew.method === "espresso");
	const plan =
		last === undefined
			? {}
			: adviceFor(
					last,
					recipes.find((each) => each.id === last.recipe),
					brews,
				).plan;
	const at = Date.parse(shot.at);
	await saved(
		store,
		"brew",
		{
			at: Number.isFinite(at) ? at : Date.now(),
			method: "espresso",
			bean: bean?.id ?? "",
			recipe: last?.recipe ?? "",
			dose: plan.dose ?? last?.dose ?? 0,
			// Weighed, the yield is what the scale saw; else the plan's.
			out: shot.weight !== undefined && shot.weight > 0 ? shot.weight : (plan.out ?? last?.out ?? 0),
			grind: plan.grind ?? last?.grind ?? "",
			profile: last?.profile ?? "",
			temp: Math.round(shot.brewTemp ?? 0) || (plan.temp ?? last?.temp ?? 0),
			time: Math.round(shot.seconds * 10) / 10,
			volume: shot.volume,
			trace: shot.points === undefined || shot.points.length === 0 ? "" : JSON.stringify(shot.points),
			source: "lita",
		},
		ctx,
	);
}

async function takeProfiles(store: Held, keys: readonly Machine[], ctx: Ctx): Promise<void> {
	const recipes = (await allOf(store, "recipe", ctx)) as Recipe[];
	// Only the button's profile becomes a recipe: the working slot holds whatever was started last.
	for (const key of keys.filter((each) => each.key === BUTTON)) {
		const name = BUTTON_NAME;
		const machine = JSON.stringify(key);
		// Before it was known which slot is the button's, this was "Lita key 2".
		const mine =
			recipes.find((recipe) => recipe.name === name) ?? recipes.find((recipe) => recipe.name === "Lita key 2");
		if (mine !== undefined && mine.machine === machine && mine.name === name) continue;
		const time = lengthOf(key);
		await saved(
			store,
			"recipe",
			{
				...(mine === undefined ? {} : { id: mine.id }),
				method: "espresso",
				name,
				profile: describe(key),
				machine,
				out: key.weightMode && key.totalWeight > 0 ? key.totalWeight : (mine?.out ?? 0),
				time: time > 0 ? time : (mine?.time ?? 0),
				note: mine?.note || "Read from the machine by Lita Bridge.",
			},
			ctx,
		);
	}
}
