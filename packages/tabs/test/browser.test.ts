// The tabs as a person uses them, on a phone and on a desktop, around Pi's own pages. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TABS_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, setRowFacts, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TABS = `[...document.querySelectorAll("[data-tung-tab]")].sort((a, b) => a.style.order - b.style.order).map((tab) => tab.dataset.tungTab)`;
const tab = (key: string) => `[data-tung-tab="${key}"]`;
const on = (key: string) => `document.querySelector('${tab(key)}[aria-current]') !== null`;

it("goes around Pi's own pages by five tabs the person picks", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins: [ROOT], as: owner, viewport: DESKTOP, colorScheme: "dark" }, context);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.TABS_SHOTS !== undefined) await browser.screenshot(join(process.env.TABS_SHOTS, `${name}.png`));
	};
	const tabs = () => browser.evaluate<string[]>(TABS);
	try {
		// Pi's own id, as the page names it.
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
		const root = await browser.evaluate<WorkspaceId>(
			`document.querySelector("[data-coding-rail]").dataset.codingRail`,
		);
		const { project, board, session, other } = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const by = { kind: "person", person: page.as.person } as const;
			const { workspace: project } = await makeWorkspace(
				things,
				Project,
				{ workspace: root, name: "hydrogen", input: { folder: "/tmp" }, by },
				ctx,
			);
			const { thing: board } = await makeThing(
				things,
				BoardKind,
				{ workspace: project, name: "Nav sketches", input: {}, by },
				ctx,
			);
			const { workspace: session } = await makeWorkspace(
				things,
				SessionWorkspace,
				{ workspace: project, name: "Cart drawer flicker", input: {}, by },
				ctx,
			);
			const { workspace: other } = await makeWorkspace(
				things,
				SessionWorkspace,
				{ workspace: root, name: "Compare desks", input: {}, by },
				ctx,
			);
			return { project, board, session, other };
		}, context);

		// A session at work shows in the title bar of every page.
		const says = (attention: "working" | "needs-you" | "none") =>
			server.host.root(
				async (ctx) => setRowFacts(await ctx.get(Things, {}), SessionWorkspace, { row: session, attention }, ctx),
				context,
			);
		await says("working");
		await page.open("/");
		await browser.wait(`document.body.textContent.includes("1 working")`);
		await browser.wait(`document.querySelectorAll("[data-tung-tab]").length === 4`);
		await shot("home");
		await browser.click(tab("chats"));
		await browser.wait(on("chats"));
		await browser.wait(`document.querySelector("[data-composer]") !== null`);
		await shot("chats");

		// Nothing of Pi's page lies under the rail, and nothing runs past the window.
		const [rail, app] = [await browser.box("[data-tung-dock]"), await browser.box("[data-coding-app]")];
		assert.ok(app !== null && rail !== null && app.x >= rail.x + rail.width - 1, "the app starts after the rail");
		assert.ok(await browser.evaluate(`document.documentElement.scrollWidth <= innerWidth`));

		// The status lists the session, which opens in Chats although its project is elsewhere.
		await says("needs-you");
		await browser.wait(`document.querySelector('[aria-label="Your agents: 1 waiting for you"]') !== null`);
		await browser.click('[aria-label="Your agents: 1 waiting for you"]');
		await browser.wait(`document.querySelector('[aria-label="Your agents"] a') !== null`);
		await browser.settled('[aria-label="Your agents"]');
		await shot("status");
		await browser.click('[aria-label="Your agents"] a');
		await browser.wait(`location.pathname.includes("${session}")`);
		await browser.wait(on("chats"));
		await browser.settled("[data-composer]");
		await shot("session");

		// Pi's own Inbox and the Library.
		await browser.click(tab("inbox"));
		await browser.wait(on("inbox"));
		await shot("inbox");
		await browser.click(tab("library"));
		await browser.wait(`document.querySelector('[data-tung-library-row="thing:${board}"]') !== null`);
		await shot("library");
		await browser.click(`[data-tung-library-row="thing:${board}"] button`);
		await browser.wait(`${TABS}.length === 5`);
		assert.deepEqual(await tabs(), ["chats", "inbox", "projects", `thing:${board}`, "library"]);

		// Its tab opens the board itself.
		await browser.click(tab(`thing:${board}`));
		await browser.wait(on(`thing:${board}`));
		await browser.wait(`location.pathname.includes("${board}")`);
		await shot("board");

		// Full: the project asks which tab it replaces.
		await browser.click("[data-tung-customize]");
		await browser.wait(`document.querySelector('[data-tung-pick="place:${project}"]') !== null`);
		await browser.settled("[data-tung-panel]");
		await shot("customize");
		await browser.click(`[data-tung-pick="place:${project}"] button`);
		await browser.wait(`document.querySelector("[data-picking]") !== null`);
		await browser.click(tab("projects"));
		await browser.wait(`${TABS}.includes("place:${project}")`);
		assert.deepEqual(await tabs(), ["chats", "inbox", `place:${project}`, `thing:${board}`, "library"]);

		// A drag puts the project first; the order survives a reload, from the server.
		const first = await browser.box(tab("chats"));
		assert.ok(first !== null);
		await browser.drag(tab(`place:${project}`), first.x + 10, first.y + 10);
		await browser.wait(`${TABS}[0] === "place:${project}"`);
		await browser.escape();
		await browser.wait(`document.querySelector("[data-tung-panel]") === null`);
		await browser.reload();
		await browser.wait(`${TABS}[0] === "place:${project}"`);
		await browser.click(tab(`place:${project}`));
		await browser.wait(on(`place:${project}`));
		await browser.wait(`document.querySelector("[data-composer]") !== null`);
		await shot("project");
		// Pi's own tree, narrowed to the project: its session shows, one elsewhere doesn't until Chats.
		const shows = (row: string) =>
			`document.querySelector('[data-coding-sidebar] [data-coding-row="${row}"]')?.checkVisibility() === true`;
		await browser.wait(shows(session));
		assert.equal(await browser.evaluate(shows(other)), false);

		// Chats was left at the session, and goes back there.
		await browser.click(tab("chats"));
		await browser.wait(`location.pathname.includes("${session}")`);
		await browser.wait(on("chats"));
		await browser.wait(shows(other));
		await browser.click(tab(`place:${project}`));
		await browser.wait(on(`place:${project}`));

		// The same tabs on a phone, under Pi's own composer.
		await browser.size(PHONE);
		await browser.wait(`document.querySelector('[data-form="bar"]') !== null`);
		assert.equal((await tabs())[0], `place:${project}`);
		const [bar, composer] = [await browser.box("[data-tung-dock]"), await browser.box("[data-composer]")];
		assert.ok(bar !== null && composer !== null && composer.y + composer.height <= bar.y + 1, "above the bar");
		await shot("phone-project");
		await browser.click(tab("chats"));
		await browser.wait(on("chats"));
		await browser.settled("[data-composer]");
		await shot("phone-chats");
		// A session's whole composer stands above the bar: its field, and the model and figures under it.
		await browser.wait(`document.querySelector("[data-composer-footer]") !== null`);
		const [over, foot] = [await browser.box("[data-tung-dock]"), await browser.box("[data-composer-footer]")];
		assert.ok(over !== null && foot !== null && foot.y + foot.height <= over.y, "the composer's foot above the bar");
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await shot("phone-drawer");
		await browser.back();
		await browser.click(tab("library"));
		await browser.wait(`document.querySelector("[data-tung-library]") !== null`);
		await shot("phone-library");

		// Held, a tab customizes; Back ends it.
		await browser.evaluate(`(() => {
			const at = document.querySelector('${tab("inbox")}');
			const { x, y } = at.getBoundingClientRect();
			at.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7, pointerType: "touch", clientX: x + 9, clientY: y + 9 }));
			setTimeout(() => window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, clientX: x + 9, clientY: y + 9 })), 600);
		})()`);
		await browser.wait(`document.querySelector("[data-tung-panel]") !== null`);
		await new Promise((done) => setTimeout(done, 400));
		await shot("phone-customize");
		await browser.click(tab("inbox"));
		await browser.wait(`${TABS}.length === 4`);

		// By finger: a row held lifts, and drops into the free place.
		const home = await browser.box('[data-tung-pick="app:pi.home.app"]');
		const last = await browser.box(tab("library"));
		assert.ok(home !== null && last !== null);
		const touch = (type: string, x: number, y: number) =>
			browser.call("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
		const [x, y] = [home.x + 60, home.y + home.height / 2];
		const [toX, toY] = [last.x + last.width / 2, last.y + last.height / 2];
		await touch("touchStart", x, y);
		await new Promise((done) => setTimeout(done, 450));
		for (let step = 1; step <= 8; step++)
			await touch("touchMove", x + ((toX - x) * step) / 8, y + ((toY - y) * step) / 8);
		await shot("phone-drag");
		await touch("touchEnd", toX, toY);
		await browser.wait(`${TABS}.includes("app:pi.home.app")`);
		await browser.back();
		await browser.wait(`document.querySelector("[data-tung-panel]") === null`);

		// Nothing at work, no status.
		await browser.size(DESKTOP);
		await browser.settled('[data-form="rail"]');
		// The click a drop ends with is ignored for a moment (`drag.ts`), shorter than a person takes to press again.
		await new Promise((done) => setTimeout(done, 100));
		await browser.click(tab("chats"));
		await browser.wait(`document.querySelector('[data-coding-row="${project}"]') !== null`);
		await says("none");
		await browser.wait(`document.querySelector('[aria-label^="Your agents:"]') === null`);

		// The sidebar's own menu: the tabs are full, so it asks which one the project's board or place replaces.
		await browser.click("[data-tung-customize]");
		await browser.click(tab("app:pi.home.app"));
		await browser.wait(`${TABS}.length === 4`);
		await browser.click(tab(`place:${project}`));
		await browser.wait(`${TABS}.length === 3`);
		await browser.escape();
		await browser.wait(`document.querySelector("[data-tung-panel]") === null`);
		await browser.evaluate(`document.querySelector('[data-coding-item="${project}"] [data-coding-more]').click()`);
		await browser.wait(
			`(() => { const item = [...document.querySelectorAll('[role="menuitem"]')].find((each) => each.textContent.includes("Add to tabs")); item?.click(); return item !== undefined; })()`,
		);
		await browser.wait(`${TABS}.includes("place:${project}")`);
		await browser.click("[data-tung-customize]");
		await browser.settled("[data-tung-panel]");
		await browser.click('[data-tung-panel] footer [role="switch"]');
		await browser.wait(`document.documentElement.dataset.tungTabs === "rail-names"`);
		await browser.escape();
		await browser.wait(`document.querySelector("[data-tung-panel]") === null`);
		await browser.colorScheme("light");
		await shot("names");
		await browser.size(PHONE);
		await browser.settled('[data-form="bar"]');
		await shot("phone-names");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
