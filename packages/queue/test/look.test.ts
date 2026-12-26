// What waits, in Pi's own look and in Studio's, on a desktop and a phone: lines of one size whose signs stand over the
// field's first button and whose crosses over its last; and the sign over a held Send. And an edit begun while the queue
// was Studio's own goes on. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; HOLD_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { SIGN, there } from "./held.ts";
import { openWaits } from "./waits.ts";

const options = { skip: BROWSER_SKIP, timeout: 45_000 };

for (const viewport of [DESKTOP, PHONE])
	for (const beside of [[], ["studio"]]) {
		const where = `${viewport.phone ? "a phone" : "a desktop"}, ${beside.length === 0 ? "by itself" : "with Studio"}`;
		it(`stands over the field in one line with it, on ${where}`, options, async (t) => {
			const waits = await openWaits(viewport, t.signal, beside);
			const { browser, held, queue } = waits;
			const name = beside[0] ?? "alone";
			try {
				await waits.begin();
				await queue("Tell me what is left");
				await queue(
					"Then write the changelog, and leave out what nobody but us will ever notice in it, however long",
				);
				await held.opened();
				assert.deepEqual(await waits.aligned(), [0, 0]);
				assert.equal(await browser.evaluate("document.documentElement.scrollWidth > innerWidth"), false);
				const heights = `[...document.querySelectorAll("[data-queue-waits]")].map((line) => line.offsetHeight)`;
				assert.deepEqual(await browser.evaluate(heights), viewport.phone ? [44, 44] : [32, 32]);
				await waits.shoot(`look-${name}`);

				await held.write("And this one");
				const at = { ...(await held.middle("[data-composer-send]")), button: "left", clickCount: 1 };
				await browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
				await browser.wait(there(SIGN));
				await browser.evaluate(
					`document.querySelector("${SIGN}").getAnimations({ subtree: true }).forEach((each) => { each.pause(); each.currentTime = 340; })`,
				);
				await held.shoot(`${viewport.phone ? "phone" : "desktop"}-hold-${name}`);
				await browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
				assert.deepEqual(browser.errors, []);
			} finally {
				await held.close();
			}
		});
	}

it("goes on with an edit begun while the queue was a part of Studio", options, async (t) => {
	const waits = await openWaits(DESKTOP, t.signal);
	const { browser, held, press, queue, stand, text } = waits;
	try {
		await waits.begin();
		await queue("Look at the cart");
		await browser.type("[data-message]", "A thought of my own");
		await press(`${waits.line(1)} [data-queue-change]`);
		await browser.wait(`${text} === "Look at the cart"`);
		await waits.write("Look at the cart, please");
		// As that version left it on this device.
		const moved = await browser.evaluate<number>(`(() => {
			const names = Object.keys(localStorage).filter((name) => name.includes("tung.queue.edited"));
			for (const name of names) {
				localStorage.setItem(name.replace("tung.queue.edited", "tung.studio.edited"), localStorage.getItem(name));
				localStorage.removeItem(name);
			}
			return names.length;
		})()`);
		assert.equal(moved, 1);
		await browser.reload();
		await browser.wait(there("[data-edited]"));
		await browser.wait(`${text} === "Look at the cart, please"`);
		await press("[data-composer-send]");
		await stand("Look at the cart, please");
		await browser.wait(`${text} === "A thought of my own"`);
		// Once: it isn't found there again.
		await browser.reload();
		await browser.wait(there("[data-queue-waits]"));
		assert.equal(await browser.evaluate(there("[data-edited]")), false);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});
