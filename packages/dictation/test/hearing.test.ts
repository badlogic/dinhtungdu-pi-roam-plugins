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
const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");

it("takes the large model, the small one where that is all there is, and says what is missing", async (t) => {
	const { hears, asked, folder } = await hearing([LARGE, `mmproj-${LARGE}`, SMALL, `mmproj-${SMALL}`], () => "Yes.");
	const missing = await hears.missing(context);
	if (missing === "ffmpeg" || missing === "llama.cpp") return t.skip(`${missing} isn't installed`);
	assert.equal(missing, null);
	assert.equal(await hears.write(voice(1), context), "Yes.");
	assert.equal(asked[0]?.files.text, join(folder, LARGE));
	assert.equal(asked[0]?.files.sound, join(folder, `mmproj-${LARGE}`));

	const small = await hearing([SMALL, `mmproj-${SMALL}`], () => "Yes.");
	await small.hears.write(voice(1), context);
	assert.equal(small.asked[0]?.files.sound, join(small.folder, `mmproj-${SMALL}`));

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

it("hears again in halves where words are missing, and keeps what says more", async (t) => {
	const all = [LARGE, `mmproj-${LARGE}`];
	// The whole of ten seconds loses one of two languages; each half has all of its own.
	const lost = await hearing(all, (seconds) => words(seconds > 6 ? 12 : 20));
	if ((await lost.hears.missing(context)) !== null) return t.skip("not installed");
	assert.equal(await lost.hears.write(voice(10), context), words(40));
	assert.deepEqual(
		lost.asked.map(({ seconds }) => seconds),
		[10, 5, 5],
	);
	// Who speaks slowly is heard as he was.
	const slow = await hearing(all, (seconds) => words(seconds));
	assert.equal(await slow.hears.write(voice(10), context), words(10));
	assert.equal(slow.asked.length, 5, "in two places");
	const fine = await hearing(all, () => words(30));
	assert.equal(await fine.hears.write(voice(10), context), words(30));
	assert.equal(fine.asked.length, 1, "nobody waits for more than is needed");
});
