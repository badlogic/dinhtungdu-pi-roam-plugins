// The model that writes down what is said: Cohere Transcribe 2, run by our small transcribe.blood server (`transcribe/`)
// where it is built, else by llama.cpp's server. Either listens on a file only this machine's user reaches, never on the
// network, and lets go of its memory when nobody has spoken for a while; the next word starts it again. It isn't Pi's
// child: a Pi started anew finds it and goes on.
import { createHash } from "node:crypto";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as rest } from "node:timers/promises";
import { BACKGROUND_CONTEXT, type Context, reportError } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { wavOf } from "./sound.ts";

/** Nobody spoke for so long: 2.2 GB are the Mac's again, and the next one waits a moment. */
const IDLE_S = 10 * 60;
/** From a cold disk on a busy machine. */
const START_MS = 2 * 60_000;
const ANSWER_MS = 5 * 60_000;
/** "Um" and words begun twice are left out, and the language is found out, also where it changes. */
const HOW = "<|clean|><|unklang|>";

/** llama.cpp's server with the model and its sound part. */
export type Llama = { readonly server: string; readonly text: string; readonly sound: string };
/** `bin/pi-transcribe` with a transcribe.cpp GGUF. */
export type Blood = { readonly server: string; readonly model: string };
/** What can run the model: transcribe.blood first, llama.cpp where that isn't there or doesn't start. */
export type Files = { readonly blood?: Blood; readonly llama?: Llama };
type Answer = { readonly status: number; readonly body: string };
type Engine = {
	readonly name: string;
	readonly socket: string;
	readonly argv: readonly string[];
	readonly write: (socket: string, wav: Buffer) => Promise<string>;
};

/** The server didn't take it, and wouldn't after a new start. */
class Refused extends Error {}

export class Model {
	readonly #env: ExecutionEnv;
	readonly #folder: string;
	readonly #starting = new Map<string, Promise<string>>();
	/** transcribe.blood failed even after a new start: llama.cpp hears until Pi starts anew. */
	#bloodFailed = false;

	/** `folder`: where the server's socket lies; its path has to stay under 104 letters. */
	constructor(env: ExecutionEnv, folder: string = tmpdir()) {
		this.#env = env;
		this.#folder = folder;
	}

	/** The words in up to 30 seconds of `samples`. A server that is gone or broken is started anew, once. */
	async say(files: Files, samples: Int16Array, context: Context): Promise<string> {
		const wav = Buffer.from(wavOf(samples));
		const llama = files.llama && this.#llama(files.llama);
		if (files.blood && !this.#bloodFailed)
			try {
				return await this.#say(this.#blood(files.blood), wav, context);
			} catch (error) {
				if (error instanceof Refused || !llama) throw error;
				this.#bloodFailed = true;
				reportError("dictation: transcribe.blood failed, llama.cpp hears instead", error, BACKGROUND_CONTEXT);
			}
		if (!llama) throw new Error("dictation: no server to run the model");
		return this.#say(llama, wav, context);
	}

	async #say(engine: Engine, wav: Buffer, context: Context): Promise<string> {
		try {
			return await engine.write(await this.#up(engine, context), wav);
		} catch (error) {
			if (error instanceof Refused) throw error;
			await this.#end(engine, context);
			return engine.write(await this.#up(engine, context), wav);
		}
	}

	/** One start for all who ask meanwhile. */
	#up(engine: Engine, context: Context): Promise<string> {
		let starting = this.#starting.get(engine.socket);
		if (starting === undefined) {
			starting = this.#start(engine, context).finally(() => this.#starting.delete(engine.socket));
			this.#starting.set(engine.socket, starting);
		}
		return starting;
	}

	async #start({ name, socket, argv }: Engine, context: Context): Promise<string> {
		const log = `${socket}.log`;
		let pid: number | undefined;
		if ((await health(socket)) === undefined) {
			// One that was killed leaves its socket, and the next can't listen there.
			await this.#env.remove(socket, { force: true }, context);
			let out = "";
			const begun = await this.#env.exec(
				["/bin/sh", "-c", '"$@" >"$0" 2>&1 </dev/null & echo $!', log, ...argv],
				{
					onOutput: (text) => {
						out += text;
					},
				},
				context,
			);
			if (!begun.ok) throw begun.error;
			pid = Number(out);
		}
		for (const until = Date.now() + START_MS; Date.now() < until; await rest(100)) {
			if ((await health(socket)) === 200) return socket;
			if (pid !== undefined && !lives(pid)) break;
		}
		const said = await this.#env.readTextFile(log, context);
		throw new Error(`dictation: ${name} didn't start: ${said.ok ? said.value.slice(-2000) : ""}`);
	}

	async #end({ socket }: Engine, context: Context): Promise<void> {
		// Its socket is on its command line and on no other program's.
		await this.#env.exec(["/usr/bin/pkill", "-9", "-f", socket], undefined, context);
	}

	/** Another model or another way to run it is another server. */
	#socket(command: readonly string[]): string {
		const name = createHash("sha256").update(command.join("\n")).digest("hex").slice(0, 8);
		return join(this.#folder, `pi-dictation-${name}.sock`);
	}

	#blood({ server, model }: Blood): Engine {
		const socket = this.#socket([server, model, `${IDLE_S}`]);
		const write = async (at: string, wav: Buffer) => {
			const { status, body } = await ask(at, "/transcribe", wav, "audio/wav");
			refused(status, body);
			return body.replaceAll(/\s+/g, " ").trim();
		};
		return { name: "transcribe.blood", socket, argv: [server, model, socket, `${IDLE_S}`], write };
	}

	#llama({ server, text, sound }: Llama): Engine {
		const how = ["-m", text, "--mmproj", sound, "-np", "1", "--cache-ram", "0", "--sleep-idle-seconds", `${IDLE_S}`];
		const all = [server, ...how, "--offline", "--no-ui", "-lv", "1"];
		const socket = this.#socket(all);
		const write = async (at: string, wav: Buffer) => {
			const body = JSON.stringify({
				messages: [
					{ role: "system", content: HOW },
					{
						role: "user",
						content: [{ type: "input_audio", input_audio: { data: wav.toString("base64"), format: "wav" } }],
					},
				],
				temperature: 0,
				max_tokens: 1000,
			});
			const { status, body: said } = await ask(at, "/v1/chat/completions", Buffer.from(body), "application/json");
			refused(status, said);
			const { choices } = JSON.parse(said) as { choices: readonly { message: { content: string | null } }[] };
			return (choices[0]?.message.content ?? "").replaceAll(/\s+/g, " ").trim();
		};
		return { name: "llama.cpp", socket, argv: [...all, "--host", socket], write };
	}
}

function refused(status: number, said: string): void {
	if (status >= 400 && status < 500) throw new Refused(`dictation: the model refused: ${said.slice(0, 500)}`);
	if (status !== 200) throw new Error(`dictation: the model failed: ${said.slice(0, 500)}`);
}

const health = (socket: string): Promise<number | undefined> =>
	ask(socket, "/health").then(
		({ status }) => status,
		() => undefined,
	);

function lives(pid: number): boolean {
	try {
		return process.kill(pid, 0);
	} catch {
		return false;
	}
}

function ask(socketPath: string, path: string, body?: Buffer, type?: string): Promise<Answer> {
	return new Promise((done, fail) => {
		const headers = body === undefined ? {} : { "content-type": type, "content-length": body.length };
		const method = body === undefined ? "GET" : "POST";
		const signal = AbortSignal.timeout(body === undefined ? 5000 : ANSWER_MS);
		const asked = request({ socketPath, path, method, headers, signal }, (answer) => {
			const chunks: Buffer[] = [];
			answer.on("data", (chunk: Buffer) => chunks.push(chunk));
			answer.on("error", fail);
			answer.on("end", () => done({ status: answer.statusCode ?? 0, body: Buffer.concat(chunks).toString() }));
		});
		asked.on("error", fail);
		asked.end(body);
	});
}
