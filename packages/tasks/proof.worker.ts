// Takes the pictures and videos a piece's session made of its work and puts them on their shelf, a folder of the
// machine's uploads: small, a video silent and playable on a phone. Its own files stay as they are. On the session's
// worker, as Pi's own image processor is there, and the machine the session works on.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import type { Kept, Shot } from "./contract.ts";
import { filesOf } from "./proof.ts";

type Images = WorkerRuntime["images"];
export type Given = {
	readonly path: string;
	readonly before?: string | undefined;
	readonly video?: string | undefined;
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

/** `folder`: the shelf. Answers what is on it now, or, with nothing left there, why something can't be shown. */
export async function shelve(
	given: readonly Given[],
	{ env, images, folder }: { readonly env: ExecutionEnv; readonly images: Images; readonly folder: string },
	context: Context,
): Promise<{ readonly pictures: Kept[]; readonly wrong: string[] }> {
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
			{ timeout: 120_000 },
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
	if (!made.ok) return { pictures: [], wrong: [`They can't be kept here: ${made.error.message}`] };
	const pictures: Kept[] = [];
	for (const { path, before = "", video: film = "" } of given) {
		const now = await kept(path, picture);
		const was = before === "" ? null : await kept(before, picture);
		const moves = film === "" ? "" : await kept(film, video);
		if (now !== undefined) pictures.push({ now, before: was ?? null, video: moves ?? "" });
	}
	const left = wrong.length > 0 ? new Set<string>() : new Set(pictures.flatMap(filesOf));
	await Promise.all(
		written.filter((path) => !left.has(path)).map((path) => env.remove(path, { force: true }, context)),
	);
	return { pictures: wrong.length > 0 ? [] : pictures, wrong };
}

/** Takes them off the shelf again: the work they show wasn't finished after all. */
export async function unshelve(pictures: readonly Kept[], env: ExecutionEnv, context: Context): Promise<void> {
	await Promise.all(pictures.flatMap(filesOf).map((path) => env.remove(path, { force: true }, context)));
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
