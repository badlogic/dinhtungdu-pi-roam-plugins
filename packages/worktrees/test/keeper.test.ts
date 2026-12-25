// The keeper on a real server: what someone begins is done to its end, though they leave right away.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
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
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner as machineOwner, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { Worktree } from "../contract.ts";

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
	const t = await testServer({ plugins: [fileURLToPath(new URL("../", import.meta.url))] }, context);
	try {
		const owner = await machineOwner(t, context);
		const session = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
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
		const askAndLeave = async (ask: (tree: Asked, ctx: Context) => Promise<unknown>) => {
			const { context: page, cancel } = withCancel(context);
			const client = await t.client(owner, page);
			const asked = client.root(async (ctx) => ask(await treeOf(ctx), ctx), page);
			setTimeout(() => cancel(new Error("the page closed")), 60);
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
		await askAndLeave((tree, ctx) => tree.leave({}, ctx));
		await comes(
			"the copy gone",
			async () => !existsSync(copy) && (await git(shop, "branch", "--list", "pi/*")) === "",
		);
		assert.equal(await nameNow(), "");
	} finally {
		await t.close(context);
		await rm(top, { recursive: true, force: true });
	}
});
