// What of a project's pictures the chat shows, how long they are kept, and what becomes of the files a session names:
// small, playable, and nothing where they don't belong.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Picture, Task } from "../contract.ts";
import { fromV8, isShelved, KEPT_FOR, packed, toShow, unpacked } from "../proof.ts";
import { sizeOf } from "../proof.worker.ts";
import { FRESH } from "../rules.ts";
import { fromV8 as readV8 } from "../stored.ts";
import { type Any, type World, world } from "./world.ts";

const NOW = 1_800_000_000_000;
const picture = (name: string, was = false, at = NOW): Picture => {
	const shot = (path: string) => ({ path, width: 390, height: 844 });
	return {
		machine: "m",
		place: "p" as WorkspaceId,
		at,
		now: shot(name),
		before: was ? shot(`${name}-before`) : null,
		video: "",
	};
};
const piece = (id: number, ...pictures: Picture[]): Task => ({
	...FRESH,
	id,
	title: `Piece ${id}`,
	brief: "",
	after: [],
	state: "done",
	session: null,
	note: "",
	options: [],
	at: NOW,
	worked: 0,
	said: [],
	pictures,
});
const names = (tasks: readonly Task[], ids?: readonly number[], now = NOW) =>
	toShow(tasks, ids, now).flatMap(({ picture: { now, before } }) => [before?.path, now.path].filter(Boolean));

describe("what the chat shows", () => {
	it("is three side by side at most: something of each piece, then what was before, then more", () => {
		assert.deepEqual(names([piece(1, picture("a", true), picture("b", true))], [1]), ["a-before", "a", "b"]);
		assert.deepEqual(names([piece(1, picture("a", true)), piece(2, picture("b", true))], [2, 1]), [
			"b-before",
			"b",
			"a",
		]);
		const each = [1, 2, 3].map((id) => piece(id, picture(`${id}`, true)));
		assert.deepEqual(names(each, [1, 2, 3]), ["1", "2", "3"]);
		assert.deepEqual(names([piece(1, picture("a"), picture("b"), picture("c"), picture("d"))], [1]), ["a", "b", "c"]);
	});

	it("is the newest there is for “show me”, and nothing that is too old", () => {
		const all = [piece(1, picture("new", false, NOW)), piece(2, picture("old", false, NOW - 5)), piece(3)];
		assert.deepEqual(names(all), ["new"]);
		assert.deepEqual(names(all, undefined, NOW + KEPT_FOR), []);
		assert.deepEqual(names(all, [3, 9]), []);
	});
});

it("fits what a card keeps, with files on two machines and long names, and reads the same back", () => {
	const folder = `/Users/someone-with-a-name/Library/Application Support/Pi/uploads/${crypto.randomUUID()}/pieces`;
	const all = [1, 2, 3].map((task) => {
		const one = picture(`${folder}/0f0f0f0f0f0${task}.jpg`);
		const machine = `01a2ac9c-9789-72f7-bbce-ff91996d118${task % 2}`;
		const place = folder.split("/").at(-2) as WorkspaceId;
		const video = `${folder}/0f0f0f0f0f1${task}.mp4`;
		return { task, title: "Take the money", picture: { ...one, machine, place, video } };
	});
	const card = packed(all);
	assert.ok(JSON.stringify(card).length <= 1_000);
	assert.deepEqual(unpacked(JSON.parse(JSON.stringify(card))), all);
	assert.deepEqual(unpacked(null), []);
	assert.ok(JSON.stringify(packed(all.map((one) => ({ ...one, title: "x".repeat(200) })))).length <= 1_000);
});

it("takes nothing that isn't on the conversation's own shelf", () => {
	const place = "0198-aa" as WorkspaceId;
	assert.equal(isShelved(`/up/${place}/pieces/0f-1.jpg`, place), true);
	for (const path of ["/etc/passwd", `/up/other/pieces/0f.jpg`, `/up/${place}/pieces/../x.jpg`, `/up/${place}/a.jpg`])
		assert.equal(isShelved(path, place), false, path);
});

it("reads pictures kept before their size was", () => {
	const old = { machine: "m", path: "/up/p1/pieces/3-ab-a.png", before: "" };
	assert.deepEqual(fromV8(old, 7), {
		machine: "m",
		place: "p1",
		at: 7,
		now: { path: old.path, width: 0, height: 0 },
		before: null,
		video: "",
	});
});

it("has the pictures of work of before cleared away in their time too", () => {
	const old = { machine: "m", path: "/up/p1/pieces/3-ab-a.png", before: "/up/p1/pieces/3-cd-b.png" };
	const { shelf, tasks } = readV8({ tasks: [{ ...piece(1), at: 9, pictures: [old] }] } as Any);
	assert.deepEqual(
		shelf.map(({ path, at }) => [path, at]),
		[
			[old.path, 9],
			[old.before, 9],
		],
	);
	assert.equal(tasks[0]?.pictures[0]?.before?.path, old.before);
});

describe("the files a session names", () => {
	const run = promisify(execFile);
	let top: string;
	let w: World;
	let films = true;
	before(async () => {
		top = await realpath(await mkdtemp(join(tmpdir(), "tasks-proof-")));
		films = await run("ffmpeg", ["-version"]).then(
			() => true,
			() => false,
		);
		w = await world();
	});
	after(async () => {
		await w.close();
		await rm(top, { recursive: true, force: true });
	});

	it("are kept small, a video silent, short and for any phone, and cleared away after some weeks", async (t) => {
		if (!films) return t.skip("no ffmpeg on this machine");
		const make = (...args: string[]) => run("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", ...args]);
		await make("-i", "testsrc2=size=1170x2532:rate=1", "-frames:v", "1", join(top, "now.png"));
		await make("-i", "testsrc2=size=780x1688:rate=1", "-frames:v", "1", join(top, "was.gif"));
		await make(
			"-i",
			"testsrc2=size=390x844:rate=10",
			"-f",
			"lavfi",
			"-i",
			"sine",
			"-t",
			"24",
			"-c:v",
			"libvpx-vp9",
			"-deadline",
			"realtime",
			join(top, "film.webm"),
		);
		await writeFile(join(top, "words.png"), "no picture");
		const shop = await w.project("Shop");
		const name = (file: string) => join(top, file);
		const [, wrong] = await Promise.all([
			shop.lead(["start", { pieces: [{ title: "Pay", brief: "Cards." }] }]),
			(async () =>
				(
					await w.leave("Pay", [
						"finish",
						{ note: "x", pictures: [{ path: name("film.webm") }, { path: name("words.png") }] },
					])
				)())(),
		]);
		assert.match(wrong[0]?.ok.next, /film\.webm: it is a video.*words\.png: it can't be read/);
		// It ended its turn without a finish, and was asked once how it went.
		await shop.piece(1, "needs");
		const done = await w.leave("Pay", [
			"finish",
			{
				note: "Cards.",
				pictures: [{ path: name("now.png"), before: name("was.gif"), video: name("film.webm") }],
			},
		]);
		await shop.lead(["tell", { task: 1, text: "Finish." }]);
		const [finish] = await done();
		assert.equal(finish?.ok.done, true, JSON.stringify(finish));
		const [kept] = (await shop.piece(1, "done")).pictures as [Picture];
		const folder = join(kept.now.path, "..");
		assert.ok(kept.now.path.includes(`/${shop.conversation}/pieces/`));
		assert.equal((await readdir(folder)).length, 3, "of what was refused nothing stays");
		assert.deepEqual([kept.now.width, kept.now.height], [1170, 2532]);
		assert.deepEqual([kept.before?.width, kept.before?.height], [780, 1688]);
		for (const path of [kept.now.path, kept.before?.path as string]) {
			assert.ok((await stat(path)).size <= 400_000, `${path} is ${(await stat(path)).size}`);
			assert.ok(sizeOf(await readFile(path)));
		}
		assert.ok((await stat(kept.video)).size <= 6_000_000);
		const { stdout } = await run("ffprobe", [
			"-v",
			"error",
			"-show_entries",
			"stream=codec_name,pix_fmt:format=duration",
			"-of",
			"json",
			kept.video,
		]);
		const film: Any = JSON.parse(stdout);
		assert.deepEqual(film.streams, [{ codec_name: "h264", pix_fmt: "yuv420p" }], "one stream: no sound");
		assert.ok(Number(film.format.duration) <= 20.2);

		const tidy = (now: number) => shop.crew((crew, ctx) => crew.tidy({ workspace: shop.workspace, now }, ctx));
		await tidy(Date.now() + KEPT_FOR - 60_000);
		assert.equal((await readdir(folder)).length, 3, "not a day early");
		await tidy(Date.now() + KEPT_FOR + 60_000);
		assert.deepEqual(await readdir(folder), []);
		assert.deepEqual((await shop.tasks())[0]?.pictures, []);
		const [none] = await shop.lead(["show", {}]);
		assert.match(none?.no ?? "", /No piece has pictures/);
		assert.equal((await stat(name("now.png"))).isFile(), true, "the session's own file is its own");
	});
});
