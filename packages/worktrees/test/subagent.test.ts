// The copy is the session's main conversation's: under a subagent's messages there is no button for it, whose sheet would
// speak to the subagent. WORKTREES_SHOTS=<folder> keeps a screenshot.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { CHIP, openShop, says, there } from "./pull-page.ts";

const READER = '[data-subagents-row="Cart reader"] button';
const count = (selector: string) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;

it("has its button under the main conversation alone", { skip: BROWSER_SKIP }, async () => {
	const { browser, shot, close } = await openShop("desktop", [
		callAnswer("codemode", {
			code: `await tools.pi__subagents__tools__spawn({ name: "Cart reader", task: "Read the cart." });`,
		}),
		"The cart is read.",
		"The cart is read.",
		"The cart is read.",
	]);
	try {
		await browser.type("[data-coding-session] [data-message]", "Have the cart read.");
		await browser.click("[data-coding-session] [data-composer-send]");
		await browser.wait(says("Cart reader"));
		await browser.wait(there("[data-subagents-summary]"));
		await browser.click("[data-subagents-summary]");
		await browser.wait(there(READER));
		await browser.click(READER);
		// Both message fields, the row under each with its model.
		await browser.wait(`${count("[data-message]")} === 2 && ${count("[data-providers-picker]")} === 2`);
		await shot("subagent");
		assert.equal(await browser.evaluate(count(CHIP)), 1);
		assert.equal(
			await browser.evaluate(
				`document.querySelector(${JSON.stringify(CHIP)}).getBoundingClientRect().left < innerWidth / 2`,
			),
			true,
			"under the main conversation",
		);
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});
