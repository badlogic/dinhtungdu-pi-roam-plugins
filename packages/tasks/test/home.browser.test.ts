// What the project's home has of Pi's own message field and start screen: its commands, files dropped on it, the sign-in where
// no model is there, the model chosen for the first words, and why there is no field for who may only look. On a desktop
// and on a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TASKS_SHOTS=<folder> and TASKS_BESIDE=studio
// as in browser.test.ts.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { type TasksId, TasksKind } from "../contract.ts";
import { Crew } from "../crew.ts";
import { wordsBy } from "../words-by.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.TASKS_BESIDE?.split(",") ?? [])
	.filter((name) => name !== "")
	.map((name) => at(`../../${name}/`));
const PLUGINS = [at("../"), at("../../worktrees/"), ...BESIDE, TEST_MODEL_PROVIDER];
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const HOME = "[data-tung-home]";
const says = (selector: string, text: string) =>
	`(document.querySelector(${JSON.stringify(selector)})?.textContent ?? "").includes(${JSON.stringify(text)})`;

const makeShop = (server: TestServer, by: Parameters<typeof makeWorkspace>[2]["by"], model?: unknown) =>
	server.host.root(async (ctx: Ctx<PiRoamPrincipal>) => {
		const things = await ctx.get(Things, {});
		const input = { folder: "/tmp", ...(model === undefined ? {} : { model }) } as never;
		return (
			await makeWorkspace(things, Project, { workspace: await things.pi({}, ctx), name: "Shop", input, by }, ctx)
		).workspace;
	}, context);

const provider = ({ server, as }: Pick<OpenedPage, "server" | "as">, name: string, script: readonly string[]) =>
	server.host.root(async (ctx) => {
		const pi = await (await ctx.get(Things, {})).pi({}, ctx);
		return testModelProvider(server, { workspace: pi, by: as, name, script }, context);
	}, context);

const shot = async ({ browser }: OpenedPage, name: string) => {
	if (process.env.TASKS_SHOTS === undefined) return;
	await new Promise((resolve) => setTimeout(resolve, 900));
	await browser.screenshot(join(process.env.TASKS_SHOTS, `${name}.png`));
};

/** Files dragged over the home's lower end, far from the field: whether they are taken there. */
const DRAGGED = `(async () => {
	const files = new DataTransfer();
	files.items.add(new File(["x"], "plan.txt", { type: "text/plain" }));
	// Told again and again, as a browser does while files are held there: the page may just have come.
	const over = () => document.querySelector("${HOME} [data-attach-drop]").dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: files }));
	const scrim = () => document.querySelector("${HOME} [data-attach-drop-scrim]").dataset.attachDropScrim;
	for (let turn = 0; turn < 40 && scrim() === ""; turn++) {
		over();
		await new Promise((done) => setTimeout(done, 50));
	}
	const taken = scrim();
	document.querySelector("${HOME} [data-attach-drop]").dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
	return taken;
})()`;

describe("the project's home", { concurrency: 2 }, () => {
	for (const [where, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const satisfies readonly (readonly [string, Viewport])[]) {
		it(`is Pi's own message field, on a ${where}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
			const page = await openPage({ plugins: PLUGINS, leaveOut: ["onboarding"], as: owner, viewport }, context);
			const { browser, server } = page;
			try {
				const project = await makeShop(server, { kind: "person", person: page.as.person });
				await page.open(`/at/w/${project}?app=${CodingApp}`);
				await browser.wait(there(`${HOME} [data-message]`));

				// With no model the words stay, and the way to one shows over them.
				await browser.type(`${HOME} [data-message]`, "A cart people like");
				await browser.click(`${HOME} [data-composer-send]`);
				await browser.wait(there("[data-tung-sign-in] [data-sessions-sign-in]"));
				assert.ok(await browser.evaluate(says(`${HOME} [data-message]`, "A cart people like")));
				await shot(page, `home-no-model-${where}`);
				const script = ["Three pieces would do it.", "Nothing yet.", "Fine.", "Fine."];
				await provider(page, "Agents", script);
				await browser.wait(`!${there("[data-tung-sign-in] [data-sessions-sign-in]")}`);
				await browser.wait(says(HOME, "faux-1"));
				assert.equal(await browser.evaluate(DRAGGED), "files");
				await page.open(`/at/w/${project}?app=${CodingApp}`);
				await browser.wait(says(HOME, "faux-1"));
				assert.ok(await browser.evaluate(says(`${HOME} [data-message]`, "A cart people like")), "kept");

				// The place's commands of Pi's are there, with the ones of what new sessions start with.
				await browser.evaluate("document.activeElement?.blur()");
				await browser.call("Input.dispatchKeyEvent", {
					...{ type: "rawKeyDown", key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 4 },
				});
				await browser.wait(there("[data-command-menu]"));
				await browser.call("Input.insertText", { text: "project" });
				for (const title of ["Rename project…", "Archive project", "Delete project…"])
					await browser.wait(there(`[data-command-menu] [data-command-row="${title}"]`));
				await shot(page, `home-commands-${where}`);
				await browser.escape();
				await browser.escape();
				await browser.wait(`!${there("[data-command-menu]")}`);

				// The first words make the conversation and open it.
				await browser.click(`${HOME} [data-composer-send]`);
				await browser.wait(there("[data-coding-session]"));
				await browser.wait(says("[data-transcript]", "Three pieces would do it."));
				const session = await browser.evaluate<string>(
					`document.querySelector("[data-coding-session]").dataset.codingSession`,
				);

				// Its field on the home is the session's: what is there of it, and files anywhere on the page.
				await page.open(`/at/w/${project}?app=${CodingApp}`);
				await browser.wait(there("[data-tung-field] [data-message]"));
				await browser.wait(says(`${HOME} [data-tung-conversation]`, "Three pieces would do it."));
				assert.equal(await browser.evaluate(DRAGGED), "files");
				assert.ok(await browser.evaluate(there(`${HOME} [data-composer-footer]`)));
				const [box, last] = [
					await browser.box("[data-tung-box]"),
					await browser.box(`${HOME} [data-tung-conversation]`),
				];
				assert.ok(last.y >= box.y && last.y + last.height <= box.y + box.height);
				assert.ok(box.height <= 180, `nothing under it moves: ${box.height}`);
				await shot(page, `home-field-${where}`);

				// What they write there from elsewhere opens nothing here.
				await server.host.root(async (ctx) => {
					const control = await ctx.get(SessionControl, { session: sessionOf(session as never) });
					const author = { kind: "person", person: page.as.person, name: "Ann" } as const;
					await control.send({ text: "From my phone", author, requestId: "elsewhere" }, ctx);
				}, context);
				await browser.wait(says(`${HOME} [data-tung-conversation]`, "Nothing yet."));
				assert.ok(await browser.evaluate(there(HOME)));

				// Pi's /compact is Pi's: no words for the agent, and nothing opens.
				await browser.type(`${HOME} [data-message]`, "/compact ");
				await browser.click(`${HOME} [data-composer-send]`);
				// So short a conversation Pi refuses to, says so, and gives the words back.
				await browser.wait(says(HOME, "Nothing to compact yet"));
				assert.ok(await browser.evaluate(there(HOME)));
				await browser.wait(says(`${HOME} [data-message]`, "/compact"));
				await browser.evaluate(
					`(() => { const field = document.querySelector("${HOME} [data-message]"); field.focus(); getSelection().selectAllChildren(field); document.execCommand("delete"); })()`,
				);

				// What is written in it is said there, and opens it.
				await browser.type(`${HOME} [data-message]`, "How is it going?");
				await browser.click(`${HOME} [data-composer-send]`);
				await browser.wait(there(`[data-coding-session="${session}"]`));
				await browser.wait(says("[data-transcript]", "How is it going?"));
				assert.equal(await browser.evaluate(says("[data-transcript]", "/compact")), false);
				assert.deepEqual(browser.errors, []);
			} finally {
				await page.close(context);
			}
		});
	}

	it("says why who may only look has no field", { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
		let project = "" as WorkspaceId;
		const page = await openPage(
			{
				plugins: PLUGINS,
				leaveOut: ["onboarding"],
				as: async (server) => {
					const first = await owner(server, context);
					const model = {
						provider: await provider({ server, as: first }, "Agents", ["Fine."]),
						model: "faux-1",
						thinking: "off",
					};
					const made = await makeShop(server, { kind: "person", person: first.person }, model);
					project = made;
					return person(server, { name: "Vi", in: [made], role: "viewer" }, context);
				},
				viewport: PHONE,
			},
			context,
		);
		const { browser } = page;
		try {
			await page.open(`/at/w/${project}?app=${CodingApp}`);
			await browser.wait(says(HOME, "Only people who can edit the project write here."));
			assert.equal(await browser.evaluate(there(`${HOME} [data-message]`)), false);
			await shot(page, "home-viewer-phone");

			// Once it has begun, the way to it is there to read it by.
			await page.server.host.root(async (ctx) => {
				const lists = await (
					await ctx.get(ThingsList, { workspace: project, kind: TasksKind.name, from: "" })
				).list.watch(ctx);
				const list = lists.value.rows[0]?.thing as TasksId;
				await lists.stop();
				await (await ctx.get(Crew, { list })).talk({ workspace: project, model: null }, ctx);
			}, context);
			await browser.wait(says(`${HOME} [data-tung-conversation]`, "Nothing said yet"));
			await browser.wait(says(HOME, "Only people who can edit the project write here."));
			assert.equal(await browser.evaluate(there(`${HOME} [data-message]`)), false);
			await shot(page, "home-viewer-begun-phone");
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	});
});

it("tells what a person said from what others did, also while it waits", () => {
	const input = (id: number, author: object, kind = "pi.harness.input") => ({ id, kind, data: { author } });
	const ann = { kind: "person", person: "ann", name: "Ann" };
	const view = {
		entries: [
			input(1, ann),
			input(2, { ...ann, person: "bo" }),
			input(3, { kind: "plugin", plugin: "tung.tasks", name: "Project" }),
			input(4, ann, "pi.sessions.chat"),
			{ id: 5, kind: "pi.assistant" },
		],
		docs: { "pi.inbox": { items: [{ id: 6, entry: input(0, ann) }, { id: 7 }] } },
	};
	assert.deepEqual([...wordsBy(view, "ann")], ["said 1", "said 4", "waits 6"]);
	assert.deepEqual([...wordsBy(null, "ann")], []);
});
