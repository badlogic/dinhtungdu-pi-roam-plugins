// The program Pi starts on the machine a session works on. `front` stands in for the run in Pi's own command: when it
// ends, however it ends, the run behind it clears everything away. `hold` is that run, in a group of its own. `say` hands
// one word to it, `sweep` clears away what a crash of all of them left, `able` says what the machine lacks, `static` serves a folder of plain pages.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer as createHttp } from "node:http";
import { connect, createServer, type Socket } from "node:net";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { endAll, processes } from "./processes.ts";
import { type Alive, missingOn, Run } from "./run.ts";
import type { Run as Record_, Spec, Step } from "./shapes.ts";

/** Runs that are kept, and for how long. */
const KEPT = 30;
const KEPT_FOR = 14 * 24 * 60 * 60_000;

type Word = { readonly steps: readonly Step[] } | { readonly stop: true };
const read = async <T>(file: string): Promise<T> => JSON.parse(await readFile(file, "utf8")) as T;
const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function front(kept: string): Promise<void> {
	const child = spawn(
		process.execPath,
		["--disable-warning=ExperimentalWarning", import.meta.filename, "hold", kept],
		{
			stdio: ["pipe", "pipe", "inherit"],
			detached: true,
			cwd: "/",
		},
	);
	child.stdin.on("error", () => undefined);
	child.stdout.pipe(process.stdout);
	// Nobody reads any more: Pi is gone, and with this process the run ends.
	process.stdout.on("error", () => process.exit(1));
	setInterval(() => process.stdout.write("\n"), 2_000);
	child.on("exit", async () => {
		// Ended hard, it could not clear up after itself.
		if (existsSync(join(kept, "alive.json"))) await clear(kept);
		process.exit(0);
	});
}

async function hold(kept: string): Promise<void> {
	const says = (what: object) => process.stdout.write(`${JSON.stringify(what)}\n`);
	process.stdout.on("error", () => undefined);
	const run = await Run.begin(await read<Spec>(join(kept, "spec.json")), homedir());
	const over = async (why: Parameters<Run["end"]>[0], words = "") => {
		const record = await run.end(why, words);
		says({ over: record.over });
		// The answer to whoever asked for the end still leaves.
		setTimeout(() => process.exit(0), 150);
		return record;
	};
	process.stdin
		.on("end", () => void over("lost"))
		.on("error", () => void over("lost"))
		.resume();
	for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.on(signal, () => void over("lost"));
	process.on("uncaughtException", (error) => void over("lost", wordsOf(error)));
	process.on("unhandledRejection", (error) => void over("lost", wordsOf(error)));

	const server = createServer({ allowHalfOpen: true }, (socket: Socket) => {
		let text = "";
		let isThere = true;
		socket
			.on("error", () => undefined)
			.on("close", () => {
				isThere = false;
			});
		socket.setEncoding("utf8").on("data", (more: string) => {
			text += more;
			if (!text.endsWith("\n")) return;
			const word = JSON.parse(text) as Word;
			const answer = "stop" in word ? over("stopped") : run.use(word.steps, () => isThere);
			void answer.then(
				(value) => socket.end(JSON.stringify(value)),
				(error: unknown) => socket.end(JSON.stringify({ error: wordsOf(error) })),
			);
		});
	});
	server.on("error", () => undefined);
	server.listen(run.socket);
	try {
		const { doctor, screen } = await run.start((words) => says({ doing: words }));
		says({ ready: doctor, screen });
		// It may also end by itself, unused.
		void run.over.then(() => over("idle"));
	} catch (error) {
		const why = wordsOf(error);
		await over("failed", why);
		says({ failed: why });
	}
}

/** Hands one word to a run and prints its answer. */
async function say(kept: string, word: string): Promise<void> {
	const { work } = await read<Alive>(join(kept, "alive.json"));
	const socket = connect(join(work, "s"));
	let answer = "";
	socket.setEncoding("utf8").on("data", (text: string) => {
		answer += text;
	});
	socket.on("connect", () => socket.write(`${word}\n`));
	await new Promise<void>((resolve, reject) => {
		socket.on("error", reject);
		socket.on("close", () => resolve());
	});
	if (answer === "") throw new Error("The run ended.");
	process.stdout.write(answer);
}

/** Clears away one run whose own programs can't any more. */
async function clear(kept: string): Promise<void> {
	const { work, holder, known } = await read<Alive>(join(kept, "alive.json"));
	const left = await endAll(work, [...known, holder]);
	if (/\/drive-[^/]+$/.test(work)) await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	const file = join(kept, "record.json");
	const record = await read<Record_>(file);
	await writeFile(
		file,
		JSON.stringify({ ...record, over: record.over ?? { why: "lost", left, at: Date.now() } }, undefined, "\t"),
	);
	if (left === 0) await rm(join(kept, "alive.json"));
}

/** Clears away every run in `root` that nobody holds any more, and those older than anyone looks at. */
async function sweep(root: string): Promise<void> {
	const names = existsSync(root)
		? (await readdir(root)).filter((name) => existsSync(join(root, name, "spec.json")))
		: [];
	const all = await processes();
	const finished: { readonly kept: string; readonly at: number }[] = [];
	for (const name of names) {
		const kept = join(root, name);
		try {
			if (existsSync(join(kept, "alive.json"))) {
				const { holder } = await read<Alive>(join(kept, "alive.json"));
				if (all.some(({ pid, since }) => pid === holder.pid && since === holder.since)) continue;
				await clear(kept);
			}
		} catch {
			// Half written when everything stopped: nothing in it says what to end.
		}
		finished.push({ kept, at: (await stat(join(kept, "spec.json"))).mtimeMs });
	}
	finished.sort((a, b) => b.at - a.at);
	for (const [n, { kept, at }] of finished.entries())
		if (n >= KEPT || Date.now() - at > KEPT_FOR) await rm(kept, { recursive: true, force: true });
}

const TYPES: Readonly<Record<string, string>> = {
	".html": "text/html; charset=utf-8",
	".css": "text/css",
	".js": "text/javascript",
	".mjs": "text/javascript",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".woff2": "font/woff2",
	".wasm": "application/wasm",
	".txt": "text/plain; charset=utf-8",
};

/** Serves the folder it is started in. */
function plainPages(): void {
	createHttp((request, response) => {
		const path = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://here").pathname));
		const at = join(process.cwd(), path.endsWith("/") ? `${path}index.html` : path);
		readFile(at).then(
			(body) =>
				response.writeHead(200, { "content-type": TYPES[extname(at)] ?? "application/octet-stream" }).end(body),
			() => response.writeHead(404, { "content-type": "text/plain" }).end("Not found"),
		);
	}).listen(Number(process.env.PORT), "127.0.0.1");
}

const [what, at = "", word = ""] = process.argv.slice(2);
if (what === "front") await front(at);
else if (what === "hold") await hold(at);
else if (what === "say") await say(at, word);
else if (what === "sweep") await sweep(at);
else if (what === "able") process.stdout.write(JSON.stringify(missingOn(homedir())));
else if (what === "static") plainPages();
