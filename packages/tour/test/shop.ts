// A repository for the tests: a shop whose branch changed 24 files, some committed and some not, and the tour a model
// gives of it, which leaves some out, names one twice and makes one up.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import {
	type Ctx,
	type FolderPath,
	type PiRoamPrincipal,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { within } from "@earendil-works/pi-roam/v1/testing";

const PARTS = ["total", "lines", "discount", "tax", "shipping", "store", "currency", "limits"];
const before = [
	...PARTS.map((name) => `src/cart/${name}.ts`),
	...["form", "refund", "receipt", "errors", "card"].map((name) => `src/pay/${name}.ts`),
	...["button", "sheet", "drawer"].map((name) => `src/ui/${name}.tsx`),
	"package-lock.json",
	"README.md",
	"src/old-wallet.ts",
];
const added = [
	"src/pay/apple.ts",
	"src/pay/wallet.ts",
	"src/ui/apple-button.tsx",
	"test/apple.test.ts",
	"test/a cart.test.ts",
];

export const FILES = [...before, ...added].sort();

export const TOUR = {
	steps: [
		{
			title: "What a wallet is",
			text: "A wallet is now one type that every way to pay goes through, so Apple Pay needs no path of its own.",
			files: ["src/pay/wallet.ts", "src/pay/apple.ts", "src/old-wallet.ts", "src/pay/none.ts"],
		},
		{
			title: "The cart's total follows",
			text: "Tax and shipping are worked out again while Apple's sheet is open, because an address can change there.",
			files: ["src/cart/total.ts", "src/cart/tax.ts", "src/cart/shipping.ts", "src/pay/wallet.ts"],
		},
		{
			title: "The button people see",
			text: "The button shows only where the browser says there is a wallet with a card in it.",
			files: ["src/ui/apple-button.tsx", "src/ui/"],
		},
		{ title: "Tests", text: "A wallet with a card, one without, and a refusal.", files: ["test/apple.test.ts"] },
	],
};

export async function shop(): Promise<{ readonly folder: string; readonly remove: () => Promise<void> }> {
	const top = await realpath(await mkdtemp(join(tmpdir(), "tour-")));
	const folder = join(top, "shop");
	const git = (...args: string[]) => promisify(execFile)("git", ["-C", folder, ...args]);
	const write = async (path: string, text: string) => {
		await mkdir(dirname(join(folder, path)), { recursive: true });
		await writeFile(join(folder, path), text);
	};
	const code = (path: string, change: string) =>
		`/** ${path} */\nexport function part(cart: Cart): number {\n\tconst lines = cart.lines.filter((line) => line.count > 0);\n${change}\treturn lines.length;\n}\n`;
	await mkdir(folder);
	await git("init", "-q", "-b", "main");
	await git("config", "user.name", "Ann");
	await git("config", "user.email", "ann@example.com");
	for (const path of before) await write(path, code(path, ""));
	await git("add", ".");
	await git("commit", "-qm", "The shop");
	await git("checkout", "-qb", "apple-pay");
	for (const [at, path] of [...before, ...added].entries()) {
		if (path === "src/old-wallet.ts") await rm(join(folder, path));
		else
			await write(path, code(path, "\t// The sheet is open: the address may change.\n\tcart.touch(Date.now());\n"));
		if (at === 12) {
			await git("add", "-A");
			await git("commit", "-qm", "Work the total out again while the sheet is open");
		}
	}
	return { folder, remove: () => rm(top, { recursive: true, force: true }) };
}

/** Where a session made in `workspace` works in `folder` of this device. */
export async function located(ctx: Ctx<PiRoamPrincipal>, workspace: WorkspaceId, folder: string) {
	const machines = await ctx.get(ThingsList, { workspace, kind: ThisDevice.name, from: "" });
	const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
	const location = { machine: rows[0]?.thing as string as MachineId, folder: folder as FolderPath };
	return { kind: "folder", location } as const;
}
