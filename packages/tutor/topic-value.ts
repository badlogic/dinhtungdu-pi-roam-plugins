// A topic's stored state: one value, so an answer and the level it leads to are one write.
import { arr, int, nullable, obj, type Static, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Answer, Topic, TopicKind } from "./contract.ts";
import { tutorPlugin } from "./plugin.ts";
import { emptyTopic } from "./rules.ts";

const Stored = obj({
	topic: Topic,
	/** The newest answers, oldest first. */
	log: arr(Answer),
	/** The latest study session, and when it was started or last recorded an answer. */
	session: nullable(WorkspaceId),
	studiedAt: int(),
});
export type Stored = Static<typeof Stored>;

export const EMPTY: Stored = { topic: emptyTopic(), log: [], session: null, studiedAt: 0 };

export const TopicValue = tutorPlugin.thingValue(TopicKind, "topic-state", {
	version: 1,
	schema: Stored,
	empty: EMPTY,
});
