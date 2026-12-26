// What a person sees of the web tools: the steps of a session that looked something up, each with the pages it came to, and
// the Settings with the service and its key, reached the way he gets there. On a desktop and a phone, with a made-up
// internet and a stand-in for Antigravity. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; WEB_SHOTS=<folder>
// keeps screenshots, WEB_BESIDE=studio runs it with Studio on.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { agy, GOOGLES, summary } from "./agy.ts";
import { page as site, world } from "./world.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.WEB_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (selector: string, words: string) =>
	`(document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(words)}) === true)`;
const pressable = `[...document.querySelectorAll("a, button, [role=menuitem], [role=option]")].filter((one) => one.checkVisibility())`;

const KEY = "input[data-tung-web-key], [data-tung-web-key] input";
const CODE = `
	const found = await tools.tung__web__tools__search({ query: "why dovetail joints hold without glue" });
	const page = await tools.tung__web__tools__open({ url: found.results[0].url });
	const said = await tools.tung__web__tools__check({ claim: "A dovetail joint holds without glue", queries: ["dovetail joint without glue"] });
	return [found.by, page.title, said.sources.length];`;
const ANSWER =
	"A dovetail holds because its tails flare out: once the joint is together, it [can't be pulled apart the way the load pulls](https://wood.example/why-dovetails-hold). Glue only stops it from [sliding back out](https://museum.example/joints/the-old-drawer-and-its-corners).";

/** The internet of a carpenter. */
async function shop() {
	const net = await world();
	const google = agy({
		says: summary(
			"Its tails flare out, so it can't be pulled apart[1]. Glue only keeps it from sliding back[2]. Old drawers often have none[3].",
			[
				["wood.example", "wood"],
				["museum.example", "museum"],
				["craft.example", "craft"],
			],
		),
	});
	process.env.TUNG_WEB_TEST_AGY = google.program;
	const to: Record<string, string> = {
		wood: "https://wood.example/why-dovetails-hold",
		museum: "https://museum.example/joints/the-old-drawer-and-its-corners",
		craft: "https://craft.example/articles/a-very-long-title-about-how-drawers-were-made-before-there-was-any-glue-to-speak-of",
	};
	net.site(GOOGLES, ({ url }, reply) =>
		reply.writeHead(302, { location: to[url.split("/").at(-1) ?? ""] ?? "https://wood.example/" }).end(),
	);
	const text = `<p>${"A dovetail joint holds without glue, as its tails flare out. ".repeat(12)}</p>`;
	net.site("wood.example", site("Why dovetails hold", text));
	net.site("museum.example", site("The old drawer and its corners", text));
	net.site("craft.example", site("How drawers were made before glue", text));
	net.site("api.search.brave.com", (_, reply) => reply.writeHead(200).end("{}"));
	return {
		close: () => {
			net.close();
			google.close();
			delete process.env.TUNG_WEB_TEST_AGY;
		},
	};
}

async function walk(viewport: Viewport, where: string, signal: AbortSignal) {
	const outside = await shop();
	const page = await openPage(
		{
			plugins: [at("../"), ...BESIDE, TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	const { browser, server } = page;
	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= page.close(context).finally(outside.close);
		return closing;
	};
	signal.addEventListener("abort", () => void close());
	const shot = async (name: string) => {
		if (process.env.WEB_SHOTS === undefined) return;
		for (const scheme of ["dark", "light"] as const) {
			await browser.colorScheme(scheme);
			await new Promise((resolve) => setTimeout(resolve, 500));
			await browser.screenshot(
				join(process.env.WEB_SHOTS, `${name}-${where}${BESIDE.length > 0 ? "-studio" : ""}-${scheme}.png`),
			);
		}
	};
	const press = async (words: string) => {
		await browser.wait(`${pressable}.some((one) => one.textContent.trim() === ${JSON.stringify(words)})`);
		await new Promise((resolve) => setTimeout(resolve, 400));
		await browser.evaluate(`${pressable}.find((one) => one.textContent.trim() === ${JSON.stringify(words)}).click()`);
	};
	const fits = async () =>
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	try {
		// A phone's pictures as sharp as a phone is.
		if (viewport.phone && process.env.WEB_SHOTS !== undefined)
			await browser.call("Emulation.setDeviceMetricsOverride", {
				width: 390,
				height: 844,
				deviceScaleFactor: 2,
				mobile: true,
			});
		const session = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const script = [callAnswer("codemode", { code: CODE }), ANSWER];
			const provider = await testModelProvider(
				server,
				{ workspace: pi, by: page.as, name: "Carpenter", script },
				context,
			);
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const by = { kind: "person", person: page.as.person } as const;
			const made = { workspace: pi, name: "Drawer corners", input: { model }, by };
			return (await makeWorkspace(things, SessionWorkspace, made, ctx)).workspace;
		}, context);
		await page.open(`/at/w/${session}?app=${CodingApp}`);
		await browser.click("[data-coding-session] [data-message]");
		await browser.call("Input.insertText", { text: "Why does a dovetail hold without glue?" });
		await browser.click("[data-composer-send]");
		await browser.wait(says("[data-transcript]", "sliding back out"));
		await shot("answer");
		await fits();
		await steps();

		await settings();
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}

	/** The line of the work, its script, and in it each call with the pages it came to. */
	async function steps() {
		await browser.click("[data-transcript-activity]");
		await new Promise((resolve) => setTimeout(resolve, 900));
		// Its one step, the script, and in that the calls it made.
		const unfold = async (words: string) => {
			const one = `[...document.querySelectorAll("button")].filter((one) => one.checkVisibility()).findLast((one) => one.textContent.startsWith(${JSON.stringify(words)}))`;
			await browser.wait(`${one} !== undefined`);
			await browser.evaluate(`(${one}).click()`);
			await new Promise((resolve) => setTimeout(resolve, 700));
		};
		await unfold("Ran a script");
		await shot("script");
		await unfold("Searched for");
		await shot("search");
		const seen = await browser.evaluate<{
			words: string[];
			hrefs: string[];
			heights: number[];
			safe: boolean;
			lined: boolean;
		}>(`(() => {
			const links = [...document.querySelectorAll("[data-tung-web-sources] a")].filter((one) => one.checkVisibility());
			return {
				words: links.map((one) => one.innerText.replace(/\\s*\\n\\s*/g, " · ")),
				hrefs: links.map((one) => one.href),
				heights: links.map((one) => one.getBoundingClientRect().height),
				lined: links.slice(1).some((one) => [one, one.firstChild].some((part) => getComputedStyle(part).textDecorationLine !== "none")),
				safe: links.every((one) => one.target === "_blank" && one.rel.includes("noreferrer")),
			};
		})()`);
		assert.deepEqual(seen.words, [
			"Why dovetails hold · wood.example",
			"The old drawer and its corners · museum.example",
			"A very long title about how drawers were made before there was any glue to speak · craft.example",
		]);
		assert.equal(seen.hrefs[0], "https://wood.example/why-dovetails-hold");
		assert.ok(seen.safe);
		assert.equal(seen.lined, false);
		if (viewport.phone) assert.ok(seen.heights.every((height) => height >= 44));
		await fits();
	}

	/** From Pi's own Settings, as every other setting. */
	async function settings() {
		await page.open(`/?app=${CodingApp}`);
		if (BESIDE.length > 0) {
			// Studio has them in its bar; a phone under the person at its head.
			if (viewport.phone) {
				await browser.click("[data-studio-person]");
				await browser.settled('[role="menu"]');
			}
			await browser.click('[data-studio-global="settings"]');
		} else {
			if (viewport.phone) await browser.click("[data-coding-rail-open]");
			await browser.settled("[data-coding-pi-settings]");
			await new Promise((resolve) => setTimeout(resolve, 500));
			await browser.click("[data-coding-pi-settings]");
		}
		await new Promise((resolve) => setTimeout(resolve, 1200));
		await shot("pi-settings");
		await browser.evaluate(`${pressable}.find((one) => one.textContent.startsWith("Agent tools")).click()`);
		await press("Web");
		await browser.wait(there("[data-tung-web-settings]"));
		await fits();
		await shot("settings");
		const service = (id: string) => there(`[data-tung-web-service="${id}"]`);
		assert.equal(await browser.evaluate(service("google")), true);

		// One that needs a key asks for it; the one in use stays until the key is kept.
		await browser.click("[data-tung-web-pick] button, button[data-tung-web-pick]");
		await shot("services");
		await press("Brave, your key");
		await browser.wait(there(KEY));
		assert.equal(await browser.evaluate(`document.querySelector(${JSON.stringify(KEY)}).type`), "password");
		await browser.click(KEY);
		await browser.call("Input.insertText", { text: "made-up-key" });
		await fits();
		await shot("key");
		const forget = "[data-tung-web-forget] button, button[data-tung-web-forget]";
		await browser.click("[data-tung-web-save] button, button[data-tung-web-save]");
		await browser.wait(`${there(forget)} && ${service("brave")}`);
		assert.doesNotMatch(await browser.evaluate<string>("document.body.innerHTML"), /made-up-key/);
		await shot("kept");
		// With the key gone it is the first again.
		await browser.click(forget);
		await browser.wait(service("google"));
		assert.equal(await browser.evaluate(there(forget)), false);

		// A switch is one press, and stands as it is left.
		const check = `document.querySelector('[data-tung-web-switch="check"] [role=switch], [data-tung-web-switch="check"][role=switch]')`;
		assert.equal(await browser.evaluate(`${check}.getAttribute("aria-checked")`), "true");
		await browser.evaluate(`${check}.click()`);
		await browser.wait(`${check}.getAttribute("aria-checked") === "false"`);
	}
}

describe("the web tools on the page", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(`show where an answer comes from, on a ${where}`, { skip: BROWSER_SKIP, timeout: 90_000 }, (t) =>
			walk(viewport, where, t.signal),
		);
});
