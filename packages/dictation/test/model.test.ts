// How llama.cpp's server is run: started when it is needed, once, found again by the next Pi, started anew where it is
// gone or broken. With a server of the test's own, which says how often it was started.
import assert from "node:assert/strict";
import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { NodeExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { Model } from "../model.ts";

const SERVER = `const { appendFileSync, existsSync } = require("node:fs");
const folder = __dirname;
appendFileSync(folder + "/starts", process.pid + "\\n");
if (existsSync(folder + "/wrong")) { console.error("unknown model architecture"); process.exit(1); }
const since = Date.now();
require("node:http").createServer((request, answer) => {
	const ready = Date.now() - since > 300;
	if (request.url === "/health") return answer.writeHead(ready ? 200 : 503).end();
	const chunks = [];
	request.on("data", (chunk) => chunks.push(chunk)).on("end", () => {
		if (existsSync(folder + "/refuses")) return answer.writeHead(400).end("too long");
		const { messages } = JSON.parse(Buffer.concat(chunks));
		const sound = Buffer.from(messages[1].content[0].input_audio.data, "base64");
		answer.end(JSON.stringify({ choices: [{ message: { content: " Heard " + (sound.length - 44) / 2 + ". " } }] }));
	});
}).listen(process.argv[process.argv.indexOf("--host") + 1]);
`;

async function fresh(t: TestContext) {
	// Short, as a socket's path has to be.
	const folder = await mkdtemp(join(tmpdir(), "dm-"));
	const server = join(folder, "server");
	await writeFile(`${server}.cjs`, SERVER);
	await writeFile(server, `#!/bin/sh\nexec "${process.execPath}" "$0.cjs" "$@"\n`);
	await chmod(server, 0o755);
	const starts = async () =>
		(await readFile(join(folder, "starts"), "utf8").catch(() => "")).split("\n").flatMap((pid) => Number(pid) || []);
	const stop = async () => {
		for (const pid of await starts())
			try {
				process.kill(pid, "SIGKILL");
			} catch {}
	};
	t.after(async () => {
		await stop();
		await rm(folder, { recursive: true, force: true });
	});
	const model = () => new Model(new NodeExecutionEnv({ cwd: folder }), folder);
	return { folder, model, starts, stop, files: { llama: { server, text: "text.gguf", sound: "sound.gguf" } } };
}
const SAMPLES = new Int16Array(8);

it("starts once for all who ask, and the next Pi finds it", async (t) => {
	const { model, files, starts } = await fresh(t);
	const first = model();
	assert.deepEqual(await Promise.all([first.say(files, SAMPLES, context), first.say(files, SAMPLES, context)]), [
		"Heard 8.",
		"Heard 8.",
	]);
	assert.equal(await model().say(files, SAMPLES, context), "Heard 8.");
	assert.equal((await starts()).length, 1);
});

it("starts anew where it was killed, though its socket is still there", async (t) => {
	const { folder, model, files, starts, stop } = await fresh(t);
	const one = model();
	await one.say(files, SAMPLES, context);
	await stop();
	assert.ok((await readdir(folder)).some((name) => name.endsWith(".sock")));
	assert.equal(await one.say(files, SAMPLES, context), "Heard 8.");
	assert.equal((await starts()).length, 2);
});

it("says why it doesn't start, and works once that is put right", async (t) => {
	const { folder, model, files, starts } = await fresh(t);
	await writeFile(join(folder, "wrong"), "");
	const one = model();
	await assert.rejects(one.say(files, SAMPLES, context), /unknown model architecture/);
	await rm(join(folder, "wrong"));
	assert.equal(await one.say(files, SAMPLES, context), "Heard 8.");
	// What it refuses it would refuse again.
	const before = (await starts()).length;
	await writeFile(join(folder, "refuses"), "");
	await assert.rejects(one.say(files, SAMPLES, context), /too long/);
	assert.equal((await starts()).length, before);
});

const BLOOD = `const { appendFileSync } = require("node:fs");
const [model, socket] = process.argv.slice(2);
appendFileSync(__dirname + "/blood-starts", process.pid + "\\n");
if (model === "broken.gguf") { console.error("not a transcribe.cpp model"); process.exit(1); }
require("node:http").createServer((request, answer) => {
	if (request.url === "/health") return answer.end("ok");
	const chunks = [];
	request.on("data", (chunk) => chunks.push(chunk)).on("end", () => answer.end(" Blood " + (Buffer.concat(chunks).length - 44) / 2 + " "));
}).listen(socket);
`;

it("hears with transcribe.blood where it is, and with llama.cpp where it doesn't start", async (t) => {
	const { folder, model, files } = await fresh(t);
	const server = join(folder, "blood");
	await writeFile(`${server}.cjs`, BLOOD);
	await writeFile(server, `#!/bin/sh\nexec "${process.execPath}" "$0.cjs" "$@"\n`);
	await chmod(server, 0o755);
	t.after(async () => {
		const pids = (await readFile(join(folder, "blood-starts"), "utf8").catch(() => "")).split("\n");
		for (const pid of pids.flatMap((line) => Number(line) || []))
			try {
				process.kill(pid, "SIGKILL");
			} catch {}
	});
	assert.equal(await model().say({ ...files, blood: { server, model: "good.gguf" } }, SAMPLES, context), "Blood 8");
	const broken = { ...files, blood: { server, model: "broken.gguf" } };
	assert.equal(await model().say(broken, SAMPLES, context), "Heard 8.");
	await assert.rejects(model().say({ blood: broken.blood }, SAMPLES, context), /not a transcribe.cpp model/);
});
