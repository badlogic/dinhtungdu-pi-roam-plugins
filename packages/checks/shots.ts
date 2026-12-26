// Takes pictures and films onto a shelf, a folder where they are kept: small, a film silent and playable on a phone. The
// files they come from stay as they are. It runs on a session's worker, as Pi's own image processor is there, and works on
// the machine the session works on.
// The same file in packages/tasks, packages/checks: a plugin's build takes nothing from a folder beside it. Change both; each
// package's `test/apart.test.ts` holds them to each other.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";

/** A picture where it is kept, and its size in pixels: the page keeps its room before it is there. */
export type Shot = { readonly path: string; readonly width: number; readonly height: number };
export type On = {
	readonly env: ExecutionEnv;
	readonly images: WorkerRuntime["images"];
	/** The shelf. */
	readonly folder: string;
};
/** Each answers `undefined` for a file that can't be shown: then nothing is kept, and it is said why. */
export type Taker = {
	picture(path: string): Promise<Shot | undefined>;
	film(path: string): Promise<string | undefined>;
};

/** A phone's screen at three times its size, or a desktop's; half a megabyte at most, as base64. */
const LIMITS = { maxWidth: 1600, maxHeight: 2600, maxBytes: 500_000 };
/** What is read of a picture or a video at all (bytes), and what a video may be in the end. */
const PICTURE_READ = 20_000_000;
const VIDEO_READ = 300_000_000;
const VIDEO_KEPT = 6_000_000;
/** The longest a video is (s): what goes on after that is cut off. */
export const VIDEO_LASTS = 20;

/** What providers take as it is: anything else is made one of these. */
const PLAIN: Readonly<Record<string, string>> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
const OTHER = new Set(["webp", "gif", "bmp"]);
const FILMS = new Set(["mp4", "m4v", "webm", "mov"]);
/** What a phone plays without being made anew. */
const PLAYS = new Set(["mp4", "webm"]);

/** One way to write colours, and said so: else a page's white comes out brighter in the video than beside it. */
const COLOURS = "out_range=tv:out_color_matrix=bt709";
const SAID = "-color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709";
/** Where Homebrew and the like put it, too: Pi may have been started without a person's own `PATH`. */
const FILM = `PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
command -v ffmpeg >/dev/null || exit 127
exec ffmpeg -nostdin -loglevel error -y -i "$1" -t ${VIDEO_LASTS} -an -vf "scale='min(1280,iw)':-2:${COLOURS},fps=30,format=yuv420p" \
-c:v libx264 -preset medium -crf 27 ${SAID} -movflags +faststart "$2"`;

class Unusable extends Error {}

/** Whether `path` is a file `take` made on the shelf `shelf` of `place`'s own folder of a machine's uploads. */
export function isOnShelf(path: string, place: string, shelf: string): boolean {
	const parts = path.split(/[/\\]/);
	const name = parts.at(-1) ?? "";
	return (
		parts.at(-2) === shelf && parts.at(-3) === place && !parts.includes("..") && /^[0-9a-f-]+\.[a-z0-9]+$/.test(name)
	);
}

/** Has `how` take what it needs. Everything it took is on the shelf then, or, with something `wrong`, nothing. */
export async function take<T>(
	{ env, images, folder }: On,
	how: (take: Taker) => Promise<T>,
	context: Context,
): Promise<{ readonly taken: T; readonly wrong: readonly [] } | { readonly wrong: readonly string[] }> {
	const written: string[] = [];
	const wrong: string[] = [];
	const place = async (extension: string) => {
		const path = await env.joinPath([folder, `${crypto.randomUUID().slice(-12)}.${extension}`], context);
		if (!path.ok) throw new Unusable(path.error.message);
		written.push(path.value);
		return path.value;
	};
	const write = async (extension: string, bytes: Uint8Array) => {
		const path = await place(extension);
		const done = await env.writeFile(path, bytes, context);
		if (!done.ok) throw new Unusable(`it couldn't be kept: ${done.error.message}`);
		return path;
	};
	const read = async (path: string, most: number) => {
		const info = await env.fileInfo(path, context);
		if (!info.ok || info.value.kind !== "file") throw new Unusable("there is no such file");
		if (info.value.size > most) throw new Unusable(`it is larger than ${most / 1_000_000} MB`);
		return async () => {
			const bytes = await env.readBinaryFile(path, context);
			if (!bytes.ok) throw new Unusable(bytes.error.message);
			return bytes.value;
		};
	};
	const picture = async (path: string): Promise<Shot> => {
		const type = extensionOf(path);
		if (FILMS.has(type)) throw new Unusable("it is a video: give a still of it as the picture, and this as `video`");
		if (PLAIN[type] === undefined && !OTHER.has(type)) throw new Unusable("it is no picture (png, jpg, webp, gif)");
		const bytes = await (await read(path, PICTURE_READ))();
		// Named as what providers don't take, it comes back as what they do.
		const small = await images.prepare(bytes, PLAIN[type] ?? "image/bmp", LIMITS);
		const data = small === undefined ? undefined : Buffer.from(small.data, "base64");
		const size = data === undefined ? undefined : sizeOf(data);
		if (small === undefined || data === undefined || size === undefined) throw new Unusable("it can't be read");
		return { path: await write(small.mimeType === "image/png" ? "png" : "jpg", data), ...size };
	};
	const video = async (path: string): Promise<string> => {
		const type = extensionOf(path);
		if (!FILMS.has(type)) throw new Unusable("it is no video (mp4, webm, mov)");
		await read(path, VIDEO_READ);
		const from = await env.absolutePath(path, context);
		const to = await place("mp4");
		const made = await env.exec(
			["/bin/sh", "-c", FILM, "sh", from.ok ? from.value : path, to],
			{ timeout: 120 },
			context,
		);
		if (made.ok && made.value.exitCode === 0) {
			const info = await env.fileInfo(to, context);
			if (!info.ok || info.value.size > VIDEO_KEPT)
				throw new Unusable("it is too large: film less of it, or smaller");
			return to;
		}
		if (made.ok && made.value.exitCode !== 127) throw new Unusable("it can't be read");
		// No ffmpeg there: one that plays anywhere and is small goes as it is.
		const small = await read(path, VIDEO_KEPT);
		if (!PLAYS.has(type)) throw new Unusable("give an mp4 or webm: there is no ffmpeg here to make one of it");
		return write(type, await small());
	};
	const kept = async <T>(path: string, how: (path: string) => Promise<T>): Promise<T | undefined> => {
		try {
			return await how(path);
		} catch (error) {
			if (!(error instanceof Unusable)) throw error;
			wrong.push(`${path}: ${error.message}`);
			return undefined;
		}
	};
	const made = await env.createDir(folder, { recursive: true }, context);
	if (!made.ok) return { wrong: [`They can't be kept here: ${made.error.message}`] };
	const taken = await how({
		picture: (path) => kept(path, picture),
		film: (path) => kept(path, video),
	});
	if (wrong.length === 0) return { taken, wrong: [] };
	await untake(written, env, context);
	return { wrong };
}

/** Takes files off the shelf again. */
export async function untake(paths: readonly string[], env: ExecutionEnv, context: Context): Promise<void> {
	await Promise.all(paths.map((path) => env.remove(path, { force: true }, context)));
}

const extensionOf = (path: string): string => /\.([^./\\]+)$/.exec(path)?.[1]?.toLowerCase() ?? "";

/** The size in pixels of a PNG or a JPEG as Pi's processor writes them: the page keeps its room before it is there. */
export function sizeOf(bytes: Buffer): { readonly width: number; readonly height: number } | undefined {
	if (bytes.length < 24) return undefined;
	if (bytes.readUInt32BE(0) === 0x89504e47) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
	if (bytes.readUInt16BE(0) !== 0xffd8) return undefined;
	for (let at = 2; at + 9 < bytes.length && bytes[at] === 0xff; at += 2 + bytes.readUInt16BE(at + 2)) {
		const marker = bytes[at + 1] as number;
		// A start of frame; C4, C8 and CC share its numbers and are none.
		if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
			return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
	}
	return undefined;
}
