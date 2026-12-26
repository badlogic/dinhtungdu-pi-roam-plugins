// The row under the message field of a session with a worktree: one line on every phone, whatever is in it, and the
// worktree's name only where there is room. Studio lays the row out: without it Pi does, which may put its end on a second
// line, and the button only has to fit. WORKTREES_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { BESIDE, CHIP, openShop, SHEET, sheetSays, there } from "./pull-page.ts";

type Box = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
type Row = {
	readonly parts: Readonly<Record<"model" | "level" | "mark" | "computer" | "meter" | "cost", Box>>;
	readonly row: Box;
	readonly field: Box;
	/** The field with no mark in the row. */
	readonly bare: Box;
	/** How much of the name is read, and how much there is. */
	readonly name: { readonly shown: number; readonly whole: number };
	/** The same of the model's. */
	readonly model: { readonly shown: number; readonly whole: number };
	/** How far a press reaches the mark from its middle, across and up and down. */
	readonly reach: { readonly across: number; readonly down: number };
};

/** The row with these words in it: the test's model has a short name and costs nothing. */
const look = (model: string, level: string, name: string) => `(() => {
	const row = document.querySelector("[data-coding-session] [data-composer-footer]");
	const one = (selector) => row.querySelector(selector);
	const say = (within, words) => {
		const walk = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
		while (walk.nextNode()) if (walk.currentNode.textContent.trim() !== "") return void (walk.currentNode.textContent = words);
	};
	const box = (element) => { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom }; };
	const mark = one("[data-tung-worktree]"), name = mark.querySelector("span:not([aria-hidden])");
	const field = document.querySelector("[data-coding-session] [data-composer-field]");
	say(one("[data-providers-name]"), ${JSON.stringify(model)});
	for (const each of one("[data-providers-thinking]").querySelectorAll("span span")) say(each, ${JSON.stringify(level)});
	say(one('[data-figure="cost"]'), "US$122.94");
	say(name, ${JSON.stringify(name)});
	mark.style.display = "none";
	const bare = box(field);
	mark.style.display = "";
	const at = box(mark), x = (at.left + at.right) / 2, y = (at.top + at.bottom) / 2;
	const reaches = (dx, dy) => mark.contains(document.elementFromPoint(x + dx, y + dy));
	const reach = (dx, dy) => { let far = 0; while (far < 60 && reaches(dx * (far + 0.5), dy * (far + 0.5)) && reaches(-dx * (far + 0.5), -dy * (far + 0.5))) far += 0.5; return far * 2; };
	return {
		parts: {
			model: box(one("[data-providers-model-trigger]")), level: box(one("[data-providers-thinking]")), mark: at,
			computer: box(one("[data-sessions-location]")), meter: box(one('[data-figure="context"]')), cost: box(one('[data-figure="cost"]')),
		},
		row: box(row), field: box(field), bare,
		name: { shown: name.clientWidth, whole: name.scrollWidth },
		model: { shown: one("[data-providers-name]").clientWidth, whole: one("[data-providers-name]").scrollWidth },
		reach: { across: reach(1, 0), down: reach(0, 1) },
	};
})()`;

const middle = (box: Box) => (box.top + box.bottom) / 2;

/** What holds of the row wherever it is. */
function oneLine({ parts, row, field, bare }: Row, at: string) {
	const boxes = Object.entries(parts);
	boxes.forEach(([part, box], i) => {
		assert.ok(Math.abs(middle(box) - middle(row)) < 4, `${at}: the ${part} is on the one line`);
		assert.ok(box.left >= row.left - 1 && box.right <= row.right + 1, `${at}: the ${part} is in the row`);
		const before = boxes[i - 1];
		// The mark's press takes the empty end of the word before it.
		const over = part === "mark" ? 8.5 : 0.5;
		if (before !== undefined)
			assert.ok(box.left >= before[1].right - over, `${at}: the ${part} is clear of the ${before[0]}`);
	});
	assert.deepEqual(field, bare, `${at}: the message field stands where it does without the mark`);
}

/** What holds of it where Pi lays the row out. */
function fits({ parts, row }: Row, at: string) {
	const boxes = Object.entries(parts);
	for (const [i, [part, box]] of boxes.entries()) {
		assert.ok(box.left >= row.left - 9 && box.right <= row.right + 1, `${at}: the ${part} is in the row`);
		for (const [other, its] of boxes.slice(i + 1))
			assert.ok(
				box.right <= its.left + 8.5 ||
					its.right <= box.left + 8.5 ||
					box.bottom <= its.top ||
					its.bottom <= box.top,
				`${at}: the ${part} is clear of the ${other}`,
			);
	}
}

for (const beside of [[], ["studio"]]) {
	const studio = beside.length > 0 || BESIDE.includes("studio");
	const how = studio ? "studio" : "pi";
	if (studio && beside.length === 0) continue;
	const holds = studio ? oneLine : fits;
	/** In Pi's row it stands first, a little out of it. */
	const wide = studio ? 42 : 40;
	it(
		`${studio ? "keeps the row under the message field on one line" : "fits into Pi's own row"}, with ${how}`,
		{ skip: BROWSER_SKIP },
		async (t) => {
			const { browser, close } = await openShop("phone", [], "main", { thinking: "medium", beside });
			let closed: Promise<void> | undefined;
			const end = () => {
				closed ??= close();
				return closed;
			};
			t.signal.addEventListener("abort", () => void end());
			const shot = async (name: string) => {
				if (process.env.WORKTREES_SHOTS === undefined) return;
				for (const scheme of ["dark", "light"] as const) {
					await browser.colorScheme(scheme);
					await new Promise((resolve) => setTimeout(resolve, 400));
					await browser.screenshot(join(process.env.WORKTREES_SHOTS, `row-${how}-${name}-${scheme}.png`));
				}
			};
			try {
				if (studio) {
					// Studio has the row on a phone only for whoever turns it on, in Preferences.
					const at = "[data-studio-line-shown]";
					const chat = await browser.evaluate<string>("location.pathname + location.search");
					await browser.evaluate(`location.assign("/?modal=pi.chrome.me/preferences")`);
					await browser.wait(there(at));
					// Once it has come in, with what is set.
					await new Promise((next) => setTimeout(next, 1_000));
					await browser.click(at);
					await browser.wait(`document.querySelector("${at}").ariaChecked === "true"`);
					await browser.evaluate(`location.assign(${JSON.stringify(chat)})`);
					await browser.wait(`${there("[data-studio-chat]")} && ${there(CHIP)}`);
					// The same under the small box as in the open one: the mark is its sign.
					await browser.size({ width: 390, height: 844, phone: true });
					const small = await browser.evaluate<Row>(look("Claude Opus 5.6", "med", "clever-tulip"));
					assert.equal(small.name.shown, 0);
					assert.ok(small.row.bottom - small.row.top <= 44 && small.model.shown > 48, JSON.stringify(small));
					await shot("small");
					await browser.click("[data-studio-write]");
					// No keyboard comes here: the bar at the page's foot is back then.
					await new Promise((next) => setTimeout(next, 1_500));
					const open = await browser.evaluate<Row>(look("Claude Opus 5.6", "med", "clever-tulip"));
					const across = ({ parts }: Row) => Object.values(parts).map(({ left, right }) => [left, right]);
					assert.deepEqual(across(small), across(open), "the same with the box closed as open");
				}
				const tree = await browser.evaluate<string>(`document.querySelector("${CHIP}").dataset.tungWorktree`);
				for (const width of [360, 390, 420]) {
					await browser.size({ width, height: 844, phone: true });
					for (const model of ["Claude Opus 5.6", "Claude Haiku 4.5 (latest)"])
						for (const level of ["med", "xhigh"]) {
							const at = `${width}, ${model}, ${level}`;
							const row = await browser.evaluate<Row>(look(model, level, "clever-tulip"));
							holds(row, at);
							assert.equal(row.name.shown, 0, `${at}: the mark is its sign alone`);
							assert.ok(row.model.shown > 48, `${at}: the model can still be read`);
							assert.ok(
								row.reach.across >= wide && row.reach.down >= 42,
								`${at}: 44 for a finger, not ${JSON.stringify(row.reach)}`,
							);
							if (level === "med") await shot(`${width}-${model.split(" ")[1]}`);
						}
				}
				assert.equal(await browser.evaluate(`document.querySelector("${CHIP}").ariaLabel`), `Worktree: ${tree}`);
				await browser.click(CHIP);
				await browser.wait(sheetSays(tree));
				await browser.settled(SHEET);
				await shot("sheet");
				await browser.escape();
				await browser.wait(`!${there(SHEET)}`);

				// Where there is room for it the name shows, cut before anything else gives way.
				for (const width of [600, 760, 1280]) {
					await browser.size({ width, height: 844, phone: false });
					// With a mouse the message box is Pi's own, which a page finds out as it loads.
					await browser.reload();
					await browser.wait(
						`${there(CHIP)} && ${there('[data-figure="cost"]')} && !${there("[data-studio-chat]")}`,
					);
					const short = await browser.evaluate<Row>(look("Claude Opus 5.6", "medium", "clever-tulip"));
					holds(short, `${width}`);
					assert.ok(short.name.shown > 0 && short.name.shown >= short.name.whole, `${width}: the whole name`);
					const long = await browser.evaluate<Row>(
						look("Claude Haiku 4.5 (latest)", "medium", "clever-tulip-in-the-garden-behind-the-house"),
					);
					holds(long, `${width}, a long name`);
					assert.ok(long.model.shown >= long.model.whole, `${width}: before the model's`);
					assert.ok(long.name.shown > 30 && long.name.shown < long.name.whole, `${width}: a long name is cut`);
					await shot(`${width}`);
				}
				assert.deepEqual(browser.errors, []);
			} finally {
				await end();
			}
		},
	);
}
