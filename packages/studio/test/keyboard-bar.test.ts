// An iPhone's own bar over its keyboard (up, down, a tick), which lies over the end of what it says is seen: nothing written
// in may stand under it. No browser here has one, so it is drawn, and the page is told what an iPhone tells it.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; STUDIO_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { chat } from "./chat-foot-world.ts";
import { together } from "./together.ts";

const { it, run } = together("An iPhone's bar over its keyboard", 2);

const TEXT = "[data-main-foot] [data-message]";
/** 47 high, over the last 36 of what is seen, as measured on Tung's phone (iOS 26). */
const IPHONE = `(() => {
	const has = CSS.supports.bind(CSS);
	CSS.supports = (...asked) => asked[0] === "-webkit-touch-callout" || has(...asked);
	window.keyboard = (covers, pushed = covers) => {
		Object.defineProperties(visualViewport, {
			height: { configurable: true, get: () => innerHeight - covers },
			offsetTop: { configurable: true, get: () => pushed },
		});
		document.querySelector("#bar")?.remove();
		if (covers > 0) {
			const bar = document.createElement("div");
			bar.id = "bar";
			bar.style.cssText = \`position: fixed; inset: \${innerHeight - covers + pushed - 36}px 19px auto; height: 47px; border-radius: 24px; background: #8889; z-index: 9999\`;
			document.body.append(bar);
		}
		visualViewport.dispatchEvent(new Event("resize"));
	};
})()`;
const covered = (selector: string) => `(() => {
	const one = [...document.querySelectorAll(${JSON.stringify(selector)})].findLast((each) => each.checkVisibility());
	const { left, top, width, height } = one.getBoundingClientRect();
	const at = (y) => document.elementFromPoint(left + width / 2, y);
	return !one.contains(at(top + height / 2)) || !one.contains(at(top + height - 2)) || top + height > innerHeight - 36;
})()`;
const seen = (selector: string) =>
	`[...document.querySelectorAll(${JSON.stringify(selector)})].some((each) => each.checkVisibility())`;
const rest = (ms: number) => new Promise((next) => setTimeout(next, ms));

it("has plus, microphone and Send to press over it", { skip: BROWSER_SKIP }, async () => {
	const { browser, close } = await chat();
	const clear = async (what: string) => {
		for (const button of ["[data-composer-attach]", "[data-tung-dictate]", "[data-composer-send]", TEXT])
			if (await browser.evaluate(seen(button)))
				assert.equal(await browser.evaluate(covered(button)), false, `${what}: ${button}`);
	};
	const shoot = async (name: string) => {
		if (process.env.STUDIO_SHOTS !== undefined)
			await browser.screenshot(`${process.env.STUDIO_SHOTS}/keyboard-bar-${name}.png`);
	};
	try {
		await browser.evaluate(IPHONE);
		await browser.click("[data-studio-write]");
		await rest(300);
		await browser.evaluate("keyboard(380)");
		await rest(900);
		await shoot("open");
		await clear("just opened");
		// The guess that it comes is over by now, and nothing goes back.
		await rest(600);
		await clear("a second later");
		await browser.type(TEXT, "One line\nand another\nand a third");
		await rest(400);
		await clear("written in");
		await shoot("written");

		// The page pushed up by less than all of the keyboard: it is brought up, and looked at again.
		await browser.evaluate(`(() => {
			window.brought = 0;
			Element.prototype.scrollIntoView = function () { if (this.matches("[data-main-foot]")) { brought++; keyboard(380); visualViewport.dispatchEvent(new Event("scroll")); } };
			keyboard(380, 350);
		})()`);
		await browser.wait("brought > 0");
		await rest(500);
		assert.equal(await browser.evaluate("brought"), 1);
		await clear("brought up");

		// Read on by a person, much later, it stays where they moved it.
		await rest(1_000);
		await browser.evaluate(
			`(() => { brought = 0; Object.defineProperty(visualViewport, "offsetTop", { configurable: true, get: () => 300 }); visualViewport.dispatchEvent(new Event("scroll")); })()`,
		);
		await rest(600);
		assert.equal(await browser.evaluate("brought"), 0);
		await browser.evaluate("keyboard(380)");

		// The recording's own buttons, in the same row.
		await browser.click("[data-tung-dictate]");
		await browser.wait(seen('[data-tung-dictation="send"]'));
		for (const end of ["discard", "use", "send"])
			assert.equal(await browser.evaluate(covered(`[data-tung-dictation="${end}"]`)), false, end);
		await browser.click('[data-tung-dictation="discard"]');
		await browser.click("[data-composer-send]");
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("and a third")`);
		await browser.evaluate("keyboard(0)");
		await browser.wait(`document.querySelector('[data-studio-chat="rest"]') !== null`);
		assert.equal(await browser.evaluate(`document.documentElement.hasAttribute("data-studio-keyboard-bar")`), false);
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

it("covers no other field either", { skip: BROWSER_SKIP }, async () => {
	const { browser, page, session, close } = await chat({ beside: ["dictation"] });
	const up = async (field: string, name: string) => {
		await browser.evaluate(IPHONE);
		await browser.evaluate(
			`[...document.querySelectorAll(${JSON.stringify(field)})].findLast((each) => each.checkVisibility()).focus()`,
		);
		await browser.evaluate("keyboard(380)");
		await rest(900);
		if (process.env.STUDIO_SHOTS !== undefined)
			await browser.screenshot(`${process.env.STUDIO_SHOTS}/keyboard-bar-${name}.png`);
		assert.equal(await browser.evaluate(covered(field)), false, name);
	};
	try {
		await page.open("/");
		const start = "[data-composer] [data-message]";
		await browser.wait(seen(start));
		await up(start, "home");
		assert.equal(await browser.evaluate(covered("[data-tung-dictate]")), false, "home's microphone");
		await page.open(`/at/w/${session}?app=${CodingApp}`);
		await browser.wait(seen("button[data-studio-title]"));
		await browser.click("button[data-studio-title]");
		await browser.wait(seen('[data-studio-act="pi.coding.rename"]'));
		await rest(500);
		await browser.click('[data-studio-act="pi.coding.rename"]');
		await browser.wait(seen("[role=dialog] input"));
		await up("[role=dialog] input", "rename");
		await page.open(`/at/w/${session}?app=${CodingApp}`);
		await browser.wait(seen(TEXT));
		// A sheet that ends where the page does, as one with a form.
		await browser.evaluate(`(() => {
			const sheet = document.createElement("div");
			sheet.style.cssText = "position: fixed; inset: auto 0 0; z-index: 99; background: #fff; padding-bottom: var(--safe-area-inset-bottom, 0px)";
			sheet.innerHTML = '<input id="last" style="width: 100%; height: 44px">';
			document.body.append(sheet);
		})()`);
		await up("#last", "sheet");
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});

run();
