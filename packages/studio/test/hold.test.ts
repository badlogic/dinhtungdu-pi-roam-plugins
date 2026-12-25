// Send held with a mouse, on a desktop: queued, once, whatever is in the field and whichever key a person gave Pi's
// Queue; at a project's home as well. Browser tests are skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// HOLD_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { openHeld, rest, SEND, SIGN, there, times, WORKS, waits } from "./held.ts";
import { FIELD } from "./pi.ts";

const options = { skip: BROWSER_SKIP, timeout: 45_000 };
const says = (words: string) =>
	`document.querySelector("[data-transcript]")?.innerText.includes(${JSON.stringify(words)}) === true`;

it("queues by a held mouse, on a desktop", options, async (t) => {
	const held = await openHeld(DESKTOP, t.signal);
	const { browser, write, said, shoot } = held;
	const mouse = async (type: string, at: { x: number; y: number }, button = "left") =>
		browser.call("Input.dispatchMouseEvent", { type, ...at, button, clickCount: 1 });
	const has = (selector: string) => browser.evaluate<boolean>(there(selector));
	try {
		await held.open(held.session);
		await write("Begin with this");
		const at = await held.middle("[data-composer-send]");
		await mouse("mousePressed", at);
		await browser.wait(there(WORKS));
		await mouse("mouseReleased", at);
		assert.equal(times(await said(), "Begin with this"), 1);

		// Slid off and let go elsewhere, it is nothing; let go in time, it is the press it always was.
		await write("Steer with this");
		await mouse("mousePressed", at);
		await browser.wait(there(SIGN));
		await mouse("mouseMoved", { x: at.x - 80, y: at.y });
		await browser.wait(`!(${there(SIGN)})`);
		await rest(500);
		await mouse("mouseReleased", { x: at.x - 80, y: at.y });
		assert.equal(await has("[data-composer-stop]"), false, "still written");
		await mouse("mousePressed", at);
		await mouse("mouseReleased", at);
		await browser.wait(says("Queued (steer)"));

		// Pi's menu is a right click away, as it was.
		await write("Queue this one");
		await mouse("mousePressed", at, "right");
		await mouse("mouseReleased", at, "right");
		await browser.wait(there('[data-composer-send-as="followUp"]'));
		await browser.escape();
		await browser.wait(`!(${there("[data-composer-send-menu]")})`);
		for (const scheme of ["dark", "light"] as const) {
			await browser.colorScheme(scheme);
			await rest(300);
			await mouse("mousePressed", at);
			await browser.wait(there(SIGN));
			await browser.evaluate(
				`(() => { const sign = document.querySelector("${SIGN}").cloneNode(true); sign.removeAttribute("data-studio-hold"); sign.id = "kept"; document.body.append(sign); sign.getAnimations({ subtree: true }).forEach((each) => { each.pause(); each.currentTime = 340; }); })()`,
			);
			await mouse("mouseMoved", { x: at.x - 80, y: at.y });
			await mouse("mouseReleased", { x: at.x - 80, y: at.y });
			await shoot(`desktop-sign-${scheme}`);
			await browser.evaluate(`document.querySelector("#kept").remove()`);
		}

		// Held, over Stop as it is let go: the agent goes on.
		await mouse("mousePressed", at);
		await browser.wait(there("[data-composer-stop]"));
		await mouse("mouseReleased", at);
		await browser.wait(waits("Queue this one"));
		assert.equal(await has(WORKS), true);
		assert.equal(await browser.evaluate(`document.activeElement.matches("[data-message]")`), true);

		// With the list of names open, as a tap would: what is written goes, and nothing is picked from the list.
		await write("And look at @s");
		await browser.wait(there("[data-message][data-popup-open]"));
		await mouse("mousePressed", at);
		await browser.wait(there("[data-composer-stop]"));
		await mouse("mouseReleased", at);
		await browser.wait(waits("And look at @s"));
		assert.equal(await has("[data-popup-open]"), false);

		await held.release();
		await browser.wait(says("And that."));
		await browser.wait(`!${says("Queued")}`);
		const end = await said();
		for (const words of ["Steer with this", "Queue this one", "And look at @s"])
			assert.equal(times(end, words), 1, words);
		assert.ok(end.indexOf("Steer with this") < end.indexOf("All done."));
		assert.ok(end.indexOf("Queue this one") > end.indexOf("All done."));
		await browser.wait(`!(${there(WORKS)})`);
		await browser.wait(`!document.querySelector("[data-composer-send]").hasAttribute("aria-describedby")`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});

it("queues from a project's home while its conversation works", options, async (t) => {
	const held = await openHeld(DESKTOP, t.signal, ["worktrees", "tasks"]);
	const { browser, write } = held;
	try {
		await held.open(held.shop);
		await browser.wait(there("[data-tung-home]"));
		await write("Begin with this");
		await browser.click("[data-composer-send]");
		await browser.wait(says("Begin with this"));
		await browser.wait(there(WORKS));
		await held.open(held.shop);
		await browser.wait(there(`[data-tung-box] ${WORKS}`));
		await write("Queue this one");
		const at = { ...(await held.middle("[data-tung-box] [data-composer-send]")), button: "left", clickCount: 1 };
		await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
		await browser.wait(there(SIGN));
		await browser.wait(waits("Queue this one"));
		await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
		assert.equal(await browser.evaluate(`document.querySelectorAll("[data-studio-waits]").length`), 1);
		assert.equal(await browser.evaluate(there(FIELD)), true);
		assert.equal(await browser.evaluate(there(SEND)), false);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});
