// The titles as a person meets them: a session started in Coding, its name in the sidebar after each answer.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TITLES_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	BROWSER_SKIP,
	DESKTOP,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const START = "[data-coding-start-composer]";
const SESSION = "[data-coding-session]";
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const row = (text: string) =>
	`[...document.querySelectorAll("[data-coding-sidebar] a")].some((a) => a.textContent.includes(${JSON.stringify(text)}))`;

it(
	"titles a new session after its first answer, and keeps a name someone gives it",
	{ skip: BROWSER_SKIP },
	async () => {
		const page = await openPage(
			{ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "dark" },
			context,
		);
		const { browser, server } = page;
		const shot = async (name: string) => {
			if (process.env.TITLES_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 1_200));
			await browser.screenshot(join(process.env.TITLES_SHOTS, `${name}.png`));
		};
		try {
			await page.open(`/?app=${CodingApp}`);
			await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
			const root = await browser.evaluate<WorkspaceId>(
				`document.querySelector("[data-coding-rail]").dataset.codingRail`,
			);
			// The test model answers by how many answers a request holds: the title's request, holding none, always gets the
			// first text, so the session's own first answer is the title too.
			const script = ["Safari export bug", "The export works on Safari now.", "Merged."];
			await testModelProvider(server, { workspace: root, by: page.as, script }, context);
			await browser.wait(`document.querySelector("${START} [data-message]") !== null`);
			const words = "So the export thing it does not do anything when I press it on my iPad";
			await browser.type(`${START} [data-message]`, words);
			await browser.click(`${START} [data-composer-send]`);
			await browser.wait(row("Safari export bug"));
			assert.equal(await browser.evaluate(row("So the export thing")), false);
			await shot("desktop");

			// The second answer's check keeps the title, and a name someone gives afterwards is left alone.
			const send = async (text: string, answer: string) => {
				await browser.type(`${SESSION} [data-message]`, text);
				await browser.click(`${SESSION} [data-composer-send]`);
				await browser.wait(says(answer));
				// The title's request, had one been made.
				await new Promise((resolve) => setTimeout(resolve, 2_000));
			};
			const session = await browser.evaluate<SessionId>(
				`document.querySelector("${SESSION}").dataset.codingSession`,
			);
			const rename = (name: string) =>
				server.host.root(async (ctx) => {
					const place = await ctx.get(Workspace, { workspace: session });
					await withTicks(place, "rename")?.setName({ name }, ctx);
				}, context);
			await rename("My own name");
			await browser.wait(row("My own name"));
			await send("Fix it", "The export works on Safari now.");
			assert.equal(await browser.evaluate(row("My own name")), true);
			// Named by its first message again: titled at the next answer.
			await rename(words);
			await browser.wait(row("So the export thing"));
			await send("Merge it", "Merged.");
			await browser.wait(row("Safari export bug"));

			await browser.size(PHONE);
			await browser.reload();
			await browser.wait(says("Merged."));
			await browser.wait(says("Safari export bug"));
			await shot("phone");
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(server.errors, []);
		} finally {
			await page.close(context);
		}
	},
);
