// What waits over the message field, under a finger on a phone: a press opens one in the field, a hold of Send puts it
// back in its place, a finger drags one by its handle, and the rest is in a sheet. In a file of its own, as a page
// behind another doesn't answer a finger. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; HOLD_SHOTS=<folder>
// keeps pictures.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { there, times } from "./held.ts";
import { openWaits, says } from "./waits.ts";

it("changes, drags and sends what waits by finger, on a phone", { skip: BROWSER_SKIP, timeout: 60_000 }, async (t) => {
	const waits = await openWaits(PHONE, t.signal);
	const { browser, held, queue, stand, text, shoot, line } = waits;
	const touch = (type: string, points: readonly { x: number; y: number }[]) =>
		browser.call("Input.dispatchTouchEvent", { type, touchPoints: points });
	const tap = async (selector: string) => {
		await touch("touchStart", [await held.middle(selector)]);
		await touch("touchEnd", []);
	};
	const long = "Then write the changelog, and leave out what nobody but us will ever notice";
	try {
		await waits.begin();
		await queue("Tell me what is left");
		await queue(long);
		await queue("Run the tests once more");
		await browser.evaluate("document.activeElement.blur()");
		await shoot("three");
		assert.deepEqual(await waits.aligned(), [0, 0]);
		// Everything answers a finger over 40 and more, and nothing is wider than the screen.
		const sizes = await browser.evaluate<{ least: number; wide: boolean }>(
			`({ least: Math.min(...[...document.querySelectorAll("[data-studio-waiting] button")].flatMap((each) => { const { width, height } = each.getBoundingClientRect(); return [width, height]; })), wide: document.documentElement.scrollWidth > innerWidth })`,
		);
		assert.ok(sizes.least >= 40, `${sizes.least}`);
		assert.equal(sizes.wide, false);

		// Up by its handle: the chat behind stays where it is.
		const from = await held.middle(`${line(3)} [data-studio-grip]`);
		const to = await held.middle(line(1));
		await touch("touchStart", [from]);
		for (const part of [0.3, 0.7, 1]) await touch("touchMove", [{ x: from.x, y: from.y + (to.y - from.y) * part }]);
		await browser.wait(there("[data-dragged]"));
		await shoot("dragged");
		await touch("touchEnd", []);
		await stand("Run the tests once more", "Tell me what is left", long);
		// Taken from the finger, as by a call that comes in: all stay.
		await touch("touchStart", [from]);
		await touch("touchMove", [to]);
		await touch("touchCancel", []);
		await stand("Run the tests once more", "Tell me what is left", long);

		await tap(`${line(2)} [data-studio-change]`);
		await browser.wait(`${text} === "Tell me what is left"`);
		assert.equal(await browser.evaluate(`document.activeElement?.matches("[data-message]") === true`), true);
		await browser.call("Input.insertText", { text: " to do" });
		await shoot("changing");
		// Held, as one that queues: it is queued already.
		const send = await held.middle("[data-composer-send]");
		await touch("touchStart", [send]);
		await stand("Run the tests once more", "Tell me what is left to do", long);
		await touch("touchEnd", []);
		await browser.wait(`${text} === ""`);
		assert.equal(await browser.evaluate(there("[data-composer-send-menu]")), false);
		// Opened and left as it was, a tap on Send only closes it.
		await tap(`${line(1)} [data-studio-change]`);
		await browser.wait(`${text} === "Run the tests once more"`);
		await tap("[data-composer-send]");
		await browser.wait(`${text} === "" && !${there("[data-edited]")}`);
		await stand("Run the tests once more", "Tell me what is left to do", long);

		await waits.does(2, "up", () => shoot("sheet"));
		await stand("Tell me what is left to do", "Run the tests once more", long);
		await browser.wait(`!${there("[data-studio-waiting-sheet]")}`);
		await tap(`${line(3)} [data-studio-take-back]`);
		await browser.wait(`${text} === ${JSON.stringify(long)}`);
		await stand("Tell me what is left to do", "Run the tests once more");
		await waits.write("");
		await waits.does(1, "now");
		await browser.wait(says("Queued (steer)"));
		await stand("Run the tests once more");
		await held.release();
		await browser.wait(says("And that."));
		await browser.wait(`!${there("[data-studio-waiting]")} && !${says("Queued")}`);
		const end = await held.said();
		assert.ok(end.indexOf("Tell me what is left to do") < end.indexOf("All done."));
		assert.ok(end.indexOf("Run the tests once more") > end.indexOf("All done."));
		for (const words of ["Tell me what is left", "Run the tests once more"])
			assert.equal(times(end, words), 1, words);
		assert.equal(times(end, long), 0);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});
