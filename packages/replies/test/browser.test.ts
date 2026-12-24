// The replies as a person meets them: a session in Coding, an answer, the pills above the box, a press.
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
const press = (text: string, altKey = false) =>
	`${PILLS}.find((pill) => pill.textContent === ${JSON.stringify(text)}).dispatchEvent(new MouseEvent("click", { bubbles: true, altKey: ${altKey} }))`;

const REPLIES = [
	"Commit it",
	"Test it on a phone first",
	"Now fix the footer overlap",
	"Show me the whole diff before you commit",
];

it("offers replies after an answer, sends the pressed one, and takes them away", { skip: BROWSER_SKIP }, async () => {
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
		// The test model answers by how many answers a request holds: the replies' request, holding none, always gets
		// the first text, so the session's own first answer is that list too.
		const script = [
			JSON.stringify(REPLIES),
			"The cart drawer no longer flickers. Shall I commit it, or test it on a phone first?",
			"Committed as 3f2a91c.",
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
		const send = () => browser.click("[data-coding-session] [data-composer-send]");
		await send();
		const all = shows(...REPLIES);
		await browser.wait(all);
		await browser.type(BOX, "Go on.");
		await send();
		await browser.wait(says("Shall I commit it"));
		await browser.wait(all);
		const above = async () => {
			const [pills, field] = [await browser.box("[data-tung-replies]"), await browser.box("[data-composer-field]")];
			assert.ok(pills.y + pills.height <= field.y, "the pills stand above the box");
			const invite = await browser.box("[data-coding-here]");
			assert.ok(invite.y >= pills.y && invite.y + invite.height <= field.y, "the invite icon stands in their row");
			assert.ok(pills.x >= field.x && pills.x + pills.width <= field.x + field.width + 1, "and within it");
		};
		await above();
		const line = await browser.box("[data-tung-replies] fieldset");
		assert.ok(line.x + line.width <= (await browser.box("[data-coding-here]")).x, "clear of it");
		// One row, narrower than its pills in a small window, that a mouse's wheel scrolls to its end.
		const tops = `new Set(${PILLS}.map((pill) => pill.getBoundingClientRect().top)).size`;
		assert.equal(await browser.evaluate(tops), 1);
		await shot("desktop");

		// Kept over a reload, and on a phone.
		await browser.size(PHONE);
		await browser.reload();
		await browser.wait(all);
		await above();
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
		assert.equal(await browser.evaluate(tops), 1);
		await shot("phone");
		const scrolled = await browser.evaluate<boolean>(
			`(() => { const row = document.querySelector("[data-tung-replies] fieldset"); row.dispatchEvent(new WheelEvent("wheel", { deltaY: 2000, bubbles: true })); return row.scrollLeft > 0 && ${PILLS}.at(-1).getBoundingClientRect().right <= row.getBoundingClientRect().right; })()`,
		);
		assert.equal(scrolled, true, "the last pill comes into sight");
		await shot("phone-end");
		await browser.size(DESKTOP);

		// With Alt, a press writes the reply into the box and sends nothing.
		const box = `document.querySelector(${JSON.stringify(BOX)}).textContent`;
		await browser.evaluate(press("Test it on a phone first", true));
		await browser.wait(`${box}.includes("Test it on a phone first")`);
		await shot("written");
		assert.equal(await browser.evaluate(says("Committed as")), false);

		// A press sends it, keeps what is in the box, and the replies go until the next answer brings its own.
		await browser.evaluate(
			`new MutationObserver(() => { if (document.querySelector("[data-tung-replies]") === null) window.wentAway = true; }).observe(document.body, { childList: true, subtree: true })`,
		);
		await browser.evaluate(press("Commit it"));
		await browser.wait(says("Committed as 3f2a91c."));
		await browser.wait(all);
		assert.equal(await browser.evaluate("window.wentAway"), true);
		assert.equal(await browser.evaluate(`${box}.includes("Test it on a phone first")`), true);
		await shot("sent");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	} finally {
		await page.close(context);
	}
});
