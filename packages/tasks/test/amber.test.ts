// The amber of what waits on the person can be read on the tint it stands on, in light and in dark.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";

const parts = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const light = (colour: readonly number[]) => {
	const [r = 0, g = 0, b = 0] = colour.map((each) => {
		const part = each / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** A window's ground, light and dark, as light and as dark as Pi's and Studio's are at most. */
const GROUNDS = [parts("#ffffff"), parts("#1f1f1f")];

it("keeps amber words readable on their own tint", async () => {
	for (const file of ["work", "decision"]) {
		const css = await readFile(new URL(`../${file}.module.css`, import.meta.url), "utf8");
		const colours = [...css.matchAll(/--tung-needs: light-dark\((#\w{6}), (#\w{6})\)/g)];
		assert.ok(colours.length > 0);
		for (const [, day = "", night = ""] of colours)
			for (const [at, colour] of [parts(day), parts(night)].entries()) {
				const ground = colour.map((each, part) => each * 0.11 + (GROUNDS[at]?.[part] ?? 0) * 0.89);
				const [low = 0, high = 0] = [light(colour), light(ground)].sort((a, b) => a - b);
				const contrast = (high + 0.05) / (low + 0.05);
				assert.ok(contrast >= 4.5, `${contrast.toFixed(2)} to 1 in ${file}`);
			}
	}
});
