// What to change for the next brew: one change, why, and the next brew's numbers with it. It steers by the extraction
// compass: left of the middle is sour (under-extracted), right is bitter (over), up strong, down weak. Extraction comes
// first, fixed by grind while the time allows, else by ratio, else by heat; strength by the ratio. The step is smaller
// near the middle, and halved when the last cup of the bean was on the other side (the walk overshot). A brew given only
// in words is placed on the compass by its words. The target is the recipe's, or a usual one for the method.
import type { Brew, Recipe } from "./contract.ts";

/** The next brew's numbers, where they change. */
export type Plan = { dose?: number; out?: number; grind?: string; temp?: number };
export type Advice = { readonly change: string; readonly why: string; readonly plan: Plan };

/** Usual targets when the recipe gives none: a 1:2 shot in 25–32 s, a 1:15 pour over in about 3:30. */
const USUAL = {
	espresso: { ratio: 2, time: 28, slack: 4, yieldStep: 3, doseStep: 0.5 },
	pour: { ratio: 15, time: 210, slack: 20, yieldStep: 20, doseStep: 1 },
};

/** Near the middle: keep it. */
const MIDDLE = 0.22;

export const seconds = (time: number) =>
	time >= 90 ? `${Math.floor(time / 60)}:${String(Math.round(time % 60)).padStart(2, "0")}` : `${Math.round(time)} s`;

/** Where a brew landed: its compass point, or its words placed there. `mixed`: sour and bitter at once. */
export function pointOf(brew: Brew): { x: number; y: number; known: boolean; mixed: boolean } {
	if (brew.tasted) return { x: brew.x, y: brew.y, known: true, mixed: false };
	const words = new Set(
		brew.taste
			.toLowerCase()
			.split(/[,;\n]/)
			.map((word) => word.trim()),
	);
	const has = (...any: string[]) => any.some((word) => words.has(word));
	const sour = has("sour", "chua");
	const bitter = has("bitter", "đắng", "harsh", "astringent", "chát", "dry");
	const x = (sour ? -0.6 : 0) + (bitter ? 0.6 : 0);
	const y = (has("strong", "heavy", "đậm") ? 0.5 : 0) + (has("thin", "weak", "watery", "loãng") ? -0.5 : 0);
	const known = sour || bitter || x !== 0 || y !== 0 || has("balanced", "sweet");
	return { x, y, known, mixed: sour && bitter };
}

/** The grind `steps` finer (negative: coarser) when written as a number: "3.3" two steps finer is "3.1". */
function stepped(grind: string, finer: number): string | undefined {
	if (!/^\s*\d+(\.\d+)?\s*$/.test(grind)) return undefined;
	const decimals = grind.split(".")[1]?.length ?? 0;
	const unit = decimals > 0 ? 10 ** -decimals : 1;
	return (Number.parseFloat(grind) - finer * unit).toFixed(decimals);
}

const round = (value: number, step: number) => Math.round(value / step) * step;

/**
 * The change after `brew`. `earlier`: the brews before it, any order; its bean's last tasted one of the same method tells
 * whether the walk crossed the middle.
 */
export function adviceFor(brew: Brew, recipe: Recipe | undefined, earlier: readonly Brew[] = []): Advice {
	const espresso = brew.method === "espresso";
	const usual = USUAL[brew.method];
	const ratio = recipe !== undefined && recipe.dose > 0 && recipe.out > 0 ? recipe.out / recipe.dose : usual.ratio;
	// A recipe without a time has none to be judged by: a long preinfusion runs 45 s on purpose.
	const target = recipe === undefined ? usual.time : recipe.time > 0 ? recipe.time : undefined;
	const ran = brew.time > 0 ? brew.time : undefined;
	const fast = ran !== undefined && target !== undefined && ran < target - usual.slack;
	const slow = ran !== undefined && target !== undefined && ran > target + usual.slack;
	const timeLine =
		ran === undefined
			? ""
			: ` It ran ${seconds(ran)}${target === undefined ? "" : `, the target is ${seconds(target)}`}.`;
	const got = brew.dose > 0 && brew.out > 0 ? brew.out / brew.dose : undefined;
	const { x, y, known, mixed } = pointOf(brew);

	if (mixed)
		return {
			change: espresso ? "Same numbers, better puck prep" : "Same numbers, pour slower and more evenly",
			why: espresso
				? "Sour and bitter at once: water found a channel. Stir (WDT), level and tamp straight."
				: "Sour and bitter at once: parts of the bed were missed. Swirl it flat after each pour.",
			plan: {},
		};
	if (!known) {
		if (fast || slow) {
			const grind = stepped(brew.grind, fast ? 2 : -2);
			return {
				change: `Grind ${grind ?? (fast ? "finer" : "coarser")}`,
				why: `${fast ? "Fast" : "Slow"}.${timeLine} Taste it next time, so the compass can steer.`,
				plan: grind === undefined ? {} : { grind },
			};
		}
		return {
			change: "Taste it, then tap the compass",
			why: "Without a taste there is nothing to steer by. One tap: sour or bitter, weak or strong.",
			plan: {},
		};
	}

	const distance = Math.hypot(x, y);
	if (distance < MIDDLE)
		return {
			change: recipe === undefined ? "Keep it, and save it as a recipe" : "Keep it",
			why: "It landed in the middle. Change one thing at a time from here, and only to chase something you miss.",
			plan: {},
		};

	// The walk: the bean's last tasted cup of this method before this one.
	const before = earlier
		.filter((each) => each.id !== brew.id && each.bean === brew.bean && each.bean !== "")
		.filter((each) => each.method === brew.method && each.at < brew.at && pointOf(each).known)
		.sort((a, b) => b.at - a.at)[0];
	const crossed =
		before !== undefined && Math.abs(pointOf(before).x) > MIDDLE && Math.sign(pointOf(before).x) === -Math.sign(x);

	if (Math.abs(x) >= Math.abs(y)) {
		const under = x < 0;
		const word = under ? "Sour" : "Bitter";
		const meaning = under ? "under-extracted" : "over-extracted";
		// Half way back to the last grind when the walk overshot; else one or two steps by the distance.
		if (crossed && before !== undefined && before.grind !== brew.grind) {
			const a = Number.parseFloat(before.grind);
			const b = Number.parseFloat(brew.grind);
			if (Number.isFinite(a) && Number.isFinite(b)) {
				const decimals = Math.max(before.grind.split(".")[1]?.length ?? 0, brew.grind.split(".")[1]?.length ?? 0);
				const half = ((a + b) / 2).toFixed(decimals);
				if (half !== brew.grind)
					return {
						change: `Grind ${half}, half way back`,
						why: `${word} now, the other side last time at ${before.grind}: the middle is between them.`,
						plan: { grind: half },
					};
			}
		}
		const steps = (Math.abs(x) > 0.55 ? 2 : 1) * (under ? 1 : -1);
		const grind = stepped(brew.grind, steps);
		if (grind !== undefined && ((under && !slow) || (!under && !fast)))
			return {
				change: `Grind ${grind} (${under ? "finer" : "coarser"})`,
				why: `${word}: ${meaning}.${timeLine} ${under ? "Finer slows the water and pulls more." : "Coarser lets it through sooner."}`,
				plan: { grind },
			};
		const more = usual.yieldStep * (Math.abs(x) > 0.55 ? 2 : 1);
		if (got !== undefined && (under ? got <= ratio * 1.05 : got >= ratio * 0.95)) {
			const out = Math.round(brew.out + (under ? more : -more));
			return {
				change: `${under ? "Longer" : "Shorter"}: ${out} g out`,
				why: `${word} at 1:${got.toFixed(1)}. ${under ? "More water pulls more sweetness." : "The end of the brew carries the bitterness."}`,
				plan: { out },
			};
		}
		const temp = brew.temp > 0 ? brew.temp + (under ? 1 : -1) : undefined;
		return {
			change: temp === undefined ? (under ? "Hotter by a degree or two" : "Cooler by a degree or two") : `${temp}°C`,
			why: `${word} with time and ratio on target: heat is what is left to change.`,
			plan: temp === undefined ? {} : { temp },
		};
	}

	// Strength: the ratio, or the dose when the yield is fixed by the recipe.
	const weak = y < 0;
	const more = usual.yieldStep * (Math.abs(y) > 0.55 ? 2 : 1);
	if (brew.out > 0) {
		const out = Math.round(brew.out + (weak ? -more : more));
		return {
			change: `${weak ? "Shorter" : "Longer"}: ${out} g out`,
			why: weak
				? "Weak but balanced: less water makes the same extraction stronger."
				: "Strong but balanced: more water opens it up.",
			plan: { out },
		};
	}
	const dose = brew.dose > 0 ? round(brew.dose + (weak ? usual.doseStep : -usual.doseStep), 0.5) : undefined;
	return {
		change: dose === undefined ? (weak ? "A little more coffee" : "A little less coffee") : `${dose} g in`,
		why: weak ? "Weak but balanced: more coffee, same water." : "Strong but balanced: less coffee, same water.",
		plan: dose === undefined ? {} : { dose },
	};
}
