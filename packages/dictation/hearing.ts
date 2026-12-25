// What hears, on the machine Pi runs on: ffmpeg opens what a browser recorded, the model writes down what is said in it.
// Nothing leaves the machine.
import { homedir } from "node:os";
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { type Files, Model } from "./model.ts";
import { cutsOf, RATE, samplesOf, silent, spokenIn, wordsIn } from "./sound.ts";

/** Where programs are, also where Pi was started without a person's shell. */
const PROGRAMS = [...(process.env.PATH ?? "").split(":"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
const MODELS = process.env.DICTATION_MODELS ?? `${homedir()}/.cache/cohere-transcribe`;
/** The best the machine has, the first of these: the large one, or the small one for a machine with less memory. */
const MODEL = ["cohere-transcribe-2.0-Q8_0.gguf", "cohere-transcribe-2.0-nano-Q8_0.gguf"];

/**
 * Where the language changes, the model may leave out all that was said in one of them. Whoever speaks says more words
 * in a second than this, whoever is written down with fewer is heard again in two halves. What came of it on real
 * speech is in the README.
 */
const WORDS_A_SECOND = 2.7;
/** The same for a half, once words were found missing: more may be. */
const WORDS_IN_HALF = 4;
/** Halves are kept where they have so many words more to say: one more may be the same word heard twice. */
const MORE = 2;
/** Halves of halves of halves, and no smaller. */
const HALVES = 3;
/** So many places to cut are tried: the quietest breath may be within a sentence. */
const CUTS = 2;

/** Something isn't installed: `missing`, by the name a person installs it by. */
export class SetupError extends Error {
	readonly missing: string;
	constructor(missing: string, message: string) {
		super(message);
		this.missing = missing;
	}
}

type Tools = Files & { readonly ffmpeg: string };
type Say = (samples: Int16Array) => Promise<string>;

export class Hearing {
	readonly #env: ExecutionEnv;
	readonly #model: Pick<Model, "say">;
	readonly #models: string;

	constructor(env: ExecutionEnv, model: Pick<Model, "say"> = new Model(env), models: string = MODELS) {
		this.#env = env;
		this.#model = model;
		this.#models = models;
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

	/** Has the model in memory by the time somebody waits for it. */
	async warm(context: Context): Promise<void> {
		await this.#model.say(await this.#tools(context), new Int16Array(RATE / 2), context);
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

	/** What is said in up to 30 seconds of `samples`, in whatever language. */
	async write(samples: Int16Array, context: Context): Promise<string> {
		// A microphone that is off has nothing to say, and wakes nobody. The model itself makes nothing out of noise.
		if (silent(samples)) return "";
		const files = await this.#tools(context);
		const say: Say = (some) => this.#model.say(files, some, context);
		return whole(samples, await say(samples), say, HALVES, WORDS_A_SECOND);
	}

	async #tools(context: Context): Promise<Tools> {
		const find = async (missing: string, places: readonly string[], names: readonly string[]) => {
			for (const name of names)
				for (const place of places) {
					const found = await this.#env.exists(`${place}/${name}`, context);
					if (place !== "" && found.ok && found.value) return `${place}/${name}`;
				}
			throw new SetupError(missing, `dictation: ${names[0]} isn't in ${places.at(-1)}`);
		};
		const ffmpeg = await find("ffmpeg", PROGRAMS, ["ffmpeg"]);
		const server = await find("llama.cpp", PROGRAMS, ["llama-server"]);
		const text = await find("Cohere Transcribe", [this.#models], MODEL);
		const sound = await find("Cohere Transcribe", [this.#models], [`mmproj-${text.slice(this.#models.length + 1)}`]);
		return { ffmpeg, server, text, sound };
	}

	async #run(argv: readonly string[], context: Context): Promise<void> {
		let out = "";
		const onOutput = (text: string) => {
			out += text;
		};
		const done = await this.#env.exec(argv, { timeout: 10 * 60_000, onOutput }, context);
		if (!done.ok) throw done.error;
		if (done.value.exitCode !== 0) throw new Error(`dictation: ${argv[0]} failed: ${out.slice(-2000)}`);
	}
}

/** `said` is what was made of `samples`; where words are missing, more is made of its halves. */
async function whole(samples: Int16Array, said: string, say: Say, halves: number, least: number): Promise<string> {
	const seconds = spokenIn(samples);
	const words = wordsIn(said);
	if (halves === 0 || seconds < 1.5 || words / seconds >= least) return said;
	for (const cut of cutsOf(samples, CUTS)) {
		const sides = [samples.subarray(0, cut), samples.subarray(cut)] as const;
		const each = [await say(sides[0]), await say(sides[1])] as const;
		if (wordsIn(each[0]) + wordsIn(each[1]) < words + MORE) continue;
		const first = await whole(sides[0], each[0], say, halves - 1, WORDS_IN_HALF);
		const second = await whole(sides[1], each[1], say, halves - 1, WORDS_IN_HALF);
		return `${first} ${second}`.trim();
	}
	return said;
}
