// The keeper on a real server: what someone begins is done to its end, though they leave right away.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	type Context,
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	idOf,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	withCancel,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner as machineOwner, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { Worktree } from "../contract.ts";
import { Keeper } from "../keeper.ts";
import { SettingsKind } from "../settings.ts";
import { Hub } from "./hub.ts";

it("finishes making, landing and deleting a copy after the person's page is gone", async () => {
	const top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-keeper-")));
	const shop = join(top, "shop");
	const git = async (cwd: string, ...args: string[]) =>
		(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();
	await mkdir(shop);
	await git(shop, "init", "-q", "-b", "main");
	await git(shop, "config", "user.name", "Ann");
	await git(shop, "config", "user.email", "ann@example.com");
	await writeFile(join(shop, "cart.ts"), "1\n");
	await git(shop, "add", ".");
	await git(shop, "commit", "-qm", "The shop");
	const hub = new Hub(top, shop);
	const { PATH } = process.env;
	process.env.PATH = hub.path;
	const t = await testServer({ plugins: [fileURLToPath(new URL("../", import.meta.url))] }, context);
	try {
		const owner = await machineOwner(t, context);
		const pi = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const session = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const machines = await ctx.get(ThingsList, { workspace: pi, kind: ThisDevice.name, from: "" });
			const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
			const location = { machine: rows[0]?.thing as string as MachineId, folder: shop as FolderPath };
			const { workspace } = await makeWorkspace(
				things,
				SessionWorkspace,
				{
					workspace: pi,
					name: "Cart",
					input: { location: { kind: "folder", location } },
					by: { kind: "person", person: owner.person },
				},
				ctx,
			);
			return sessionOf(workspace);
		}, context);
		/** Asks as the person and is gone a moment later, as a page that closes. */
		const askAndLeave = async (ask: (tree: Asked, ctx: Context) => Promise<unknown>, after = 60) => {
			const { context: page, cancel } = withCancel(context);
			const client = await t.client(owner, page);
			const asked = client.root(async (ctx) => {
				const tree = await treeOf(ctx);
				// The way there is open by now, however busy the machine: what is asked next arrives at once.
				await tree.look({}, ctx);
				setTimeout(() => cancel(new Error("the page closed")), after);
				await ask(tree, ctx);
			}, page);
			await assert.rejects(asked, "it left before the answer");
		};
		const treeOf = (ctx: Ctx<PiRoamPrincipal>) => ctx.get(Worktree, { session });
		type Asked = Awaited<ReturnType<typeof treeOf>>;
		const comes = async (what: string, holds: () => Promise<boolean> | boolean) => {
			for (let tries = 0; tries < 150; tries++) {
				if (await holds()) return;
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
			assert.fail(`never came: ${what}`);
		};
		const nameNow = async () =>
			(await t.client(owner, context)).root(async (ctx) => {
				const tree = await treeOf(ctx);
				return (await until(tree.now, () => true, within("the worktree", ctx)))?.name ?? "";
			}, context);

		await askAndLeave((tree, ctx) => tree.begin({}, ctx));
		await comes("the copy", async () => (await nameNow()) !== "");
		const copy = join(top, ".worktrees/shop", await nameNow());
		await writeFile(join(copy, "pay.ts"), "pay\n");
		await git(copy, "add", ".");
		await git(copy, "commit", "-qm", "Add Apple Pay");
		await askAndLeave((tree, ctx) => tree.land({}, ctx));
		await comes("the work on main", () => existsSync(join(shop, "pay.ts")));
		assert.equal(await git(copy, "status", "--porcelain"), "");
		// The quickest of them.
		await askAndLeave((tree, ctx) => tree.leave({}, ctx), 20);
		await comes(
			"the copy gone",
			async () => !existsSync(copy) && (await git(shop, "branch", "--list", "pi/*")) === "",
		);
		assert.equal(await nameNow(), "");

		// Through a pull request: opened and merged by themselves too, and the copy moved on to what was merged.
		await askAndLeave((tree, ctx) => tree.begin({}, ctx));
		await comes("the next copy", async () => (await nameNow()) !== "");
		const next = join(top, ".worktrees/shop", await nameNow());
		await writeFile(join(next, "menu.ts"), "menu\n");
		await git(next, "add", ".");
		await git(next, "commit", "-qm", "Add a menu");
		await askAndLeave((tree, ctx) => tree.publish({}, ctx));
		await comes("the request", () => hub.kept.pulls.length === 1);
		const head = await git(next, "rev-parse", "HEAD");
		await askAndLeave((tree, ctx) => tree.merge({ number: 12, head }, ctx));
		await comes("the merge", () => hub.kept.pulls[0]?.state === "MERGED");
		await comes("it in the main folder", () => existsSync(join(shop, "menu.ts")));
		const newest = await git(hub.shared, "rev-parse", "main");
		await comes("the copy on it", async () => (await git(next, "rev-parse", "HEAD")) === newest);

		// Merged on GitHub's page as one commit, an archived session's copy has nothing left in it.
		await (await t.client(owner, context)).root(async (ctx) => {
			const listed = await ctx.get(ThingsList, { workspace: pi, kind: SettingsKind.name, from: "here" });
			const { rows } = await until(listed.list, (now) => now.rows.length > 0, within("the settings", ctx));
			const thing = rows[0] === undefined ? undefined : idOf(SettingsKind, rows[0]);
			assert.ok(thing);
			const settings = await ctx.get(SettingsKind.contract, { workspace: pi, thing });
			await withTicks(settings, "edit")?.change({ pulls: true }, ctx);
		}, context);
		for (const file of ["tea.ts", "tea.ts"]) {
			await writeFile(join(next, file), `${await git(next, "rev-parse", "HEAD")}\n`);
			await git(next, "add", ".");
			await git(next, "commit", "-qm", "Add tea");
		}
		await askAndLeave((tree, ctx) => tree.publish({}, ctx));
		await comes("the second request", () => hub.kept.pulls.length === 2);
		await t.host.root(async (ctx) => {
			const place = withTicks(await ctx.get(Workspace, { workspace: pi }), "move");
			await place?.archiveWorkspace({ workspace: session, archived: true }, ctx);
		}, context);
		const tidy = () => t.host.root(async (ctx) => (await ctx.get(Keeper, {})).tidy({}, ctx), context);
		await tidy();
		assert.equal(existsSync(next), true, "it isn't merged yet");
		const last = await git(next, "rev-parse", "HEAD");
		execFileSync(join(top, "bin/gh"), [
			...["pr", "merge", "13", "--repo", "github.com/ann/shop"],
			...["--squash", "--match-head-commit", last],
		]);
		await tidy();
		assert.equal(existsSync(next), false);
	} finally {
		await t.close(context);
		process.env.PATH = PATH;
		await rm(top, { recursive: true, force: true });
	}
});
