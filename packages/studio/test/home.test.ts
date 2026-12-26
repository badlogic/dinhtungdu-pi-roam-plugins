// Home with something of every app in it, with a little and with nothing, as a person finds it: what is listed, and that
// each row opens where it belongs. HOME_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { AutomationsApp } from "../../automations/contract.ts";
import { TutorApp } from "../../tutor/contract.ts";
import { type HomeWorld, homeWorld, much } from "./home-world.ts";
import { sized } from "./pi.ts";
import { together } from "./together.ts";

const { it, run } = together("Home", 2);
const HOME = "[data-studio-home]";
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
/** The names under each heading, as they stand. */
const LISTED = `Object.fromEntries([...document.querySelectorAll("${HOME} [data-studio-group]")].map((group) => [group.dataset.studioGroup, [...group.querySelectorAll("[data-studio-name]")].map((name) => name.textContent)]))`;
const listed = ({ browser }: HomeWorld) => browser.evaluate<Record<string, readonly string[]>>(LISTED);
const has = (group: string, name: string) =>
	`(${LISTED}[${JSON.stringify(group)}] ?? []).includes(${JSON.stringify(name)})`;
const HEADINGS = `[...document.querySelectorAll("${HOME} h2")].filter((one) => one.closest("[data-studio-group]")).map((one) => one.textContent)`;
/** Goes home as a person does: by the bar. */
const goHome = async ({ browser }: HomeWorld) => {
	await browser.click('[data-studio-app="tung.studio.home"]');
	await browser.wait(there(`${HOME} [data-studio-group]`));
};

for (const viewport of [DESKTOP, PHONE])
	it(
		`lists what there is of every app, and opens each where it belongs, on ${sized(viewport)}`,
		{ skip: BROWSER_SKIP },
		async () => {
			const world = await homeWorld({ viewport });
			const { browser, page } = world;
			try {
				const made = await much(world);
				await page.open("/");
				await browser.wait(has("needs", "storefront"));
				await browser.wait(has("needs", "Book the dentist"));
				await browser.wait(has("needs", "Weekly report"));
				await browser.wait(has("now", "bakery"));
				await browser.wait(has("next", "Rust ownership"));
				const all = await listed(world);
				assert.deepEqual([...(all.needs ?? [])].sort(), ["Book the dentist", "Weekly report", "storefront"]);
				assert.deepEqual(
					[...(all.now ?? [])].sort(),
					["Find a cheaper phone plan", "bakery"],
					"no piece beside its project",
				);
				assert.deepEqual(all.next, ["Rust ownership", "Evening summary"]);
				assert.deepEqual([...(all.last ?? [])].sort().slice(0, 2), ["Compare standing desks", "Kitchen layout"]);
				assert.equal(all.last?.length, 5);
				assert.deepEqual(await browser.evaluate(HEADINGS), ["Needs you", "Working", "Next", "Earlier"]);
				assert.ok(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"));
				await world.shot(`much-${sized(viewport).slice(2)}`);

				const opens = async (name: string, app: string, path: string) => {
					const row = `${HOME} a[href*="${path}"]`;
					const says = `document.querySelector(${JSON.stringify(row)})?.querySelector("[data-studio-name]").textContent`;
					await browser.wait(`${says} === ${JSON.stringify(name)}`);
					await browser.evaluate(
						`document.querySelector(${JSON.stringify(row)}).scrollIntoView({ block: "center" })`,
					);
					await browser.click(row);
					await browser.wait(
						`location.search.includes(${JSON.stringify(app)}) && location.pathname.includes(${JSON.stringify(path)}) && !${there(HOME)}`,
					);
					await goHome(world);
				};
				await opens("storefront", CodingApp, made.shop);
				await opens("Book the dentist", CodingApp, made.asks);
				await opens("Weekly report", AutomationsApp, made.failed);
				await opens("Rust ownership", TutorApp, made.due);
				await opens("Kitchen layout", CodingApp, made.board);
				assert.deepEqual(browser.errors, []);
			} finally {
				await world.close();
			}
		},
	);

it("says nothing where there is nothing, and names no group that is alone", { skip: BROWSER_SKIP }, async () => {
	const world = await homeWorld({ viewport: PHONE });
	const { browser, page } = world;
	const MARK = `(document.querySelector("${HOME} [data-coding-start-composer] h2")?.getBoundingClientRect().height ?? 0)`;
	try {
		await page.open("/?app=tung.studio.home");
		await browser.wait(there(`${HOME} [data-message]`));
		await browser.wait(`${MARK} > 20 && !${there(`${HOME}[data-studio-listed]`)}`);
		assert.equal(await browser.evaluate(there(`${HOME} [data-studio-group]`)), false);
		await world.shot("nothing");

		await world.session("Compare standing desks", 60_000, await world.model("Fine", ["Fine."]));
		await browser.wait(has("last", "Compare standing desks"));
		assert.deepEqual(await browser.evaluate(HEADINGS), []);
		// The question is there for who hears the page, and the field stands near its top.
		assert.equal(
			await browser.evaluate(`document.querySelector("${HOME} h2").textContent`),
			"What do you want to do?",
		);
		assert.ok((await browser.box(`${HOME} [data-composer-field]`)).y < 130);
		await world.shot("little");
		assert.deepEqual(browser.errors, []);
	} finally {
		await world.close();
	}
});

it("has the sessions alone where the other plugins are off", { skip: BROWSER_SKIP }, async () => {
	const world = await homeWorld({ viewport: DESKTOP, beside: [] });
	const { browser, page } = world;
	try {
		const fine = await world.model("Fine", ["Fine."]);
		const project = await world.project("storefront", fine);
		await world.session("Add Apple Pay", 60_000, fine, project);
		await page.open("/");
		await browser.wait(has("last", "Add Apple Pay"));
		assert.deepEqual(await listed(world), { last: ["Add Apple Pay"] });
		assert.deepEqual(browser.errors, []);
	} finally {
		await world.close();
	}
});

run();
