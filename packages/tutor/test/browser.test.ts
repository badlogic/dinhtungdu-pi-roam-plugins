// The whole way in a browser: set up the tutor, add a topic, begin, and read the tutor's first question. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TUTOR_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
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
} from "@earendil-works/pi-roam/v1/testing";
import { TutorApp } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
// The plugins of ours it is used with: Tabs is the way in.
const TABS = fileURLToPath(new URL("../../tabs/", import.meta.url));
const LOOK = fileURLToPath(new URL("../../look/", import.meta.url));
const REPLIES = fileURLToPath(new URL("../../replies/", import.meta.url));

const TUTOR_TAB = `[data-tung-tab="app:${TutorApp}"]`;
const TUTOR_ROW = `[data-tung-library-row="app:${TutorApp}"]`;
const onTutorTab = `document.querySelector('${TUTOR_TAB}[aria-current]') !== null`;

/** A page expression: the button reading `text`, clicked. */
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;

/** Lets the transcript's words finish fading in, for the screenshots. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 1_200));

it("is opened by its tab, set up, and holds a lesson", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [ROOT, LOOK, TABS, REPLIES, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "dark" },
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.TUTOR_SHOTS !== undefined) await browser.screenshot(join(process.env.TUTOR_SHOTS, `${name}.png`));
	};
	try {
		// The way in: on a phone, from Home, Library's row for Tutor makes it a tab, which opens it; a desktop has it too.
		await browser.size(PHONE);
		await page.open("/");
		await browser.click('[data-tung-tab="library"]');
		await browser.wait(`document.querySelector('${TUTOR_ROW}') !== null`);
		await pause();
		await shot("library-phone");
		await browser.click(`${TUTOR_ROW} button`);
		await browser.click(TUTOR_TAB);
		await browser.wait(onTutorTab);
		await browser.wait(`document.body.textContent.includes("Set up Tutor")`);
		await pause();
		await shot("set-up-phone");
		await browser.size(DESKTOP);
		await page.open("/");
		await browser.click(TUTOR_TAB);
		await browser.wait(onTutorTab);
		await browser.wait(press("Set up Tutor"));
		await browser.wait(press("New topic"));
		await browser.wait(`document.querySelector('input[aria-label="What do you want to learn?"]') !== null`);
		await browser.type('input[aria-label="What do you want to learn?"]', "Quantum physics");
		await shot("new-topic");
		await browser.wait(press("Start"));
		await browser.wait(`document.body.textContent.includes("The tutor splits the topic")`);
		const [, space, topic] =
			/\/w\/(?:[^/]+\/)*([^/?]+)\/t\/([^/?]+)/.exec(await browser.evaluate<string>("location.pathname")) ?? [];
		assert.ok(space !== undefined && topic !== undefined, "the topic's own page");

		const workspace = space as WorkspaceId;
		const code = `
			const topic = ${JSON.stringify(topic as ThingId)};
			const T = "tung__tutor__topic__";
			await tools[T + "plan"]({ topic, skills: ["Wave function", "Superposition", "Measurement", "Uncertainty", "Entanglement", "Spin"] });
			const answer = { skill: "Wave function", purpose: "diagnostic", tests: 3, question: "What does the wave function tell you?", answer: "Its square gives probabilities.", grade: "correct", help: "none", why: "Named the Born rule unprompted." };
			await tools[T + "record"]({ topic, answer });
			await tools[T + "record"]({ topic, answer: { ...answer, skill: "Superposition", tests: 2 } });
			await tools[T + "record"]({ topic, answer: { ...answer, skill: "Spin", grade: "wrong" } });
			await tools[T + "place"]({ topic });
		`;
		// The test model answers by how many answers a request holds: Replies' own request always gets the first, so the
		// list at its end is what it suggests.
		const question = "Why can't you know position and momentum at once?";
		const script = [`${question} ["Because they clash"]`, callAnswer("codemode", { code }), "And energy and time?"];
		const provider = await testModelProvider(server, { workspace, by: page.as, script }, context);
		await server.host.root(async (ctx) => {
			const defaults = {
				model: { provider, model: ids.model("faux-1"), thinking: "off" },
				location: null,
				shared: true,
				opensWith: null,
			} as const;
			await makeThing(
				await ctx.get(Things, {}),
				SessionDefaultsKind,
				{
					workspace,
					name: "Session defaults",
					input: { defaults },
					by: { kind: "person", person: page.as.person },
				},
				ctx,
			);
		}, context);

		await browser.wait(press("Begin"));
		const asked = `document.querySelector("[data-tutor-lesson]")?.textContent.includes("Why can't you know position") === true`;
		await browser.wait(asked);
		const lesson = await browser.evaluate<string>(
			`document.querySelector("[data-tutor-lesson]").dataset.tutorLesson`,
		);
		const app = () => browser.evaluate<string | null>(`new URLSearchParams(location.search).get("app")`);
		assert.equal(await app(), TutorApp, "the lesson stays in Tutor");
		const seen = await browser.evaluate<string>("document.body.innerText");
		assert.ok(seen.includes("Let's study Quantum physics."));
		assert.ok(!seen.includes(topic), "no id in the chat");

		// Replies suggests the answer; the lesson doesn't show it, where Coding would.
		const suggested = `document.querySelector("[data-tung-replies]")`;
		await browser.wait(`${suggested} !== null`);
		const lessonAt = await browser.evaluate<string>("location.pathname + location.search");
		assert.equal(await browser.evaluate(`${suggested}.getClientRects().length`), 0);
		const inCoding = /\/w\/([^/?]+)/.exec(lessonAt)?.[1];
		await page.open(`/w/${inCoding}/${workspace}/${lesson}?app=${CodingApp}`);
		await browser.wait(`${suggested} !== null && ${suggested}.getClientRects().length > 0`);
		await page.open(lessonAt);
		await browser.wait(asked);

		// Answering in it, and a reload, keep the lesson.
		await browser.type("[data-tutor-lesson] [contenteditable], [data-tutor-lesson] textarea", "They don't commute.");
		await browser.enter();
		await browser.wait(
			`document.querySelector("[data-tutor-lesson]")?.textContent.includes("They don't commute.") === true`,
		);
		await browser.wait(`document.querySelectorAll("aside [data-tutor-skill]").length === 6`);
		await pause();
		await shot("lesson");
		await browser.reload();
		await browser.wait(asked);

		// Back to the topics, the topic's page, Continue.
		await browser.click("[data-tutor-bar] a");
		await browser.wait(`document.querySelector("[data-tutor-topic] svg") !== null`);
		await browser.wait(`document.body.textContent.includes("6 skills")`);
		await shot("topics");
		await browser.click("[data-tutor-topic] a");
		await browser.wait(`document.querySelector("[data-tutor-skill]") !== null`);
		await shot("topic");
		await browser.size(PHONE);
		await shot("topic-phone");
		await browser.wait(press("Continue"));
		await browser.wait(asked);
		await pause();
		await shot("lesson-phone");
		// Its tab stays the current one, clear of the message field, and comes back to the lesson from another.
		assert.equal(await browser.evaluate(onTutorTab), true);
		const [dock, field] = [await browser.box("[data-tung-dock]"), await browser.box("[data-composer]")];
		assert.ok(
			field.y + field.height <= dock.y + 1,
			`the field ends at ${field.y + field.height}, the tabs start at ${dock.y}`,
		);
		await browser.click('[data-tung-tab="chats"]');
		await browser.wait(`document.querySelector("[data-tutor-lesson]") === null`);
		await browser.click(TUTOR_TAB);
		await browser.wait(asked);
		await browser.wait(press("Skills"));
		await browser.wait(`document.querySelectorAll("[data-tutor-skill]").length === 6`);
		await pause();
		await shot("skills-phone");

		// Coding lists other sessions, but neither the tutor's workspace nor its lessons.
		const pi = /\/w\/([^/?]+)/.exec(await browser.evaluate<string>("location.pathname"))?.[1];
		assert.ok(pi !== undefined && lesson !== undefined);
		await server.host.root(async (ctx) => {
			const by = { kind: "person", person: page.as.person } as const;
			const things = await ctx.get(Things, {});
			await makeWorkspace(
				things,
				SessionWorkspace,
				{ workspace: pi as WorkspaceId, name: "Errands", input: {}, by },
				ctx,
			);
		}, context);
		for (const viewport of [DESKTOP, PHONE]) {
			await browser.size(viewport);
			await page.open(`/?app=${CodingApp}`);
			if (viewport === PHONE) {
				await browser.click("[data-coding-rail-open]");
				await browser.settled("[data-coding-drawer]");
			}
			const rail = `document.querySelector("[data-coding-rail-scroll]").innerText`;
			await browser.wait(`${rail}.includes("Errands")`);
			await pause();
			const listed = await browser.evaluate<string>(rail);
			assert.ok(!/Tutor|Quantum/.test(listed), listed);
			await shot(viewport === PHONE ? "coding-phone" : "coding");
		}
		await browser.size(DESKTOP);
		// A link to the session itself opens in Tutor as well.
		await page.open(`/w/${pi}/${workspace}/${lesson}`);
		await browser.wait(asked);
		assert.equal(await browser.evaluate(`document.querySelector("[data-coding-sidebar]") === null`), true);
		await pause();
		await shot("lesson-by-link");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
