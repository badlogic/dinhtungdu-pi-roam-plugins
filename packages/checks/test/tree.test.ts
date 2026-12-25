// The git part on real repositories in a scratch folder: what changes the fingerprint, and that nothing else is touched.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { promisify } from "node:util";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { BACKGROUND_CONTEXT as context, withCancel } from "@earendil-works/pi-roam/v1";
import { Checkouts } from "../tree.ts";

let top = "";
let root = "";
let on: Checkouts;
const git = async (cwd: string, ...args: string[]) =>
	(
		await promisify(execFile)("git", ["-C", cwd, "-c", "user.name=Ann", "-c", "user.email=ann@example.com", ...args])
	).stdout.trim();
const print = () => on.fingerprint(root, context);

beforeEach(async () => {
	top = await realpath(await mkdtemp(join(tmpdir(), "checks-")));
	root = join(top, "shop");
	await mkdir(join(root, "src"), { recursive: true });
	await git(root, "init", "-q", "-b", "main");
	await writeFile(join(root, ".gitignore"), "dist/\n");
	await writeFile(join(root, "src/cart.ts"), "1\n");
	await git(root, "add", ".");
	await git(root, "commit", "-qm", "The shop");
	on = new Checkouts(new NodeExecutionEnv({ cwd: root }));
});
afterEach(() => rm(top, { recursive: true, force: true }));

it("follows every file that isn't ignored, and is the same once the same files are committed", async () => {
	const clean = await print();
	assert.equal(clean, await git(root, "rev-parse", "HEAD^{tree}"));
	await writeFile(join(root, "src/cart.ts"), "2\n");
	const edited = await print();
	assert.notEqual(edited, clean);
	await writeFile(join(root, "new file.ts"), "new\n");
	const added = await print();
	assert.notEqual(added, edited);
	await mkdir(join(root, "dist"));
	await writeFile(join(root, "dist/out.js"), "built\n");
	assert.equal(await print(), added);
	await git(root, "add", "src");
	assert.equal(await print(), added, "staging changes no file");
	await git(root, "add", ".");
	await git(root, "commit", "-qm", "More");
	assert.equal(await print(), added);
	await rm(join(root, "new file.ts"));
	assert.equal(await print(), edited);
});

it("sees an edit of the same length right after a commit", async () => {
	for (let at = 0; at < 8; at++) {
		await writeFile(join(root, "src/cart.ts"), `${at}\n`);
		await git(root, "commit", "-qam", `${at}`, "--allow-empty");
		const before = await print();
		await writeFile(join(root, "src/cart.ts"), `${(at + 1) % 10}\n`);
		assert.notEqual(await print(), before);
	}
});

it("leaves the real index and the repository's objects as they are", async () => {
	await writeFile(join(root, "src/cart.ts"), "2\n");
	await writeFile(join(root, "staged.ts"), "staged\n");
	await git(root, "add", "staged.ts");
	const index = await readFile(join(root, ".git/index"));
	const { mtimeMs } = await stat(join(root, ".git/index"));
	const objects = await readdir(join(root, ".git/objects"), { recursive: true });
	await print();
	assert.deepEqual(await readFile(join(root, ".git/index")), index);
	assert.equal((await stat(join(root, ".git/index"))).mtimeMs, mtimeMs);
	assert.deepEqual(await readdir(join(root, ".git/objects"), { recursive: true }), objects);
});

it("works in a worktree and in a repository without a commit, and finds nothing outside one", async () => {
	const copy = join(top, "copy");
	await git(root, "worktree", "add", "-q", copy);
	await writeFile(join(copy, "src/cart.ts"), "3\n");
	assert.notEqual(await on.fingerprint(copy, context), await print());
	const [here, there] = [await on.find(join(root, "src"), context), await on.find(join(copy, "src"), context)];
	assert.deepEqual(here, { top: root, repository: join(root, ".git"), below: "src" });
	assert.deepEqual(there, { top: copy, repository: join(root, ".git"), below: "src" });
	const fresh = join(top, "fresh");
	await git(top, "init", "-q", fresh);
	await writeFile(join(fresh, "a"), "a");
	assert.match(await on.fingerprint(fresh, context), /^[0-9a-f]{40}$/);
	assert.equal(await on.find(top, context), undefined);
});

it("runs a command to its end, says how it went, and stops when told to", async () => {
	const good = await on.command("echo hi; echo there >&2", root, context);
	assert.deepEqual([good.state, good.exit, good.output], ["passed", 0, "hi\nthere"]);
	const bad = await on.command("echo no; exit 3", root, context);
	assert.deepEqual([bad.state, bad.exit, bad.output], ["failed", 3, "no"]);
	const { context: page, cancel } = withCancel(context);
	const from = Date.now();
	const slow = on.command("sleep 20", root, page);
	setTimeout(() => cancel(new Error("stopped")), 100);
	await assert.rejects(slow);
	assert.ok(Date.now() - from < 5_000);
});

it("says when a file changes", async () => {
	let changes = 0;
	const stop = await on.watch(root, () => changes++, context);
	assert.ok(stop !== undefined);
	await writeFile(join(root, "src/cart.ts"), "9\n");
	for (let tries = 0; tries < 60 && changes === 0; tries++) await new Promise((resolve) => setTimeout(resolve, 100));
	await stop();
	assert.ok(changes > 0);
});
