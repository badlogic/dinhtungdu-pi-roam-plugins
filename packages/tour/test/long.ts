// A change as large and as awkward as they come: paths and lines longer than a phone is wide, a file of a thousand
// lines, one that isn't text, a folder of a hundred, and a tour whose titles and texts are as long as they may be.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, open, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const DEEP =
	"packages/storefront-checkout/src/components/payment-methods/wallets/apple-pay/session/ApplePaySessionCompletionHandler.integration.tsx";
const TITLE = "How a payment that the bank refuses goes back to the cart with its reason";
const TEXT =
	"A refused payment used to end on an empty page. It now goes back to the cart with everything that was in it, and says why in the bank's own words. The server tells a refusal from a failure by the bank's code, so that a person whose card was declined is asked for another one, while a person whose bank can't be reached is asked to try again. Receipts, refunds and the monthly figures read the same record as before, so none of them needed a change; the only new thing they see is the wallet's name beside the card's last four digits.";

const files: Readonly<Record<string, string>> = {
	[DEEP]: [
		"import { completionStatusFromAuthorizationResult, type ApplePayPaymentAuthorizedEvent } from '../authorization/completion';",
		"",
		"/** Says to Apple's sheet how the payment went, before it closes: later than thirty seconds it says so itself, and the person believes that nothing was paid. */",
		"export async function completed(session: ApplePaySession, event: ApplePayPaymentAuthorizedEvent) {",
		"\t\tconst status = await completionStatusFromAuthorizationResult(event.payment.token.paymentData, { timeoutInMilliseconds: 25_000 });",
		"\t\tsession.completePayment({ status, errors: status === ApplePaySession.STATUS_FAILURE ? [new ApplePayError('unknown')] : [] });",
		`\t\tconst certificate = "${"MIIB9zCCAX2gAwIBAgIQ".repeat(12)}";`,
		"}",
		"",
	].join("\n"),
	"src/generated/rates.ts": Array.from({ length: 1000 }, (_, at) => `export const rate${at} = ${at / 100};`).join(
		"\n",
	),
	"src/pay/wallet.ts": "export type Wallet = { readonly name: string };\n",
	...Object.fromEntries(
		Array.from({ length: 11 }, (_, at) => [`src/steps/step-${at + 2}.ts`, `export const step = ${at + 2};\n`]),
	),
	...Object.fromEntries(Array.from({ length: 120 }, (_, at) => [`fixtures/cards/${at}.json`, "{}\n"])),
	"docs/notes.md": "Left out of the tour.\n",
};

export const LONG = {
	steps: [
		{
			title: TITLE,
			text: TEXT,
			files: [DEEP, "src/pay/wallet.ts", "src/cart.ts", "logo.png", "src/generated/rates.ts", "fixtures/cards/"],
		},
		...Array.from({ length: 11 }, (_, at) => ({
			title: at % 2 === 0 ? `Part ${at + 2}` : TITLE,
			text: at % 3 === 0 ? TEXT : "One line of what changes here.",
			files: [`src/steps/step-${at + 2}.ts`],
		})),
	],
};

export async function longShop() {
	const top = await realpath(await mkdtemp(join(tmpdir(), "tour-")));
	const folder = join(top, "shop");
	const git = (...args: string[]) => promisify(execFile)("git", ["-C", folder, ...args]);
	const write = async (path: string, text: string | Buffer) => {
		await mkdir(dirname(join(folder, path)), { recursive: true });
		await writeFile(join(folder, path), text);
	};
	const cart = Array.from(
		{ length: 80 },
		(_, at) => `export const line${at} = "what stands in the cart, line ${at}";`,
	);
	await mkdir(folder);
	await git("init", "-q", "-b", "main");
	await git("config", "user.name", "Ann");
	await git("config", "user.email", "ann@example.com");
	await write("src/cart.ts", cart.join("\n"));
	await git("add", ".");
	await git("commit", "-qm", "The shop");
	await git("checkout", "-qb", "ann/apple-pay-over-the-card-form-with-refusals");
	for (const [path, text] of Object.entries(files)) await write(path, text);
	await write("logo.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3, 0, 0]));
	cart[3] = "export const line3 = 'another, and it says at some length why it is another one than it was before';";
	cart[60] = "export const line60 = 60;";
	await write("src/cart.ts", cart.join("\n"));
	/** Git waits for its settings from now on, until what this gives is called: time to see a tour being made. */
	const slow = async () => {
		const pipe = join(folder, ".git/wait");
		const config = join(folder, ".git/config");
		const before = await readFile(config, "utf8");
		await promisify(execFile)("mkfifo", [pipe]);
		await writeFile(config, `${before}[include]\n\tpath = wait\n`);
		return async () => {
			await writeFile(config, before);
			// Opened and closed: whoever waits for the pipe reads that it is empty. Later ones find none.
			const end = await open(pipe, "r+");
			await rm(pipe);
			await end.close();
		};
	};
	return { folder, git, slow, remove: () => rm(top, { recursive: true, force: true }) };
}
