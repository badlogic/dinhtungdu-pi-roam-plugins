// A piece's proof as the person meets it, with the real `tung.checks` and `tung.drive`: they say what they want, see that it is
// being tried, read an answer with the picture and the film of whoever tried it, and find each point in the piece's sheet. One
// piece failed and was mended by itself, with a point that can't be checked; one was right at once, on a desktop and a phone;
// and one that can't be mended. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder> and TASKS_BESIDE=studio
// as in browser.test.ts.
process.env.TASKS_LOOK_MS = "3600000";
process.env.TASKS_GATHER_MS = "500";

import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { faults } from "./faults.ts";
import { sharp } from "./film.ts";
import { FILES, judges, proves, provider, proving } from "./voices.ts";
import { pause, pluginsWith, stepIn, type World, world } from "./world.ts";

const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? []).filter((name) => name !== "");
const SHOTS = process.env.TASKS_SHOTS;
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const textOf = (selector: string) => `document.querySelector(${JSON.stringify(selector)})?.textContent ?? ""`;

const PLAN = {
	surface: "web",
	folder: "",
	prepare: [],
	run: ["node server.js"],
	env: {},
	open: "/",
	shows: "Allotment",
};
const PAGE = FILES.web["page.html"];
const page = (clears: "not" | "wrongly" | "rightly", count: "not" | "wrongly" | "rightly") => {
	const wipes =
		clears === "wrongly"
			? "list.replaceChildren();"
			: 'for (const { id } of await (await fetch("/api/beds")).json()) await fetch("/api/beds/" + id, { method: "DELETE" });\n\tshow();';
	const counts = `document.querySelector("#count").textContent = beds.length ${count === "wrongly" ? "+ 1 " : ""}+ " planted";`;
	return PAGE.replace(
		"<ul></ul>",
		`${count === "not" ? "" : '<p id="count"></p>'}<ul></ul>${clears === "not" ? "" : '<button id="all">Clear all</button>'}`,
	)
		.replace("\tlist.replaceChildren(...beds", `\t${count === "not" ? "" : counts}\n\tlist.replaceChildren(...beds`)
		.replace(
			"\nshow();\n</script>",
			`${clears === "not" ? "" : `\ndocument.querySelector("#all").onclick = async () => {\n\t${wipes}\n};`}\nshow();\n</script>`,
		);
};
const plants = (name: string) => [{ type: name, into: "Bed" }, { press: "Plant it" }, { wait: `Beans in ${name}` }];
const PHONE_FIRST = { show: "phone" };
/** The start is the first step, and the size of a phone the second. */
const CLEARING = [
	PHONE_FIRST,
	...plants("North side"),
	{ press: "Clear all" },
	{ go: "reload" },
	{ wait: "Allotment" },
];
const cleared = (works: boolean) => [
	{
		point: 1,
		steps: [
			{ n: 5, saw: "Beans in North side stands in the list", held: true },
			{ n: 6, saw: "The list is empty", held: true },
			{ n: 7, saw: works ? "Still empty after a reload" : "Beans in North side is back", held: works },
		],
	},
	{ point: 2, unchecked: "No mail may be sent from here." },
];
const COUNTING = [PHONE_FIRST, ...plants("North side"), ...plants("By the shed")];
const counted = (works: boolean) => [
	{
		point: 1,
		steps: [
			{ n: 5, saw: "One is planted", held: true },
			{ n: 8, saw: works ? "“2 planted” stands over the list" : "It says 3 planted, for two beds", held: works },
		],
	},
];
const CLEAR = {
	title: "Clear all the beds",
	brief: "One button under the list that empties it, with a mail to the neighbour.",
	points: [
		"One press clears all the beds, and they are still gone after the page is loaded again",
		"The neighbour hears of it by mail",
	],
};
const COUNT = {
	title: "Count what is planted",
	brief: "How many beds are planted, over the list.",
	points: ["How many beds are planted stands over the list, and follows when one is added"],
};
const SAID = {
	begin: "I'm on it.",
	clear: "One press clears all the beds now, and they stay gone. Whether the neighbour's mail arrives isn't checked, as nothing may be sent from here.",
	count: "How many are planted stands over the list.",
	stuck: "The number of beds is still wrong once there are two. It isn't on main.",
};

type Opened = Awaited<ReturnType<typeof openPage>>;
type Meeting = {
	readonly opened: Opened;
	readonly browser: Opened["browser"];
	readonly w: World;
	readonly shop: Awaited<ReturnType<typeof proving>>;
	readonly shot: (name: string) => Promise<void>;
	/** A piece on the project's page, and its sheet there, opened. */
	readonly row: (id: number) => string;
	readonly sheet: (id: number) => Promise<void>;
	/** Nothing runs off the screen. */
	readonly narrow: (what: string) => Promise<void>;
};

/** A project with an app, on its page, whose conversation says `said`; `parts`: who looks at the changes and who proves them. */
async function meets(
	{ where, viewport, signal }: { readonly where: string; readonly viewport: Viewport; readonly signal: AbortSignal },
	parts: Parameters<typeof proving>[3],
	said: readonly string[],
	story: (at: Meeting) => Promise<void>,
): Promise<void> {
	const voices = await provider();
	const plugins = pluginsWith(["checks", "drive", voices.folder, ...BESIDE]);
	const opened = await openPage({ plugins, as: owner, viewport, colorScheme: "light" }, context);
	const { browser, server } = opened;
	const w = await world([], { server, owner: opened.as });
	let open = true;
	const close = async () => {
		if (!open) return;
		open = false;
		await opened.close(context);
		await w.close();
		await voices.gone();
	};
	signal.addEventListener("abort", () => void close());
	const shot = async (name: string) => {
		if (SHOTS === undefined) return;
		for (const scheme of ["dark", "light"] as const) {
			await browser.colorScheme(scheme);
			await pause(450);
			await browser.screenshot(join(SHOTS, `proven-${name}-${where}-${scheme}.png`));
		}
	};
	const row = (id: number) => `[data-tung-group] [data-tung-piece="${id}"]`;
	const sheet = async (id: number) => {
		await browser.wait(there(`${row(id)} [data-tung-piece-more]`));
		await browser.evaluate(`document.querySelector('${row(id)} [data-tung-piece-more]').click()`);
		await browser.wait(there("[data-tung-piece-sheet] [data-tung-points]"));
		await browser.wait(
			`[...document.querySelectorAll("[data-tung-piece-sheet] [data-tung-picture]")].every((one) => one.dataset.tungPicture === "")`,
		);
		await pause(400);
	};
	const narrow = async (what: string) =>
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true, what);
	try {
		const lead = await w.model("Lead", [
			...said.flatMap((text) => [stepIn(w.top), text]),
			...Array.from({ length: 6 }, () => [stepIn(w.top), "Fine."]).flat(),
		]);
		const words = ["Done, it works.", "I mended it."];
		const shop = await proving(w, "Allotment", FILES.web, parts, { lead, words });
		if (where === "phone" && SHOTS !== undefined) await sharp(browser);
		await opened.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
		await browser.wait(there("[data-tung-home] [data-message]"));
		await story({ opened, browser, w, shop, shot, row, sheet, narrow });
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(faults(server.errors), []);
	} catch (error) {
		await shot("failed");
		console.log(browser.errors, faults(server.errors));
		throw error;
	} finally {
		await close();
	}
}

describe("a piece's proof", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[])
		it(`comes with the answer, on a ${where}`, { skip: BROWSER_SKIP, timeout: 110_000 }, ({ signal }) =>
			meets(
				{ where, viewport, signal },
				[
					judges(CLEAR.points),
					proves(PLAN, CLEARING, cleared(false)),
					proves(PLAN, CLEARING, cleared(true)),
					judges(COUNT.points),
					proves(PLAN, COUNTING, counted(true)),
				],
				[SAID.begin, SAID.clear, SAID.count],
				async ({ opened, browser, w, shop, shot, row, sheet, narrow }) => {
					const { model } = shop;
					const [clear, count] = ["Clear all the beds", "Count what is planted"].map(
						(title) => `[data-tung-started] [data-tung-piece="${title === CLEAR.title ? 1 : 2}"]`,
					) as [string, string];

					// They say what they want, on the project's home.
					const wrong = await w.leave(CLEAR.title, ...shop.writes({ "page.html": page("wrongly", "not") }), [
						"finish",
						{ note: "There is a button under the list that clears all beds." },
					]);
					const begun = await w.leave("Allotment", [
						"start",
						{
							pieces: [
								{ ...CLEAR, model },
								{ ...COUNT, model, after: [1] },
							],
						},
					]);
					await browser.type(
						"[data-tung-home] [data-message]",
						"Let me clear all the beds at once and tell the neighbour, and show how many are planted",
					);
					await browser.click("[data-tung-home] [data-composer-send]");
					const [went] = await begun();
					assert.ok(went?.ok, went?.no);
					await wrong();
					const mended = await w.leave(CLEAR.title, ...shop.writes({ "page.html": page("rightly", "not") }));
					const shows = await w.leave("Allotment", ["look", { task: 1 }], ["show", { tasks: [1] }]);

					// Somebody tries it: its card says so, and is a line as before.
					await browser.wait(`(${textOf(clear)}).includes("Being tried")`);
					await browser.wait(
						`document.querySelector(${JSON.stringify(clear)}).getBoundingClientRect().height <= 48`,
					);
					await shot("1-trying");
					const right = await w.leave(COUNT.title, ...shop.writes({ "page.html": page("rightly", "rightly") }), [
						"finish",
						{ note: "The number stands over the list." },
					]);

					// It failed, went back and was mended, without a word of that here.
					await mended();
					const [, shown] = await shows();
					assert.ok(shown?.ok, shown?.no);
					await browser.wait(says(SAID.clear));
					await browser.wait(`document.querySelectorAll('[data-tung-picture=""] img').length === 1`);
					assert.equal(await browser.evaluate(says("isn't true")), false);
					assert.ok(await browser.evaluate(there(`${clear} [data-sign="unchecked"]`)), "one sign, not a tick");
					assert.equal(
						await browser.evaluate(`document.querySelectorAll('${clear} [data-sign]').length`),
						1,
						"and no more than one",
					);
					await browser.wait(there('[data-tung-video="still"]'));
					await w.idle(shop.conversation);
					await shot("2-answer");
					await narrow("the answer");

					// The other is right at once.
					const showsCount = await w.leave("Allotment", ["look", { task: 2 }], ["show", { tasks: [2] }]);
					await right();
					await showsCount();
					await browser.wait(says(SAID.count));
					await browser.wait(there(`${count} [data-sign="proven"]`));
					await w.idle(shop.conversation);
					await shot("3-both");
					assert.match(await shop.main("page.html"), /Clear all[\s\S]*#count/);

					// On the project's page, in the piece's sheet: each point, what was seen, and what there is to look at.
					await opened.open(`/at/w/${shop.workspace}?app=${CodingApp}`);
					await browser.wait(there(`${row(2)} [data-sign="proven"]`));
					await shot("4-home");
					await sheet(1);
					assert.match(await browser.evaluate(textOf("[data-tung-piece-sheet]")), /Done, 1 of 2 proven/);
					assert.match(
						await browser.evaluate(textOf('[data-tung-piece-point][data-standing="unchecked"]')),
						/The neighbour hears of it by mail.*Not checked: No mail may be sent from here\./,
					);
					assert.match(
						await browser.evaluate(textOf('[data-tung-piece-point][data-standing="proven"]')),
						/Still empty after a reload/,
					);
					await shot("5-sheet");
					await narrow("the sheet");
					// The film plays in its place.
					await browser.evaluate(
						`document.querySelector('[data-tung-piece-sheet] [data-tung-video="still"]').click()`,
					);
					await browser.wait(`document.querySelector('[data-tung-video="playing"] video')?.currentTime > 0.1`);
					await browser.escape();
					await browser.wait(`!${there("[data-tung-piece-sheet]")}`);
					await sheet(2);
					await shot("6-sheet-proven");
					await browser.escape();
					await browser.wait(`!${there("[data-tung-piece-sheet]")}`);
				},
			),
		);

	it(
		"isn't there where a point fails for good, and says what is wrong",
		{ skip: BROWSER_SKIP, timeout: 110_000 },
		({ signal }) =>
			meets(
				{ where: "phone", viewport: PHONE, signal },
				[judges(COUNT.points), proves(PLAN, COUNTING, counted(false))],
				[SAID.begin, SAID.stuck],
				async ({ browser, w, shop, shot, row, sheet, narrow }) => {
					await w.leave(COUNT.title, ...shop.writes({ "page.html": page("not", "wrongly") }), [
						"finish",
						{ note: "It counts them." },
					]);
					await shop.lead(["start", { pieces: [{ ...COUNT, model: shop.model }] }]);
					await browser.wait(says("Another agent is trying it out"));
					await shot("7-home-trying");
					await browser.wait(`document.querySelector('${row(1)}')?.dataset.state === "needs"`);
					await browser.wait(says(SAID.stuck));
					await w.idle(shop.conversation);
					await shot("8-stuck");
					await sheet(1);
					await shot("9-sheet-failed");
					assert.match(
						await browser.evaluate(textOf('[data-standing="failed"]')),
						/It says 3 planted, for two beds/,
					);
					assert.doesNotMatch(await shop.main("page.html"), /planted"/);
					await narrow("the sheet");
				},
			),
	);
});
