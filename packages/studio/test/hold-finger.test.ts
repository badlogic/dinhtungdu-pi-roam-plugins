// Send under a finger, on a phone: a tap steers the agent at work, a hold queues, once, and lifting the finger does
// nothing more. In a file of its own, as a page behind another doesn't answer a finger. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; HOLD_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { openHeld, rest, SEND, SIGN, there, times, WORKS } from "./held.ts";
import { FIELD } from "./pi.ts";

const options = { skip: BROWSER_SKIP, timeout: 45_000 };

it("queues by a held finger, on a phone", options, async (t) => {
	const held = await openHeld(PHONE, t.signal);
	const { browser, write, said, shoot } = held;
	const touch = (type: string, points: readonly { x: number; y: number }[]) =>
		browser.call("Input.dispatchTouchEvent", { type, touchPoints: points });
	const has = (selector: string) => browser.evaluate<boolean>(there(selector));
	const text = () => browser.evaluate<string>(`document.querySelector(${JSON.stringify(FIELD)}).textContent.trim()`);
	const written = `document.querySelector("[data-composer]").matches(":not([data-empty])")`;
	const focused = () => browser.evaluate<boolean>(`document.activeElement?.matches("[data-message]") === true`);
	try {
		await held.open(held.session);
		await browser.evaluate(
			`window.buzzed = 0; Object.defineProperty(navigator, "vibrate", { configurable: true, value: () => { window.buzzed++; return true; } })`,
		);
		// Nothing written: nothing to hold.
		await browser.wait(there("[data-composer-send]"));
		const at = await held.middle("[data-composer-send]");
		await touch("touchStart", [at]);
		await rest(700);
		await touch("touchEnd", []);
		assert.equal(await has("[data-composer-send-menu]"), false);

		// Nobody at work: held, it is sent, and no sign says otherwise.
		await write("Begin with this");
		await touch("touchStart", [at]);
		await rest(300);
		assert.equal(await has(SIGN), false, "no sign with nobody at work");
		await browser.wait(`!(${written})`);
		await touch("touchEnd", []);
		await browser.wait(there(WORKS));
		assert.equal(await browser.evaluate("window.buzzed"), 0);
		assert.equal(times(await said(), "Begin with this"), 1);

		// Stop stands where Send was: held, it stops nobody.
		await browser.wait(there("[data-composer-stop]"));
		await touch("touchStart", [at]);
		await rest(700);
		await touch("touchEnd", []);
		await rest(200);
		assert.equal(await has(WORKS), true);

		// Off the button before the time is up: nothing at all.
		await write("Queue this one");
		await touch("touchStart", [at]);
		await browser.wait(there(SIGN));
		await touch("touchMove", [{ x: at.x - 90, y: at.y - 60 }]);
		await browser.wait(`!(${there(SIGN)})`);
		await rest(500);
		await touch("touchEnd", []);
		await rest(100);
		assert.equal(await text(), "Queue this one");

		// The sign, for the pictures as it is just before the time is up.
		for (const scheme of ["dark", "light"] as const) {
			await browser.colorScheme(scheme);
			await rest(300);
			await touch("touchStart", [at]);
			await browser.wait(there(SIGN));
			await browser.evaluate(
				`document.querySelector("${SIGN}").getAnimations({ subtree: true }).forEach((each) => { each.pause(); each.currentTime = 340; })`,
			);
			await browser.evaluate(
				`(() => { const sign = document.querySelector("${SIGN}").cloneNode(true); sign.removeAttribute("data-studio-hold"); sign.id = "kept"; sign.style.setProperty("--hold", "400ms"); document.body.append(sign); sign.getAnimations({ subtree: true }).forEach((each) => { each.pause(); each.currentTime = 340; }); })()`,
			);
			await touch("touchCancel", []);
			await shoot(`phone-sign-${scheme}`);
			await browser.evaluate(`document.querySelector("#kept").remove()`);
		}
		assert.equal(await text(), "Queue this one", "a press taken away sends nothing");

		// Held: it waits, once; the finger lifted over Stop stops nobody, and the field keeps the keyboard.
		assert.equal(await focused(), true);
		assert.match(
			await browser.evaluate<string>(
				`document.getElementById(document.querySelector("${SEND}").getAttribute("aria-describedby")).textContent`,
			),
			/hold to queue/i,
		);
		await touch("touchStart", [at]);
		await browser.wait(there("[data-composer-stop]"));
		await touch("touchEnd", []);
		await rest(400);
		assert.equal(await browser.evaluate("window.buzzed"), 1);
		assert.equal(await focused(), true, "the field keeps the focus");
		assert.equal(await browser.evaluate<string>("getSelection().toString()"), "");
		assert.equal(await has("[data-composer-send-menu]"), false);
		assert.equal(await has(WORKS), true, "the agent still works");
		await browser.wait(`document.querySelector("[data-transcript]").innerText.includes("Queued (follow-up)")`);
		await shoot("phone-queued");

		// A word the keyboard still holds on to goes too, and leaves the field.
		await write("Half ");
		await browser.call("Input.imeSetComposition", { text: "writ", selectionStart: 4, selectionEnd: 4 });
		assert.equal(await has("[data-composing]"), true);
		await touch("touchStart", [at]);
		await browser.wait(there("[data-composer-stop]"));
		await touch("touchEnd", []);
		await browser.wait(`document.querySelector("[data-transcript]").innerText.includes("Half writ")`);
		assert.equal(await text(), "");
		assert.equal(await focused(), true);

		// A tap, as ever: into the work under way.
		await write("Steer with this");
		await touch("touchStart", [at]);
		await touch("touchEnd", []);
		await browser.wait(`document.querySelector("[data-transcript]").innerText.includes("Queued (steer)")`);

		await held.release();
		await browser.wait(`document.querySelector("[data-transcript]").innerText.includes("And that.")`);
		await browser.wait(`!document.querySelector("[data-transcript]").innerText.includes("Queued")`);
		const end = await said();
		for (const words of ["Queue this one", "Half writ", "Steer with this"]) assert.equal(times(end, words), 1, words);
		assert.ok(end.indexOf("Steer with this") < end.indexOf("All done."), "the tap went into the run");
		assert.ok(end.indexOf("Queue this one") > end.indexOf("All done."), "the hold waited for its end");

		// Where a session is begun, no agent works yet: held, it begins, and the page that comes under the finger is
		// left alone.
		await held.open(held.shop);
		await browser.wait(there("[data-coding-start-composer]"));
		await write("Begin another");
		await touch("touchStart", [await held.middle("[data-composer-send]")]);
		await browser.wait(`location.pathname.split("/").length > 4 && ${there("[data-transcript]")}`);
		await touch("touchEnd", []);
		await browser.wait(`document.querySelector("[data-transcript]").innerText.includes("Begin another")`);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});
