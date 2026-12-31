// What to change for the next brew: one change, and why. Plain rules of extraction, so the page answers at once and an
// agent gets the same answer: sour or thin wants more extraction, bitter or harsh less, sour and bitter together uneven
// extraction. A finer or coarser grind is the first move when the time is off its target; otherwise the ratio, then the
// temperature. The target is the recipe's, or a usual one for the method.
import type { Brew, Recipe } from "./contract.ts";

export type Advice = { readonly change: string; readonly why: string };

/** Usual targets when the recipe gives none: a 1:2 shot in 25–32 s, a 1:16 pour over in about 3:30. */
const USUAL = {
	espresso: { ratio: 2, time: 28, slack: 4 },
	pour: { ratio: 16, time: 210, slack: 20 },
};

const said = (brew: Brew) =>
	new Set(
		brew.taste
			.toLowerCase()
			.split(/[,;\n]/)
			.map((word) => word.trim()),
	);

/** The grind a step finer or coarser, when it is written as a number: "3.3" becomes "3.1". */
function stepped(grind: string, finer: boolean, espresso: boolean): string {
	const value = Number.parseFloat(grind);
	if (!Number.isFinite(value) || !/^\s*\d+(\.\d+)?\s*$/.test(grind)) return finer ? "finer" : "coarser";
	const decimals = grind.split(".")[1]?.length ?? 0;
	const step = decimals > 0 ? (espresso ? 0.2 : 0.5) : espresso ? 1 : 2;
	const next = finer ? value - step : value + step;
	return `${next.toFixed(decimals)} (${finer ? "finer" : "coarser"})`;
}

export const seconds = (time: number) =>
	time >= 90 ? `${Math.floor(time / 60)}:${String(Math.round(time % 60)).padStart(2, "0")}` : `${Math.round(time)} s`;

export function adviceFor(brew: Brew, recipe: Recipe | undefined): Advice {
	const espresso = brew.method === "espresso";
	const usual = USUAL[brew.method];
	const ratio = recipe !== undefined && recipe.dose > 0 && recipe.out > 0 ? recipe.out / recipe.dose : usual.ratio;
	// A recipe without a time has none to be judged by: a long preinfusion runs 45 s on purpose.
	const target = recipe === undefined ? usual.time : recipe.time > 0 ? recipe.time : undefined;
	const slack = usual.slack;
	const taste = said(brew);
	const sour = taste.has("sour") || taste.has("chua");
	const thin = taste.has("thin") || taste.has("watery") || taste.has("loãng");
	const bitter = taste.has("bitter") || taste.has("đắng");
	const harsh = taste.has("harsh") || taste.has("astringent") || taste.has("chát") || taste.has("dry");
	const strong = taste.has("strong") || taste.has("heavy") || taste.has("đậm");
	const good = brew.rating >= 4 || taste.has("balanced") || (taste.has("sweet") && !sour && !bitter && !harsh);
	const ran = brew.time > 0 ? brew.time : undefined;
	const fast = ran !== undefined && target !== undefined && ran < target - slack;
	const slow = ran !== undefined && target !== undefined && ran > target + slack;
	const got = brew.dose > 0 && brew.out > 0 ? brew.out / brew.dose : undefined;
	const timeLine =
		ran === undefined
			? ""
			: ` It ran ${seconds(ran)}${target === undefined ? "" : `; the target is ${seconds(target)}`}.`;
	const finer = stepped(brew.grind, true, espresso);
	const coarser = stepped(brew.grind, false, espresso);
	const more = Math.round(brew.dose * (espresso ? 0.25 : 1)) || (espresso ? 4 : 20);

	if (sour && (bitter || harsh))
		return {
			change: espresso
				? "Same grind, better puck prep: stir (WDT), level, tamp straight"
				: "Same grind, pour slower and more evenly, swirl the bed flat",
			why: "Sour and bitter together means some coffee over-extracted while the rest under-extracted: water found a channel.",
		};
	if (sour || thin) {
		if (fast || (!slow && brew.grind !== ""))
			return {
				change: `Grind ${finer}`,
				why: `${sour ? "Sour" : "Thin"} means under-extracted.${timeLine} Finer slows the water and pulls more.`,
			};
		if (got !== undefined && got < ratio)
			return {
				change: `Longer: ${Math.round(brew.out + more)} g out`,
				why: `${sour ? "Sour" : "Thin"} and a short ratio (1:${got.toFixed(1)}); more water extracts more sweetness.`,
			};
		return {
			change: `Hotter: ${brew.temp > 0 ? `${brew.temp + 1}°C` : "one or two degrees more"}`,
			why: "Under-extracted, while time and ratio are on target. More heat pulls more of the sugars that balance the acids.",
		};
	}
	if (bitter || harsh) {
		if (slow || (!fast && brew.grind !== ""))
			return {
				change: `Grind ${coarser}`,
				why: `${bitter ? "Bitter" : "Harsh"} means over-extracted.${timeLine} Coarser lets the water through sooner.`,
			};
		if (got !== undefined && got > ratio)
			return {
				change: `Shorter: ${Math.round(brew.out - more)} g out`,
				why: `${bitter ? "Bitter" : "Harsh"} with a long ratio (1:${got.toFixed(1)}); the last of the brew carries the bitterness.`,
			};
		return {
			change: `Cooler: ${brew.temp > 0 ? `${brew.temp - 1}°C` : "one or two degrees less"}`,
			why: "Over-extracted, while time and ratio are on target. Less heat pulls fewer bitter compounds.",
		};
	}
	if (strong && got !== undefined)
		return {
			change: `Longer: ${Math.round(brew.out + more)} g out`,
			why: `Strong but not bitter: more water at 1:${((brew.out + more) / brew.dose).toFixed(1)} opens it up.`,
		};
	if (good)
		return {
			change: recipe === undefined ? "Keep it, and save it as this bean's recipe" : "Keep it",
			why: "It tasted good. Change one thing at a time from here, and only to chase something you miss.",
		};
	if (fast) return { change: `Grind ${finer}`, why: `Fast.${timeLine}` };
	if (slow) return { change: `Grind ${coarser}`, why: `Slow.${timeLine}` };
	return {
		change: "Taste it, then say how it was",
		why: "Without a taste there is nothing to steer by. Sour, bitter, thin or balanced is enough.",
	};
}
