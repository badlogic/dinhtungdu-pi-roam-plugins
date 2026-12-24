// The whole way in a browser: set up the tutor, add a topic, begin, and read the tutor's first question. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TUTOR_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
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

/** A page expression: the button reading `text`, clicked. */
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;

/** Lets the transcript's words finish fading in, for the screenshots. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 1_200));

it("sets up, adds a topic, begins, and shows the first question", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "dark" },
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.TUTOR_SHOTS !== undefined) await browser.screenshot(join(process.env.TUTOR_SHOTS, `${name}.png`));
	};
	try {
		// The way in on a phone: Coding's sidebar.
		await browser.size(PHONE);
		await page.open(`/?app=${CodingApp}`);
		await browser.click("[data-coding-rail-open]");
		await browser.settled("[data-coding-drawer]");
		await shot("rail-phone");
		await browser.click("[data-tutor-rail]");
		await browser.wait(`document.body.textContent.includes("Set up Tutor")`);
		await shot("set-up-phone");
		await browser.size(DESKTOP);
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-tutor-rail]") !== null`);
		await shot("rail");
		await browser.click("[data-tutor-rail]");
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
		const script = [callAnswer("codemode", { code }), "Why can't you know position and momentum at once?"];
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
		await browser.wait(`document.querySelectorAll("aside [data-tutor-skill]").length === 6`);
		await pause();
		await shot("lesson");

		// Answering in it, and a reload, keep the lesson.
		await browser.type("[data-tutor-lesson] [contenteditable], [data-tutor-lesson] textarea", "They don't commute.");
		await browser.enter();
		await browser.wait(
			`document.querySelector("[data-tutor-lesson]")?.textContent.includes("They don't commute.") === true`,
		);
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
		await browser.wait(press("Skills"));
		await browser.wait(`document.querySelectorAll("[data-tutor-skill]").length === 6`);
		await pause();
		await shot("skills-phone");

		// From Coding's sidebar: one Tutor row, the workspace's own, opening the app.
		await browser.size(DESKTOP);
		await page.open(`/?app=${CodingApp}`);
		const place = `[data-coding-sidebar] [data-coding-row="${workspace}"]`;
		await browser.wait(`document.querySelector('${place}') !== null`);
		await pause();
		assert.equal(await browser.evaluate(`document.querySelector("[data-tutor-rail]") === null`), true);
		await shot("rail-after");
		await browser.click(`${place} [data-coding-row-name]`);
		await browser.wait(`document.querySelector("[data-tutor-topic]") !== null`);
		assert.equal(await browser.evaluate(`document.querySelector("[data-coding-sidebar]") === null`), true);
		// A link to the session itself opens in Tutor as well.
		const pi = /\/w\/([^/?]+)/.exec(await browser.evaluate<string>("location.pathname"))?.[1];
		assert.ok(pi !== undefined && lesson !== undefined);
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

it("has a tile on Home while Pi's tour is off", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [ROOT], leaveOut: ["onboarding"], as: owner, viewport: PHONE, colorScheme: "light" },
		context,
	);
	const { browser } = page;
	try {
		await page.open("/");
		await browser.click('[data-app-tile="tile"]');
		await browser.wait(`document.body.textContent.includes("Set up Tutor")`);
		await page.open("/");
		await browser.settled('[data-app-tile="tile"]');
		if (process.env.TUTOR_SHOTS !== undefined)
			await browser.screenshot(join(process.env.TUTOR_SHOTS, "home-tile.png"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
