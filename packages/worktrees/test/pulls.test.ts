// A worktree's work through a pull request, on real repositories and a `gh` of the tests' own: opening, pushing more
// after a rebase, what GitHub says of it, merging, and a machine without `gh`.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { promisify } from "node:util";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import type { Pull } from "../contract.ts";
import { Repositories } from "../git.ts";
import { GitHub, placeOf } from "../github.ts";
import { homeOf } from "../layout.ts";
import { Pulls, wordsOf } from "../pulls.ts";
import { Hub } from "./hub.ts";

let top = "";
let root = "";
let copy = "";
let hub: Hub;
let repos: Repositories;
let pulls: Pulls;
const git = async (cwd: string, ...args: string[]) =>
	(
		await promisify(execFile)("git", ["-C", cwd, "-c", "user.name=Ann", "-c", "user.email=ann@example.com", ...args])
	).stdout.trim();
const commit = async (folder: string, file: string, text: string, message = `Change ${file}`) => {
	await writeFile(join(folder, file), text);
	await git(folder, "add", file);
	await git(folder, "commit", "-qm", message);
};
const pullNow = async (): Promise<Pull> => {
	const { pull } = await pulls.read(context);
	assert.ok(pull);
	return pull;
};
/** Someone's work comes to main meanwhile. */
const others = async (file: string, text: string) => {
	const theirs = join(top, "theirs");
	await git(top, "clone", "-q", hub.shared, "theirs");
	await commit(theirs, file, text);
	await git(theirs, "push", "-q", "origin", "HEAD:main");
	await rm(theirs, { recursive: true });
};

beforeEach(async () => {
	top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-pulls-")));
	root = join(top, "shop");
	await git(top, "init", "-q", "-b", "main", root);
	await git(root, "config", "user.name", "Ann");
	await git(root, "config", "user.email", "ann@example.com");
	await commit(root, "cart.ts", "1\n", "The shop");
	hub = new Hub(top, root);
	const env = new NodeExecutionEnv({ cwd: root, shellEnv: { ...process.env, PATH: hub.path } });
	repos = new Repositories(env);
	copy = `${homeOf(root)}/a`;
	await repos.make(root, copy, "pi/a", context);
	pulls = new Pulls(repos, new GitHub(env, copy), { root, path: copy, branch: "pi/a", base: "main" });
	await commit(copy, "pay.ts", "pay\n", "Add Apple Pay\n\nOver the card form.");
});
afterEach(() => rm(top, { recursive: true, force: true }));

describe("opening", () => {
	it("shares the branch and opens one with the commit's words; main stays as it was", async () => {
		assert.deepEqual(await pulls.read(context), { pull: undefined, unsent: 0 });
		assert.deepEqual(await pulls.publish(context), { number: 12, opened: true });
		assert.equal(await git(hub.shared, "rev-parse", "pi/a"), await git(copy, "rev-parse", "HEAD"));
		assert.equal(await git(hub.shared, "log", "--format=%s", "main"), "The shop");
		const { title, body, base } = hub.kept.pulls[0] ?? {};
		assert.deepEqual({ title, body, base }, { title: "Add Apple Pay", body: "Over the card form.", base: "main" });
		const { pull, unsent } = await pulls.read(context);
		assert.deepEqual([pull?.state, pull?.holds, unsent], ["open", "", 0]);
	});

	it("lists several commits under the first one's subject", () => {
		assert.deepEqual(
			wordsOf([
				{ subject: "Add Apple Pay", body: "Two\n\nlines." },
				{ subject: "Test it", body: "" },
			]),
			{ title: "Add Apple Pay", body: "- Add Apple Pay\n\n  Two\n\n  lines.\n\n- Test it" },
		);
	});

	it("pushes more to the open one, also after a rebase", async () => {
		await pulls.publish(context);
		await others("menu.ts", "menu\n");
		assert.deepEqual(await pulls.update(context), { kind: "updated" });
		await commit(copy, "test.ts", "test\n");
		assert.equal((await pulls.read(context)).unsent, 2);
		assert.deepEqual(await pulls.publish(context), { number: 12, opened: false });
		assert.equal((await pulls.read(context)).unsent, 0);
		assert.equal(await git(hub.shared, "rev-parse", "pi/a"), await git(copy, "rev-parse", "HEAD"));
		assert.equal(hub.kept.pulls.length, 1);
	});

	it("never pushes over what someone else added to the branch", async () => {
		await pulls.publish(context);
		await git(top, "clone", "-q", "-b", "pi/a", hub.shared, "theirs");
		await commit(join(top, "theirs"), "pay.ts", "pay better\n");
		await git(join(top, "theirs"), "push", "-q", "origin", "HEAD");
		await commit(copy, "test.ts", "test\n");
		assert.equal((await pulls.read(context)).unsent, 1);
		await assert.rejects(pulls.publish(context), { why: "theirs" });
		assert.equal(await git(hub.shared, "log", "-1", "--format=%s", "pi/a"), "Change pay.ts");
	});

	it("takes no notice of a stranger's request from a branch of the same name", async () => {
		const stranger = {
			number: 5,
			branch: "pi/a",
			base: "main",
			title: "Mine",
			body: "",
			state: "OPEN",
			stranger: true,
		};
		hub.keep({ pulls: [stranger] });
		assert.equal((await pulls.read(context)).pull, undefined);
	});
});

describe("what GitHub says", () => {
	it("names a failing check by its last run, and who wrote what where", async () => {
		await pulls.publish(context);
		hub.keep({
			check: "failed",
			status: "UNSTABLE",
			comments: [{ id: "C1", author: { login: "ben" }, body: "Nice." }],
			inline: [{ id: 3, user: { login: "cy" }, path: "pay.ts", line: 1, body: "Why?" }],
		});
		const { checks, comments, holds } = await pullNow();
		assert.deepEqual(checks, [
			{ name: "test", state: "failed", url: "https://github.com/ann/shop/actions/runs/7/job/8" },
			{ name: "preview", state: "passed", url: "" },
		]);
		assert.deepEqual(comments, [
			{ id: "C1", by: "ben", at: "", says: "Nice." },
			{ id: "3", by: "cy", at: "pay.ts:1", says: "Why?" },
		]);
		assert.equal(holds, "");
		hub.keep({ check: "running", status: "BLOCKED" });
		const later = await pullNow();
		assert.deepEqual([later.checks[0]?.state, later.holds], ["running", "review"]);
	});

	it("says when gh is missing, not signed in, or the repository isn't on GitHub", async () => {
		hub.keep({ signedIn: false });
		await assert.rejects(pulls.publish(context), { why: "ghSignedOut" });
		await git(root, "remote", "set-url", "origin", "git@gitlab.example:ann/shop.git");
		await assert.rejects(pulls.read(context), { why: "notGitHub", message: "gitlab.example" });
		await git(root, "remote", "set-url", "origin", hub.shared);
		await assert.rejects(pulls.read(context), { why: "notGitHub", message: "" });
		await git(root, "remote", "set-url", "origin", "https://github.com/ann/shop.git");
		hub.uninstall();
		await assert.rejects(pulls.publish(context), { why: "ghMissing" });
		assert.equal(await git(hub.shared, "branch", "--list", "pi/*"), "", "nothing was pushed");
	});

	it("reads a repository's address in each way git takes one", () => {
		for (const address of [
			"https://github.com/ann/shop.git",
			"https://ann:key@github.com/ann/shop",
			"ssh://git@github.com:22/ann/shop.git",
			"git@github.com:ann/shop.git",
			"GitHub.com:ann/shop/",
		])
			assert.deepEqual([placeOf(address)?.host, placeOf(address)?.name], ["github.com", "ann/shop"], address);
		for (const folder of ["/w/ann/shop.git", "../ann/shop", "file:///w/ann/shop"])
			assert.equal(placeOf(folder), undefined, folder);
	});
});

describe("merging", () => {
	for (const way of ["SQUASH", "MERGE"] as const)
		it(`merges what was seen (${way.toLowerCase()}), and moves the copy and the main folder on`, async () => {
			hub.keep({ way });
			await commit(copy, "test.ts", "test\n");
			await pulls.publish(context);
			const { number, head } = await pullNow();
			assert.deepEqual(await pulls.merge(number, head, context), { merged: true, local: true });
			assert.equal(await readFile(join(root, "pay.ts"), "utf8"), "pay\n");
			assert.deepEqual(await repos.standing(copy, "main", context), { dirty: 0, ahead: 0, behind: 0 });
			assert.equal((await pullNow()).state, "merged");
			// And its next work is a request of its own.
			await commit(copy, "pay.ts", "pay twice\n");
			assert.deepEqual(await pulls.publish(context), { number: 13, opened: true });
		});

	it("merges nothing that GitHub doesn't allow, that changed since, or that lacks commits", async () => {
		await pulls.publish(context);
		const { number, head } = await pullNow();
		hub.keep({ status: "BLOCKED" });
		await assert.rejects(pulls.merge(number, head, context), { why: "notMergeable" });
		hub.keep({ status: "CLEAN" });
		await commit(copy, "test.ts", "test\n");
		await assert.rejects(pulls.merge(number, head, context), { why: "moved" });
		await pulls.publish(context);
		await assert.rejects(pulls.merge(number, head, context), { why: "moved" });
		assert.equal(hub.calls.filter(([, what]) => what === "merge").length, 0);
	});

	it("leaves someone's unsaved work in the main folder alone", async () => {
		await pulls.publish(context);
		await writeFile(join(root, "pay.ts"), "mine\n");
		const { number, head } = await pullNow();
		assert.deepEqual(await pulls.merge(number, head, context), { merged: true, local: false });
		assert.equal(await readFile(join(root, "pay.ts"), "utf8"), "mine\n");
		assert.equal((await repos.standing(copy, "main", context)).ahead, 0);
	});

	it("goes on from main after a merge on GitHub's own page, with what came since", async () => {
		await commit(copy, "pay.ts", "pay\nmore\n");
		await pulls.publish(context);
		const { number, head } = await pullNow();
		await new GitHub(new NodeExecutionEnv({ cwd: root, shellEnv: { ...process.env, PATH: hub.path } }), copy).merge(
			"github.com/ann/shop",
			number,
			head,
			context,
		);
		assert.equal(await pulls.done(context), true);
		await commit(copy, "pay.ts", "pay\nmore\nand more\n");
		assert.equal(await pulls.done(context), false);
		assert.equal((await pulls.read(context)).unsent, 1);
		assert.deepEqual(await pulls.update(context), { kind: "updated" });
		assert.equal((await repos.standing(copy, "main", context)).ahead, 1);
		assert.equal(await readFile(join(copy, "pay.ts"), "utf8"), "pay\nmore\nand more\n");
	});
});
