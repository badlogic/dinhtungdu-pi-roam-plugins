// The Lita's shots and profiles, as Lita Bridge (`lita/`) drops them on this Mac. Every few seconds while the plugin runs:
// each new shot becomes a brew of the bag on the bar, with the numbers its next brew was to have and what the machine
// measured (time, volume, the trace), waiting for a taste; the machine's four profiles become the recipes "Lita key 1" to 4.
// A shot's file moves to `shots/done` once it is a brew, so nothing is logged twice and nothing is lost.
import { mkdir, readdir, readFile, rename, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	reportError,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { adviceFor } from "./advice.ts";
import type { Bean, Brew, Recipe } from "./contract.ts";
import { coffeePlugin } from "./plugin.ts";
import { allOf, type Held, Store, saved } from "./store.ts";

/** Where Lita Bridge writes: the same path in `lita/main.swift`. A test gives its own in `COFFEE_LITA_DIR`. */
const bridge = () =>
	process.env.COFFEE_LITA_DIR ?? join(homedir(), "Library", "Application Support", "Coffee Lita Bridge");
const LOOK = 5000;
const RECIPE_NAME = (key: number) => `Lita key ${key}`;

type Shot = {
	at: string;
	source: "live" | "after";
	seconds: number;
	volume: number;
	peakPressure?: number;
	brewTemp?: number;
	points?: number[][];
};
type Stage = { seconds: number; pressure: number; flow: number; wait: number; byFlow: boolean };
type Key = {
	key: number;
	weightMode: boolean;
	variablePressure: boolean;
	totalFlow: number;
	totalWeight: number;
	stages: Stage[];
};

export function serveLita(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, coffeePlugin.id("lita"), (self) => {
		self.onLive(async (ctx) => {
			let looking = false;
			let profiles = 0;
			const timer = setInterval(() => {
				if (looking) return;
				looking = true;
				void look(ctx, profiles)
					.then((seen) => {
						profiles = seen;
					})
					.catch((error: unknown) => reportError("coffee: the Lita's files", error))
					.finally(() => {
						looking = false;
					});
			}, LOOK);
			await untilAborted(ctx).finally(() => clearInterval(timer));
		});
		return {};
	});
}

/** One look; answers when profiles.json was last taken in. */
async function look(ctx: Ctx<PiRoamPrincipal>, profilesSeen: number): Promise<number> {
	const shots = join(bridge(), "shots");
	const files = (await readdir(shots).catch(() => [] as string[])).filter((name) => name.endsWith(".json")).sort();
	const store = (await ctx.get(Store, {})) as unknown as Held;
	if (files.length > 0) await mkdir(join(shots, "done"), { recursive: true });
	for (const name of files) {
		const shot = JSON.parse(await readFile(join(shots, name), "utf8")) as Shot;
		await logShot(store, shot, ctx);
		await rename(join(shots, name), join(shots, "done", name));
	}
	const file = join(bridge(), "profiles.json");
	const changed = await stat(file).then(
		(found) => found.mtimeMs,
		() => 0,
	);
	if (changed > profilesSeen) {
		const { keys } = JSON.parse(await readFile(file, "utf8")) as { keys: Key[] };
		await takeProfiles(store, keys, ctx);
	}
	return Math.max(changed, profilesSeen);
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
			out: plan.out ?? last?.out ?? 0,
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

/** A profile in words: "7 s at 6.1 bar → 3 s at 2.3 bar → 20 s at 1.7 mL/s · to 36 g". */
function describe(key: Key): string {
	const stages = key.stages.map((stage) => {
		const what = stage.byFlow || stage.pressure === 0 ? `${stage.flow} mL/s` : `${stage.pressure} bar`;
		const pause = stage.wait > 0 ? `, wait ${stage.wait} s` : "";
		return stage.seconds > 0 ? `${stage.seconds} s at ${what}${pause}` : what;
	});
	const until = key.weightMode
		? key.totalWeight > 0
			? `to ${key.totalWeight} g`
			: ""
		: key.totalFlow > 0
			? `to ${key.totalFlow} mL`
			: "";
	return [stages.join(" → "), until].filter(Boolean).join(" · ");
}

async function takeProfiles(store: Held, keys: readonly Key[], ctx: Ctx): Promise<void> {
	const recipes = (await allOf(store, "recipe", ctx)) as Recipe[];
	for (const key of keys) {
		const name = RECIPE_NAME(key.key);
		const profile = describe(key);
		const time = key.stages.reduce((total, stage) => total + stage.seconds + stage.wait, 0);
		const mine = recipes.find((recipe) => recipe.name === name);
		if (mine !== undefined && mine.profile === profile) continue;
		await saved(
			store,
			"recipe",
			{
				...(mine === undefined ? {} : { id: mine.id }),
				method: "espresso",
				name,
				profile,
				out: key.weightMode && key.totalWeight > 0 ? key.totalWeight : (mine?.out ?? 0),
				time: time > 0 ? time : (mine?.time ?? 0),
				note: mine?.note || "Read from the machine by Lita Bridge.",
			},
			ctx,
		);
	}
}
