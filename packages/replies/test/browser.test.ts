// The replies as a person meets them: a session in Coding, an answer, the pills above the box, a press, the send.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; REPLIES_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BOX = "[data-coding-session] [data-message]";
const PILLS = `[...document.querySelectorAll("[data-tung-replies] button")]`;
const labels = `${PILLS}.map((pill) => pill.textContent)`;
const shows = (...texts: string[]) => `JSON.stringify(${labels}) === ${JSON.stringify(JSON.stringify(texts))}`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const press = (label: string) => `${PILLS}.find((pill) => pill.textContent === ${JSON.stringify(label)}).click()`;

const FIRST = JSON.stringify([
	{ label: "Commit it", message: "Commit the cart fix." },
	{ label: "Test it on a phone", message: "Test the cart drawer at phone size and show me the screenshots." },
	{ label: "Now fix the footer", message: "Now fix the footer overlap I mentioned first." },
	{ label: "Show me the whole diff first", message: "Show me the whole diff before you commit." },
]);
const SECOND = JSON.stringify([{ label: "Push it", message: "Push the commit to main." }]);

it("offers replies after an answer, writes the pressed one, and takes them away", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "dark" },
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.REPLIES_SHOTS === undefined) return;
		// The transcript's words fade in.
		await new Promise((resolve) => setTimeout(resolve, 1_200));
		await browser.screenshot(join(process.env.REPLIES_SHOTS, `${name}.png`));
	};
	try {
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
		const root = await browser.evaluate<WorkspaceId>(
			`document.querySelector("[data-coding-rail]").dataset.codingRail`,
		);
		const script = [
			"The cart drawer no longer flickers. Shall I commit it, or test it on a phone first?",
			FIRST,
			"Committed as 3f2a91c.",
			SECOND,
			"Pushed.",
			"[]",
		];
		const provider = await testModelProvider(server, { workspace: root, by: page.as, script }, context);
		await server.host.root(async (ctx) => {
			const by = { kind: "person", person: page.as.person } as const;
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const input = { workspace: root, name: "Cart drawer flicker", input: { model }, by };
			await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, input, ctx);
		}, context);

		// From Coding's sidebar into the session.
		const row = `[...document.querySelectorAll("[data-coding-sidebar] a")].find((a) => a.textContent.includes("Cart drawer flicker"))`;
		await browser.wait(`${row} !== undefined`);
		await browser.evaluate(`${row}.click()`);
		await browser.type(BOX, "Fix the footer overlap and the cart flicker.");
		assert.equal(await browser.evaluate(`document.querySelector("[data-tung-replies]") === null`), true);
		await browser.click("[data-coding-session] [data-composer-send]");
		const first = shows("Commit it", "Test it on a phone", "Now fix the footer", "Show me the whole diff first");
		await browser.wait(first);
		const above = async () => {
			const [pills, field] = [await browser.box("[data-tung-replies]"), await browser.box("[data-composer-field]")];
			assert.ok(pills.y + pills.height <= field.y, "the pills stand above the box");
			assert.ok(pills.x >= field.x && pills.x + pills.width <= field.x + field.width + 1, "and within it");
		};
		await above();
		await shot("desktop");

		// Kept over a reload, and on a phone.
		await browser.size(PHONE);
		await browser.reload();
		await browser.wait(first);
		await above();
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
		await shot("phone");
		await browser.size(DESKTOP);

		// A press writes the message and sends nothing.
		await browser.evaluate(press("Commit it"));
		await browser.wait(`document.querySelector(${JSON.stringify(BOX)}).textContent.includes("Commit the cart fix.")`);
		await browser.wait(shows("Test it on a phone", "Now fix the footer", "Show me the whole diff first"));
		await shot("written");
		assert.equal(await browser.evaluate(says("Committed as")), false);

		// The send takes them away; the next answer brings its own.
		await browser.click("[data-coding-session] [data-composer-send]");
		await browser.wait(says("Committed as 3f2a91c."));
		await browser.wait(shows("Push it"));

		// An answer with nothing left to say has none.
		await browser.evaluate(press("Push it"));
		await browser.click("[data-coding-session] [data-composer-send]");
		await browser.wait(says("Pushed."));
		await browser.wait(`document.querySelector("[data-tung-replies]") === null`);
		await shot("none");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	} finally {
		await page.close(context);
	}
});
