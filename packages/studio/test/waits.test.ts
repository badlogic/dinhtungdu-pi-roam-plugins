// What waits over the message field on a desktop, with a mouse and by keys: changed in the field, dragged, moved, sent
// now and taken back; one the agent took meanwhile; a page that loads again; another page beside it. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; HOLD_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { it } from "node:test";
import { type SendPart, SessionMention } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { rest, there, times } from "./held.ts";
import { openWaits, says } from "./waits.ts";

const options = { skip: BROWSER_SKIP, timeout: 45_000 };

it("changes, moves and takes back what waits, on a desktop", options, async (t) => {
	const waits = await openWaits(DESKTOP, t.signal);
	const { browser, held, lines, text, press, queue, shoot, stand } = waits;
	try {
		await waits.begin();
		assert.equal(await browser.evaluate(there("[data-studio-waiting]")), false, "nothing waits, nothing stands");
		await queue("Tell me what is left");
		await stand("Tell me what is left");
		await shoot("one");
		await queue("Write the changelog, and leave out what nobody but us will ever notice in it, however long it took");
		await queue("Run the tests once more");
		const [first = "", second = "", third = ""] = await lines();
		assert.deepEqual([first, third], ["Tell me what is left", "Run the tests once more"]);
		// Each stands in one place: the chat has none of them.
		assert.equal(
			await browser.evaluate(
				`[...document.querySelectorAll('[data-row-key^="q:"]')].every((row) => row.getBoundingClientRect().height === 0)`,
			),
			true,
		);
		await shoot("three");
		assert.deepEqual(await waits.aligned(), [0, 0]);

		// Dragged by its handle, over the first.
		const from = await held.middle(`${waits.line(3)} [data-studio-grip]`);
		const to = await held.middle(waits.line(1));
		const mouse = (type: string, y: number) =>
			browser.call("Input.dispatchMouseEvent", { type, x: from.x, y, button: "left", buttons: 1, clickCount: 1 });
		await mouse("mousePressed", from.y);
		await mouse("mouseMoved", (from.y + to.y) / 2);
		await mouse("mouseMoved", to.y);
		await shoot("dragged");
		await mouse("mouseReleased", to.y);
		await stand(third, first, second);
		// By its handle's keys, and by its menu.
		await browser.evaluate(
			`document.querySelector(${JSON.stringify(`${waits.line(1)} [data-studio-grip]`)}).focus()`,
		);
		await waits.key("ArrowDown");
		await stand(first, third, second);
		await waits.does(3, "up", () => shoot("menu"));
		await stand(first, second, third);

		// Changed in the field, where something stood already: that is there again after.
		await browser.type("[data-message]", "A thought of my own");
		await press(`${waits.line(2)} [data-studio-change]`);
		await browser.wait(`${text} === ${JSON.stringify(second)}`);
		await shoot("changing");
		await browser.escape();
		await browser.wait(`${text} === "A thought of my own"`);
		await press(`${waits.line(2)} [data-studio-change]`);
		await browser.wait(`${text} === ${JSON.stringify(second)}`);
		await waits.write("Write the changelog");
		await waits.key("Enter");
		await stand(first, "Write the changelog", third);
		await browser.wait(`${text} === "A thought of my own"`);

		// A page that loads again is still at it, and what Send sends goes in its place, as a key that queues would.
		await press(`${waits.line(1)} [data-studio-change]`);
		await browser.wait(`${text} === ${JSON.stringify(first)}`);
		await waits.write("Tell me what is left to do");
		await browser.reload();
		await browser.wait(there("[data-edited]"));
		await browser.wait(`${text} === "Tell me what is left to do"`);
		await press("[data-composer-send]");
		await stand("Tell me what is left to do", "Write the changelog", third);
		await browser.wait(`${text} === "A thought of my own"`);

		// Taken back: beside words of one's own its own are kept for a moment, and into an empty field they go at once.
		await press(`${waits.line(3)} [data-studio-take-back]`);
		await browser.wait(there("[data-studio-taken-back]"));
		await shoot("taken-back");
		await stand("Tell me what is left to do", "Write the changelog");
		await press("[data-studio-taken-back] button");
		await browser.wait(`${text}.includes("A thought of my own") && ${text}.includes(${JSON.stringify(third)})`);
		await waits.write("");
		await press(`${waits.line(2)} [data-studio-take-back]`);
		await browser.wait(`${text} === "Write the changelog"`);
		await stand("Tell me what is left to do");

		// Sent now, it goes into the work, and stands in the chat as Pi has it.
		await waits.does(1, "now");
		await browser.wait(says("Queued (steer)"));
		assert.equal(await browser.evaluate(there("[data-studio-waits]")), false);
		await held.release();
		await browser.wait(says("All done."));
		await browser.wait(`!${says("Queued")}`);
		const end = await held.said();
		assert.equal(times(end, "Tell me what is left to do"), 1);
		assert.ok(end.indexOf("Tell me what is left to do") < end.indexOf("All done."));
		for (const words of ["Write the changelog", third]) assert.equal(times(end, words), 0, words);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});

it("says when the agent has taken the one being changed, and sends nothing twice", options, async (t) => {
	const waits = await openWaits(DESKTOP, t.signal);
	const { browser, held, press, queue, stand, text, shoot } = waits;
	try {
		await waits.begin();
		await queue("Look at the cart");
		await press(`${waits.line(1)} [data-studio-change]`);
		await browser.wait(`${text} === "Look at the cart"`);
		await waits.write("Look at the cart on a phone");
		await held.release();
		await browser.wait(there("[data-studio-late]"));
		await browser.wait(says("And that."));
		await shoot("too-late");
		assert.equal(
			await browser.evaluate(`document.querySelector("[data-studio-late]").textContent`),
			"Pi has that one already. This would be a new message.",
		);
		assert.equal(await browser.evaluate(text), "Look at the cart on a phone", "nothing written is lost");
		assert.equal(times(await held.said(), "Look at the cart"), 1);
		// Left, it is gone; the field is as it was.
		await press("[data-studio-discard]");
		await browser.wait(`${text} === "" && !${there("[data-studio-waiting]")}`);
		assert.equal(times(await held.said(), "Look at the cart"), 1);
		await stand();
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});

it("keeps what waits when the agent fails, until a press goes on, on a phone", options, async (t) => {
	const waits = await openWaits(PHONE, t.signal);
	const { browser, held, press, queue, stand, shoot } = waits;
	try {
		await waits.begin();
		await queue("Look at the cart");
		await queue("And at the footer");
		await held.model.goes();
		await held.release();
		await browser.wait(there("[data-studio-stopped]"));
		await stand("Look at the cart", "And at the footer");
		await browser.evaluate("document.activeElement.blur()");
		await shoot("stopped");
		await held.model.comes();
		await rest(500);
		assert.equal(times(await held.said(), "Look at the cart"), 0, "nothing goes by itself");
		await press("[data-studio-go-on]");
		await browser.wait(says("Back at it."));
		await stand();
		for (const words of ["Look at the cart", "And at the footer"])
			assert.equal(times(await held.said(), words), 1, words);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});

it("shows on one device what another does, and gives the words back when the agent is stopped", options, async (t) => {
	const waits = await openWaits(PHONE, t.signal);
	const { browser, held, press, queue, stand, text } = waits;
	try {
		await waits.begin();
		await queue("Look at the cart");
		await queue("And at the footer");
		const [first = 0, second = 0] = await waits.ids();
		await waits.elsewhere((line, ctx) => line.order!({ items: [second, first] }, ctx));
		await stand("And at the footer", "Look at the cart");
		await waits.elsewhere((line, ctx) => line.change!({ item: first, parts: ["Look at the cart, please"] }, ctx));
		await stand("And at the footer", "Look at the cart, please");
		// What it names is a chip in the field again, and named still once it is changed.
		const pay = { kind: "mention", type: SessionMention.name, subject: { session: held.session }, label: "Pay" };
		await waits.elsewhere((line, ctx) => line.change!({ item: second, parts: ["See ", pay as SendPart] }, ctx));
		await stand("See @Pay", "Look at the cart, please");
		await press(`${waits.line(1)} [data-studio-change]`);
		await browser.wait(there("[data-message] [data-chip-id]"));
		await browser.call("Input.insertText", { text: " again" });
		await press("[data-composer-send]");
		await stand("See @Pay again", "Look at the cart, please");
		await press(`${waits.line(1)} [data-studio-change]`);
		await browser.wait(there("[data-message] [data-chip-id]"));
		await press("[data-studio-leave]");
		await browser.wait(there("[data-composer-stop]"));
		await waits.elsewhere((line, ctx) => line.change!({ item: second, parts: ["And at the footer"] }, ctx));
		await stand("And at the footer", "Look at the cart, please");

		await press("[data-composer-stop]");
		await stand();
		await browser.wait(`${text}.includes("And at the footer") && ${text}.includes("Look at the cart, please")`);
		assert.equal(times(await held.said(), "footer"), 0);
		assert.deepEqual(browser.errors, []);
	} finally {
		await held.close();
	}
});
