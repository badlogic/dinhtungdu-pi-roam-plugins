// The film of a run: the browser's own pictures as they came, waiting cut short, a dot where a finger went, and small
// enough to send: H.264 in an mp4, which any phone plays. It needs ffmpeg on the machine.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { SIZES, type Touch } from "./page.ts";

export const NO_FILM =
	"There is no ffmpeg on this machine, so there is no film, only a picture for each step. `brew install ffmpeg` or the system's own package puts it there; ask the person first.";

/** How long a picture that doesn't change is shown (s), and the longest film. */
const STILL = 0.9;
const LAST = 1.6;
const LONGEST = 75;
/** More pictures than any film shows. */
const MOST = 4_000;

/** Its program: in the PATH, or where Homebrew and systems put it. */
export const ffmpegOn = (path: string): string | undefined =>
	[...path.split(":"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"]
		.map((folder) => join(folder, "ffmpeg"))
		.find((file) => existsSync(file));

type Frame = { readonly file: string; readonly at: number /** Its width and height. */; readonly size: string };

/** When each picture is shown and for how long (s), and what a moment of the run is in the film. */
export function timed(frames: readonly Pick<Frame, "file" | "at">[]): {
	readonly shown: readonly { readonly file: string; readonly for: number }[];
	readonly moment: (at: number) => number;
} {
	const spans = frames.map(({ at }, n) => {
		const next = frames[n + 1]?.at;
		return next === undefined ? LAST : Math.min(STILL, Math.max(0.02, (next - at) / 1_000));
	});
	const whole = spans.reduce((sum, one) => sum + one, 0);
	const pace = Math.min(1, LONGEST / whole);
	let passed = 0;
	const begins = spans.map((span) => {
		const from = passed;
		passed += span * pace;
		return from;
	});
	return {
		shown: frames.map(({ file }, n) => ({ file, for: (spans[n] ?? 0) * pace })),
		moment: (at) => {
			const n = Math.max(
				0,
				frames.findLastIndex((frame) => frame.at <= at),
			);
			const into = Math.max(0, (at - (frames[n]?.at ?? at)) / 1_000);
			return (begins[n] ?? 0) + Math.min(into, spans[n] ?? 0) * pace;
		},
	};
}

/** A JPEG's size, out of its own header. */
function sizeOf(picture: Buffer): string {
	for (let at = 2; at + 9 < picture.length; at += 2 + picture.readUInt16BE(at + 2)) {
		const kind = picture[at + 1] ?? 0;
		if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind))
			return `${picture.readUInt16BE(at + 7)}x${picture.readUInt16BE(at + 5)}`;
	}
	return "";
}

const DOT = 44;
/** A see-through round spot, as a picture. */
function dot(): Buffer {
	const rows = Buffer.alloc(DOT * (DOT * 4 + 1));
	for (let y = 0; y < DOT; y++)
		for (let x = 0; x < DOT; x++) {
			const far = Math.hypot(x + 0.5 - DOT / 2, y + 0.5 - DOT / 2);
			const at = y * (DOT * 4 + 1) + 1 + x * 4;
			const edge = far > DOT / 2 - 4;
			rows.set(edge ? [255, 255, 255, 235] : [40, 110, 255, 120], at);
			if (far > DOT / 2) rows[at + 3] = 0;
		}
	const chunk = (name: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(name), data]);
		const out = Buffer.alloc(body.length + 8);
		out.writeUInt32BE(data.length, 0);
		body.copy(out, 4);
		out.writeUInt32BE(crcOf(body), body.length + 4);
		return out;
	};
	const head = Buffer.alloc(13);
	head.writeUInt32BE(DOT, 0);
	head.writeUInt32BE(DOT, 4);
	head.set([8, 6, 0, 0, 0], 8);
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", head),
		chunk("IDAT", deflateSync(rows)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}
function crcOf(bytes: Buffer): number {
	let crc = ~0;
	for (const byte of bytes) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
	}
	return ~crc >>> 0;
}

export class Film {
	readonly #folder: string;
	readonly #ffmpeg: string | undefined;
	#frames: Frame[] = [];
	#count = 0;
	#writing: Promise<unknown> = Promise.resolve();

	constructor(folder: string, ffmpeg: string | undefined) {
		this.#folder = folder;
		this.#ffmpeg = ffmpeg;
	}

	/** Takes one picture. */
	readonly add = (picture: Buffer, at: number): void => {
		if (this.#ffmpeg === undefined || this.#frames.length >= MOST) return;
		const file = join(this.#folder, `${this.#count++}.jpg`);
		this.#frames.push({ file, at, size: sizeOf(picture) });
		this.#writing = this.#writing
			.then(() => mkdir(this.#folder, { recursive: true }))
			.then(() => writeFile(file, picture))
			.catch(() => undefined);
	};

	/** Leaves out all until now: the empty page before anything was there. */
	begins(): void {
		this.#frames = [];
	}

	/** Makes the film; its path, or `""` where there is none. */
	async made(to: string, touches: readonly Touch[], begun: (pid: number | undefined) => void): Promise<string> {
		await this.#writing;
		if (this.#ffmpeg === undefined || this.#frames.length === 0) return "";
		const { shown, moment } = timed(this.#frames);
		// Each stretch of one size is an input of its own: ffmpeg begins its filters anew, and loses pictures, where the
		// size changes within one.
		const lists: string[] = [];
		let last = "";
		for (const [n, one] of shown.entries()) {
			const size = this.#frames[n]?.size ?? "";
			if (n === 0 || size !== last) lists.push("");
			last = size;
			const isEnd = this.#frames[n + 1]?.size !== size;
			// The last is named twice, or its time is not counted.
			lists[lists.length - 1] +=
				`file '${one.file}'\nduration ${one.for.toFixed(3)}\n${isEnd ? `file '${one.file}'\n` : ""}`;
		}
		const inputs = await Promise.all(
			lists.map(async (list, n) => {
				const file = join(this.#folder, `frames-${n}.txt`);
				await writeFile(file, list);
				return ["-f", "concat", "-safe", "0", "-i", file];
			}),
		);
		const spot = join(this.#folder, "dot.png");
		await writeFile(spot, dot());
		const wide = touches.length === 0 ? undefined : touches.some(({ size }) => size === "desktop");
		const both = new Set(this.#sizes);
		const [width, height] = both.has("desktop") || wide === true ? [1280, 860] : [540, 1168];
		// Where a press lies in the film, a phone's page standing in the middle of a desktop's.
		const placed = touches.slice(-80).map(({ x, y, at, size }) => {
			const page = SIZES[size];
			const scale = Math.min(width / page.width, height / page.height);
			const from = Math.max(0, moment(at) - 0.12);
			return {
				from,
				x: Math.round((width - page.width * scale) / 2 + x * scale - DOT / 2),
				y: Math.round((height - page.height * scale) / 2 + y * scale - DOT / 2),
			};
		});
		const along = (axis: "x" | "y") =>
			[
				"-200",
				...placed.map(
					// One at a time: where two follow each other closely, the first ends with the second.
					(one, n) => {
						const until = Math.min(one.from + 0.6, (placed[n + 1]?.from ?? Number.POSITIVE_INFINITY) - 0.01);
						return `between(t,${one.from.toFixed(3)},${until.toFixed(3)})*${one[axis] + 200}`;
					},
				),
			].join("+");
		const filter = [
			...lists.map((list, n) => {
				const whole = [...list.matchAll(/^duration (\S+)$/gm)].reduce((sum, [, one]) => sum + Number(one), 0);
				return `[${n}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease:out_range=tv,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=0x15171a,setsar=1,fps=20,trim=duration=${whole.toFixed(3)},setpts=PTS-STARTPTS[v${n}]`;
			}),
			`${lists.map((_, n) => `[v${n}]`).join("")}concat=n=${lists.length}[v]`,
			`[v][${lists.length}:v]overlay=x='${along("x")}':y='${along("y")}':shortest=1,format=yuv420p,setparams=range=tv`,
		].join(";");
		await mkdir(dirname(to), { recursive: true });
		const isMade = await new Promise<boolean>((resolve) => {
			const child = execFile(
				"nice",
				[
					"-n",
					"5",
					this.#ffmpeg as string,
					"-y",
					"-v",
					"error",
					...inputs.flat(),
					"-loop",
					"1",
					"-framerate",
					"20",
					"-i",
					spot,
					"-filter_complex",
					filter,
					"-c:v",
					"libx264",
					"-preset",
					"veryfast",
					"-crf",
					"29",
					"-movflags",
					"+faststart",
					"-an",
					to,
				],
				{ timeout: 90_000 },
				(error) => resolve(error === null),
			);
			begun(child.pid);
		});
		return isMade ? to : "";
	}

	/** The sizes the pages were seen in. */
	readonly #sizes: ("phone" | "desktop")[] = [];
	sees(size: "phone" | "desktop"): void {
		this.#sizes.push(size);
	}
}
