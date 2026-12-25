// Pi's own Settings of an automation: its plan stands there and is changed there, between Pi's name and Pi's Delete. On a
// phone and a desktop, with and without Studio. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// AUTOMATIONS_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { Store } from "../store.ts";
import { openShop, STILL, STUDIO, there } from "./shop.ts";

const walk = (viewport: Viewport, studio: boolean) => {
	const name = `${viewport.phone ? "phone" : "desktop"}${studio ? "-studio" : ""}`;
	it(`has its plan on a ${name}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async (t) => {
		const { page, shot, seed, project } = await openShop({
			viewport,
			colorScheme: viewport.phone ? "light" : "dark",
			beside: studio ? [STUDIO] : [],
		});
		const { browser, server } = page;
		let closing: Promise<void> | undefined;
		const close = () => {
			closing ??= page.close(context);
			return closing;
		};
		t.signal.addEventListener("abort", () => void close());
		const now = (thing: string) =>
			server.host.root(async (ctx) => {
				const row = (await (await ctx.get(Store, {})).rows.one.page({ thing: thing as never }, 1, ctx)).items[0];
				assert.ok(row !== undefined);
				return row.now;
			}, context);
		try {
			const { fresh } = await seed();
			await page.open(`/at/w/${project}/t/${fresh}/-/~settings?app=${CodingApp}`);
			await browser.wait(there('[data-things-thing-settings] [data-automation-form="change"]'));
			await browser.wait(STILL);
			assert.equal(await browser.evaluate(there("[data-automation-save]")), false, "nothing to save yet");
			assert.equal(await browser.evaluate(there("[data-automation-name]")), false, "the name is Pi's");
			await shot(`settings-${name}`);
			await browser.type("[data-automation-prompt]", " And the queue.");
			await browser.click('[data-automation-kind="daily"]');
			await browser.wait(there("[data-automation-save]:not([disabled])"));
			await browser.wait(STILL);
			await shot(`settings-changed-${name}`);
			assert.ok(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"));
			await browser.click("[data-automation-save]");
			await browser.wait(`!${there("[data-automation-save]")}`);
			const saved = await now(fresh);
			assert.equal(saved.when.kind, "daily");
			assert.ok(saved.prompt.includes("And the queue."));

			// Changed elsewhere, it says so here.
			await server.host.root(async (ctx) => {
				const change = { when: { kind: "every", minutes: 120 } } as const;
				await (await ctx.get(Store, {})).change({ thing: fresh, change, at: Date.now() }, ctx);
			}, context);
			await browser.wait(`document.querySelector("[data-automation-every]")?.value === "2"`);
			assert.deepEqual(browser.errors, []);
		} finally {
			await close();
		}
	});
};

describe("its Settings in Pi", { concurrency: 2 }, () => {
	for (const viewport of [PHONE, DESKTOP]) for (const studio of [false, true]) walk(viewport, studio);
});
