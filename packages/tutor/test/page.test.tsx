// The tutor's screens on page stand-ins: a topic's skills and answers, and Begin for those who may study.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { PageView, usePageView } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { type Answer, type NoteState, type Topic, TopicKind, TopicsView, TopicView, TutorSpace } from "../contract.ts";
import { emptyTopic, planned } from "../rules.ts";
import tutorWeb from "../web.tsx";

const pi = ids.workspace("pi");
const space = ids.workspace("tutor");
const session = ids.workspace("session");
const topic = ids.thing("t1", TopicKind);

function Page() {
	return <PageView current page={usePageView()} />;
}

const state = standInValue<Topic>(emptyTopic());
const log = standInValue<Answer[]>([]);
const noteName = standInValue<string>("");
const noteState = standInValue<NoteState>("none");
let studied = 0;
let kept = 0;
let page: PageStandIns;

async function open(address: string) {
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				children: [
					{
						workspace: space,
						kind: TutorSpace.name,
						name: "Tutor",
						things: [{ thing: topic, kind: TopicKind.name, name: "Physics", ticks: ["read", "learn"] }],
					},
				],
			},
			serve: [
				standIn(TopicKind, ({ self }) => ({
					topic: () => state.watch(self),
					log: () => log.watch(self),
					noteName: () => noteName.watch(self),
					noteState: () => noteState.watch(self),
					keep: async () => {
						kept++;
						return space;
					},
					ask: async () => ({}),
					// The agents' own: no person's page calls them.
					plan: async () => null,
					record: async () => ({ from: 0, to: 0 }),
					place: async () => null,
					note: async () => null,
					study: async () => {
						studied++;
						return session;
					},
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences", "coding", "home"],
			facets: [{ name: "tung.tutor", facet: tutorWeb }],
			address,
		},
		context,
	);
	page.render(<Page />);
}

beforeEach(() => {
	studied = 0;
	state.set(emptyTopic("Curiosity"));
	log.set([]);
});
afterEach(() => page.close(context));

it("lists the topics as rows to press, with no button of their own", async () => {
	await open(`/w/${pi}/${space}?view=${TopicsView}`);
	await page.screen.findByRole("link", { name: "Physics" });
	assert.ok(page.screen.queryByRole("button", { name: "Begin" }) === null);
	assert.deepEqual(page.errors, []);
});

it("starts studying with Begin on a topic's page", async () => {
	await open(`/w/${pi}/${space}/t/${topic}?view=${TopicView}`);
	await page.user.click(await page.screen.findByRole("button", { name: "Begin" }));
	await waitFor(() => assert.equal(studied, 1));
	assert.deepEqual(page.errors, []);
});

it("shows a topic's skills and answers live, and no button without Study", async () => {
	await open(`/w/${pi}/${space}/t/${topic}?view=${TopicView}`);
	await page.screen.findByText("Curiosity");
	assert.ok(page.screen.queryByText("Latest answers") === null, "nothing empty");
	const next = planned(emptyTopic("Curiosity"), ["Waves", "Spin"]);
	state.set({
		...next,
		notes: "Asked Q1 in chat.",
		placed: true,
		skills: next.skills.map((skill) => ({ ...skill, level: 2 })),
	});
	log.set([
		{
			at: 1,
			skill: "Waves",
			purpose: "practice",
			tests: 2,
			question: "What waves?",
			answer: "Amplitudes.",
			grade: "correct",
			help: "none",
			why: "Exact.",
			from: 1,
			to: 2,
		},
	]);
	await page.screen.findByRole("img", { name: "50% of the way to the target" });
	await page.screen.findByText("What waves?");
	assert.ok(page.screen.queryByText("Asked Q1 in chat.") === null, "the tutor's memory is its own");
	await page.screen.findByRole("button", { name: "Continue" });
	page.behavior.setTicks(topic, ["read"]);
	await waitFor(() => assert.ok(page.screen.queryByRole("button", { name: "Continue" }) === null));
	assert.deepEqual(page.errors, []);
});

it("says how the note stands in a line, with something to press only when it failed", async () => {
	await open(`/w/${pi}/${space}/t/${topic}?view=${TopicView}`);
	await page.screen.findByText("Curiosity");
	assert.ok(document.querySelector("[data-tutor-note]") === null, "nothing without a note");
	noteName.set("Physics");
	noteState.set("kept");
	await page.screen.findByText("In your notes: Physics");
	assert.ok(document.querySelector("[data-tutor-note] button") === null);
	noteState.set("failed");
	await page.user.click(await page.screen.findByRole("button", { name: "Try again" }));
	await waitFor(() => assert.equal(kept, 1));
	assert.deepEqual(page.errors, []);
});
