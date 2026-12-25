// The same with the real Claude, on the sign-in of whoever runs it: skipped unless CLAUDE_AGENT_REAL=1, as it uses their
// plan, some thirty requests of the smallest model.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { crc32, deflateSync } from "node:zlib";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { press, rest, say, shop } from "./pi.ts";

/** A picture of one colour, large enough to be seen. */
function square(red: number, green: number, blue: number): string {
	const size = 64;
	const part = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data]);
		const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
		length.writeUInt32BE(data.length);
		check.writeUInt32BE(crc32(body));
		return Buffer.concat([length, body, check]);
	};
	const head = Buffer.from([0, 0, 0, size, 0, 0, 0, size, 8, 2, 0, 0, 0]);
	const row = Buffer.concat([
		Buffer.from([0]),
		...Array.from({ length: size }, () => Buffer.from([red, green, blue])),
	]);
	const data = deflateSync(Buffer.concat(Array.from({ length: size }, () => row)));
	const start = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	return Buffer.concat([start, part("IHDR", head), part("IDAT", data), part("IEND", Buffer.alloc(0))]).toString(
		"base64",
	);
}

const TEN = `Do this and nothing else: call the bash tool ten times, once per turn, never two at once, with no words in between. Each time run exactly: perl -MTime::HiRes=time -e 'printf "%.3f\\n", time' | tee -a stamps; head -c 3000 long.txt
After the tenth result say only: done.`;

it("works with Claude itself", { skip: process.env.CLAUDE_AGENT_REAL !== "1", timeout: 240_000 }, async () => {
	const { folder, server, by, work } = await shop(square(220, 20, 20));
	const ask = async (words: string) => {
		const answer = await say(server, by, work, words);
		const said: string = answer.answers.at(-1)?.text ?? "";
		console.log(`> ${words.slice(0, 80)}\n${said.slice(-700)}`);
		return said;
	};
	try {
		await say(server, by, work, "Run: perl -e 'print \"a line of words\\n\" x 400' > long.txt");
		assert.match(await ask(TEN), /done/i);
		const stamps = (await readFile(join(folder, "stamps"), "utf8")).trim().split("\n").map(Number);
		console.log(
			"seconds a step",
			(((stamps.at(-1) ?? 0) - (stamps[0] ?? 0)) / (stamps.length - 1)).toFixed(2),
			stamps.length,
		);
		assert.match(
			await ask(
				"Read cart.txt and dot.png, change one apple to two apples in cart.txt, run `cat cart.txt`, and tell me the colour of the picture in one word.",
			),
			/red/i,
		);
		assert.equal(await readFile(join(folder, "cart.txt"), "utf8"), "two apples\n");
		// Stopped in the middle, it goes on with what stands before.
		const long = say(server, by, work, "Write 400 words about apples. Use no tools.");
		await new Promise((resolve) => setTimeout(resolve, 5000));
		await press(server, by, work, "stop");
		await long;
		assert.match(await ask("Which fruit is in cart.txt? One word, no tools."), /apple/i);
		// Long enough to be summed up.
		await ask(`Keep this for later and say only: ok. ${"The shop opens at nine and closes at six. ".repeat(2500)}`);
		await press(server, by, work, "configure");
		await rest(server, work);
		assert.match(await ask("And how many of them? One word, no tools."), /two|2/i);
		assert.deepEqual(server.errors, []);
	} finally {
		await server.close(context);
	}
});
