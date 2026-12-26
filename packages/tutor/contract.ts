// The tutor's kinds and names. A topic (`tung.tutor.topic`) is what someone is learning: its skills with levels 0 to 5,
// and the graded answers behind them. The session's agents teach and record (Teach); people read it and start study
// sessions (Learn). Levels are never set directly: `rules.ts` works them out from the answers. A tutor workspace
// (`tung.tutor.space`) holds topics and the sessions that teach them. Data only: every facet imports it.
import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";

/** A topic's one view. */
export const TopicView = tutorPlugin.view("topic");

/** A tutor workspace's one view: its topics. */
export const TopicsView = tutorPlugin.view("topics");

/** The Tutor app, for a tab or a launcher to open; lessons are held in it. */
export const TutorApp = tutorPlugin.app("app");

/** The learner's message that starts a study session: what the transcript shows of it. */
export type StudyStart = { readonly name: string };
export const StudyEntry = tutorPlugin.entry<StudyStart>("study");

/** What the note's keeper is told, as its transcript shows it: bring the note up to date, or an answer in it. */
export type FromNote = { readonly answer: string | null };
export const NoteEntry = tutorPlugin.entry<FromNote>("note");

/** What an answer was for. */
export const Purpose = oneOf("diagnostic", "practice", "review", "assessment");
export type Purpose = Static<typeof Purpose>;

/** How good an answer was. */
export const Grade = oneOf("correct", "partial", "wrong");
export type Grade = Static<typeof Grade>;

/** What help came before the answer: none (recall), a hint, or the answer itself just explained. */
export const Help = oneOf("none", "hint", "told");
export type Help = Static<typeof Help>;

/** One answer that counts toward a skill's next level. */
export const Check = obj({ unaided: bool(), edge: bool(), explained: bool() });

/** A skill of a topic, as the answers left it. */
export const Skill = obj({
	name: str(),
	/** 0 unaware, 1 heard of it, 2 follows along, 3 with help, 4 independently, 5 could teach it. */
	level: int(),
	/** Correct answers above the level since it last changed or an answer failed. */
	checks: arr(Check),
	/** Spaced reviews passed in a row. */
	reviews: int(),
	/** When it is due for review (epoch ms); none below level 3. */
	dueAt: nullable(int()),
	/** Passed in the final assessment. */
	assessed: bool(),
	/** How many answers were recorded for it. */
	answers: int(),
});
export type Skill = Static<typeof Skill>;

/** Where a topic stands. */
export const Topic = obj({
	/** What the learner wants from it, in their words. */
	goal: str(),
	/** The level every skill has to reach: 4, or 5 for full mastery. */
	target: int(),
	skills: arr(Skill),
	/** The diagnostic is over. */
	placed: bool(),
	/** An integrative assessment problem was solved. */
	integrated: bool(),
	/** The tutor's notes for its next session: misconceptions, what was covered. */
	notes: str(),
});
export type Topic = Static<typeof Topic>;

/** A recorded answer: the evidence for a level. */
export const Answer = obj({
	at: int(),
	skill: str(),
	purpose: Purpose,
	/** The level the question tested, 1 to 5. */
	tests: int(),
	question: str(),
	answer: str(),
	grade: Grade,
	help: Help,
	/** Why it got this grade. */
	why: str(),
	/** The skill's level before and after. */
	from: int(),
	to: int(),
});
export type Answer = Static<typeof Answer>;

const text = (max: number) => str({ min: 1, max });

/** What the tutor records after each answer. */
export const Recorded = obj({
	skill: text(120),
	purpose: Purpose,
	tests: int({ min: 1, max: 5 }),
	question: text(4_000),
	answer: text(4_000),
	grade: Grade,
	help: Help,
	why: text(1_000),
	edge: opt(bool()),
	explained: opt(bool()),
	integrative: opt(bool()),
});
export type Recorded = Static<typeof Recorded>;

/** What a recorded answer did. */
export const Outcome = obj({ from: int(), to: int() });

/** A topic's first version. */
const TopicKindV1 = tutorPlugin.thing("topic", {
	version: 1,
	make: { atLeast: editor },
	state: { topic: Topic, log: arr(Answer) },
	methods: {
		/** Sets the skills, in teaching order. Kept names keep their progress; one with answers can't be dropped. */
		plan: method(obj({ skills: arr(text(120), { min: 1, max: 12 }) })),
		/** Records a graded answer. */
		record: method(Recorded, Outcome),
		/** Ends the diagnostic. */
		place: method(),
		/** Replaces the tutor's notes. */
		note: method(obj({ notes: str({ max: 8_000 }) })),
		/** Opens the study session of today, or starts one and asks its agent to begin. */
		study: method(obj({}), WorkspaceId),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["topic", "log"], atLeast: viewer },
		teach: {
			label: messages.message("tickTeach"),
			for: "agents",
			gives: ["read", "plan", "record", "place", "note"],
			atLeast: participant,
		},
		learn: { label: messages.message("tickStudy"), for: "people", gives: ["read", "study"], atLeast: editor },
	},
	input: obj({ goal: opt(str({ max: 2_000 })), full: opt(bool()) }),
});

/** Version 2: a note in the learner's own notes. */
const TopicKindV2 = TopicKindV1.evolve((e) =>
	e
		/** The note's file name without its ending, `""` while it has none. */
		.addState("noteName", str())
		/** Brings the note up to date now, in the background, rather than at the next pause. */
		.addMethod("keep", obj({}), WorkspaceId)
		/** Names the note (a full path) and the open question in it (`""`: none), to be told of an answer there. */
		.addMethod("ask", obj({ note: str({ min: 1, max: 4_000 }), question: str({ max: 4_000 }) }), obj({}))
		.changeTick("read", { gives: ["topic", "log", "noteName"] })
		.changeTick("teach", { gives: ["read", "plan", "record", "place", "note", "ask"] })
		.changeTick("learn", { gives: ["read", "study", "keep"] }),
);

/**
 * How the note stands: `none` (nothing to keep yet, or no notes app on this machine), `due` (something new waits for a
 * pause), `writing`, `kept`, or `failed`.
 */
export const NoteState = oneOf("none", "due", "writing", "kept", "failed");
export type NoteState = Static<typeof NoteState>;

/** A topic: see the file's head. Version 3 says how its note stands. */
export const TopicKind = TopicKindV2.evolve((e) =>
	e.addState("noteState", NoteState).changeTick("read", { gives: ["topic", "log", "noteName", "noteState"] }),
);

export type TopicId = IdOf<typeof TopicKind>;
export const TopicId = str<TopicId>();

/** A tutor workspace: topics, the sessions that teach them, and the teaching instructions its agents read. */
export const TutorSpace = tutorPlugin.workspace("space", {
	leaf: false,
	make: { atLeast: editor, for: "people" },
	input: obj({}),
});

/** Every topic the reader may see, the one studied last first. */
export const AllTopics = tutorPlugin.selection("all", {
	kinds: [TopicKind],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});
