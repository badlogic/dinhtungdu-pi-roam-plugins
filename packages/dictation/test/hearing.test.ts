// Which model hears, what is missing where none does, and that nothing is left out where the language changes. With a
// model of the test's own: `model.test.ts` has how the real one is run, `real.test.ts` what it hears.
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { NodeExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { Hearing } from "../hearing.ts";
import type { Files } from "../model.ts";
import { RATE } from "../sound.ts";

const LARGE = "cohere-transcribe-2.0-Q8_0.gguf";
const SMALL = "cohere-transcribe-2.0-nano-Q8_0.gguf";
/** A hearing with `models` in its folder, whose model says `say(seconds)`. */
async function hearing(models: readonly string[], say: (seconds: number) => string) {
	const folder = await mkdtemp(join(tmpdir(), "dictation-models-"));
	for (const name of models) await writeFile(join(folder, name), "");
	const asked: { files: Files; seconds: number }[] = [];
	const model = {
		say: async (files: Files, samples: Int16Array) => {
			const seconds = Math.round(samples.length / RATE);
			asked.push({ files, seconds });
			return say(seconds);
		},
	};
	return { asked, folder, hears: new Hearing(new NodeExecutionEnv({ cwd: tmpdir() }), model, folder) };
}
/** `seconds` of a voice, with a breath in the middle. */
function voice(seconds: number): Int16Array {
	const samples = new Int16Array(seconds * RATE).fill(3000);
	const middle = (seconds / 2) * RATE;
	return samples.fill(10, middle - RATE / 4, middle + RATE / 4).fill(10, 0, RATE);
}

it("takes the large model, the small one where that is all there is, and says what is missing", async (t) => {
	const { hears, asked, folder } = await hearing([LARGE, `mmproj-${LARGE}`, SMALL, `mmproj-${SMALL}`], () => "Yes.");
	const missing = await hears.missing(context);
	if (missing === "ffmpeg" || missing === "llama.cpp") return t.skip(`${missing} isn't installed`);
	assert.equal(missing, null);
	assert.equal(await hears.write(voice(1), context), "Yes.");
	assert.equal(asked[0]?.files.llama?.text, join(folder, LARGE));
	assert.equal(asked[0]?.files.llama?.sound, join(folder, `mmproj-${LARGE}`));

	const small = await hearing([SMALL, `mmproj-${SMALL}`], () => "Yes.");
	await small.hears.write(voice(1), context);
	assert.equal(small.asked[0]?.files.llama?.sound, join(small.folder, `mmproj-${SMALL}`));

	for (const models of [[], [LARGE]]) {
		const none = await hearing(models, () => "Yes.");
		assert.equal(await none.hears.missing(context), "Cohere Transcribe");
		await assert.rejects(none.hears.write(voice(1), context), { missing: "Cohere Transcribe" });
	}
});

it("asks nobody what a microphone said that was off", async (t) => {
	const { hears, asked } = await hearing([LARGE, `mmproj-${LARGE}`], () => "Thank you for watching.");
	if ((await hears.missing(context)) !== null) return t.skip("not installed");
	assert.equal(await hears.write(new Int16Array(5 * RATE).fill(2), context), "");
	assert.equal(asked.length, 0);
});

/** `fast` words a second, in one language up to `turn` seconds and in another from there. */
function talk(seconds: number, turn: number, fast: number) {
	const long = RATE / fast;
	const samples = new Int16Array(seconds * RATE).fill(20);
	// Loud enough to be a voice, each word another loudness, quiet for a moment between two, and most so at the turn.
	for (let n = 0; n < seconds * fast; n++) samples.fill(3000 + n * 10, n * long, (n + 1) * long - RATE / 10);
	samples.fill(0, turn * RATE - RATE / 10, turn * RATE);
	const letter = (n: number) => String.fromCharCode(97 + n);
	const all = Array.from(
		{ length: seconds * fast },
		(_, n) => `${n < turn * fast ? "a" : "b"}${letter(n % 26)}${letter(Math.floor(n / 26))}`,
	);
	/** What is heard in `some`: of two languages in more than three seconds only the first, as the real one does. */
	const hear = (some: Int16Array) => {
		const at = new Set<number>();
		for (const each of some) if (each >= 3000) at.add((each - 3000) / 10);
		const heard = [...at].map((n) => all[n] as string);
		return some.length > 3 * RATE ? heard.filter((word) => word[0] === heard[0]?.[0]) : heard;
	};
	return { samples, hear, all: all.join(" ") };
}

it("finds what is left out where the language changes, and says no word twice", async (t) => {
	const all = [LARGE, `mmproj-${LARGE}`];
	const hears = async (seconds: number, turn: number, fast: number, most = 99) => {
		const { samples, hear, all: said } = talk(seconds, turn, fast);
		let asked = 0;
		const folder = await mkdtemp(join(tmpdir(), "dictation-models-"));
		for (const name of all) await writeFile(join(folder, name), "");
		const say = async (_files: Files, some: Int16Array) => {
			// Whatever goes wrong at a second look, the first stands.
			if (++asked > most) throw new Error("the model is gone");
			return hear(some).join(" ");
		};
		const hearing = new Hearing(new NodeExecutionEnv({ cwd: tmpdir() }), { say }, folder);
		if ((await hearing.missing(context)) !== null) return undefined;
		return { text: await hearing.write(samples, context), said, asked };
	};
	for (const [seconds, turn] of [
		[10, 5],
		[10, 4],
		[4, 2],
		[20, 7],
	] as const) {
		const one = await hears(seconds, turn, 4);
		if (one === undefined) return t.skip("not installed");
		assert.equal(one.text, one.said, `${seconds} seconds, turned at ${turn}`);
	}
	// Who speaks slowly is heard as he was, after a look at each piece once.
	const slow = await hears(10, 10, 2);
	assert.deepEqual([slow?.text, slow?.asked], [slow?.said, 6]);
	const broken = await hears(10, 5, 4, 3);
	assert.equal(broken?.text, broken?.said.slice(0, 20 * 4 - 1));
	const fine = await hears(10, 10, 4);
	assert.deepEqual([fine?.text, fine?.asked], [fine?.said, 1], "nobody waits for more than is needed");
});
