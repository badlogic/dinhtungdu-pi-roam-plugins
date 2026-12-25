// The programs that hear, on the machine Pi runs on: ffmpeg opens what a browser recorded, whisper.cpp writes down what is
// said in it. Nothing leaves the machine.
import { homedir } from "node:os";
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { RATE, samplesOf, tidy, wavOf } from "./sound.ts";

/** Where programs are, also where Pi was started without a person's shell. */
const PROGRAMS = [...(process.env.PATH ?? "").split(":"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
const MODELS = process.env.DICTATION_MODELS ?? `${homedir()}/.cache/whisper.cpp`;
/** The best the machine has, the first of these; any language, found out from what is said. */
const SPEECH = ["ggml-large-v3-turbo.bin", "ggml-large-v3-turbo-q8_0.bin", "ggml-large-v3-turbo-q5_0.bin"];
/** Finds where somebody speaks: in silence the other makes up words. */
const VOICE = "ggml-silero-v5.1.2.bin";

/** As whisper calls finding it out. */
export const AUTO = "auto";
/** Less sure of a language than this, it is found out again from all that was said. */
const SURE = 0.8;

type Out = { readonly out: string; readonly err: string };

/** Something isn't installed: `missing`, by the name a person installs it by. */
export class SetupError extends Error {
	readonly missing: string;
	constructor(missing: string, message: string) {
		super(message);
		this.missing = missing;
	}
}

type Tools = { readonly ffmpeg: string; readonly whisper: string; readonly speech: string; readonly voice: string };

export class Hearing {
	readonly #env: ExecutionEnv;
	/** One at a time: two would take turns on one processor, and twice the memory. */
	#line: Promise<unknown> = Promise.resolve();

	constructor(env: ExecutionEnv) {
		this.#env = env;
	}

	/** What isn't installed and has to be, if anything. */
	async missing(context: Context): Promise<string | null> {
		return this.#tools(context).then(
			() => null,
			(error) => {
				if (error instanceof SetupError) return error.missing;
				throw error;
			},
		);
	}

	/** The samples of the sound in file `from`, from `seconds` in. A recording still going on ends where it ends. */
	async open(from: string, seconds: number, context: Context): Promise<Int16Array> {
		const { ffmpeg } = await this.#tools(context);
		const to = `${from}.wav`;
		const start = seconds > 0 ? ["-ss", seconds.toFixed(3)] : [];
		await this.#run(
			[ffmpeg, "-nostdin", "-loglevel", "error", "-y", "-i", from, ...start, "-ar", "16000", "-ac", "1", to],
			context,
		);
		const read = await this.#env.readBinaryFile(to, context);
		await this.#env.remove(to, { force: true }, context);
		if (!read.ok) throw read.error;
		return samplesOf(read.value);
	}

	/**
	 * What is said in `samples`, in `tongue` where it is known already: finding it out takes as long as the rest.
	 * `scratch` is a file to lay them in.
	 */
	async write(samples: Int16Array, tongue: string, scratch: string, context: Context): Promise<string> {
		const { out } = await this.#whisper(samples, ["-l", tongue, "-nt", "-np"], scratch, context);
		return tidy(out);
	}

	/** The language spoken in `samples`, as whisper names it, or `auto` where it isn't sure. */
	async tongue(samples: Int16Array, scratch: string, context: Context): Promise<string> {
		const { err } = await this.#whisper(samples, ["-l", "auto", "-dl"], scratch, context);
		const [, tongue, sure] = /auto-detected language: ([a-z]+) \(p = ([\d.]+)\)/.exec(err) ?? [];
		return tongue !== undefined && Number(sure) > SURE ? tongue : AUTO;
	}

	#whisper(samples: Int16Array, how: readonly string[], scratch: string, context: Context): Promise<Out> {
		const turn = this.#line.then(async () => {
			const { whisper, speech, voice } = await this.#tools(context);
			const laid = await this.#env.writeFile(scratch, wavOf(samples), context);
			if (!laid.ok) throw laid.error;
			// It listens to 30 seconds whatever there is: a short one is told to be short, with room to spare.
			const frames = Math.max(768, Math.ceil((samples.length / RATE) * 75));
			const short = frames < 1500 ? ["-ac", String(frames)] : [];
			const said = await this.#run(
				[whisper, "-m", speech, "--vad", "-vm", voice, ...how, ...short, "-f", scratch],
				context,
			);
			await this.#env.remove(scratch, { force: true }, context);
			return said;
		});
		this.#line = turn.catch(() => {});
		return turn;
	}

	async #tools(context: Context): Promise<Tools> {
		const find = async (missing: string, places: readonly string[], names: readonly string[]) => {
			for (const name of names)
				for (const place of places) {
					const found = await this.#env.exists(`${place}/${name}`, context);
					if (place !== "" && found.ok && found.value) return `${place}/${name}`;
				}
			throw new SetupError(missing, `dictation: ${names.at(-1)} isn't in ${places.at(-1)}`);
		};
		return {
			ffmpeg: await find("ffmpeg", PROGRAMS, ["ffmpeg"]),
			whisper: await find("whisper.cpp", PROGRAMS, ["whisper-cli"]),
			speech: await find("whisper.cpp's model", [MODELS], SPEECH),
			voice: await find("whisper.cpp's voice model", [MODELS], [VOICE]),
		};
	}

	async #run(argv: readonly string[], context: Context): Promise<Out> {
		let out = "";
		let err = "";
		const done = await this.#env.exec(
			argv,
			{
				timeout: 10 * 60_000,
				onOutput: (text, _context, { stream }) => {
					if (stream === "stdout") out += text;
					else err += text;
				},
			},
			context,
		);
		if (!done.ok) throw done.error;
		if (done.value.exitCode !== 0) throw new Error(`dictation: ${argv[0]} failed: ${err.slice(-2000)}`);
		return { out, err };
	}
}
