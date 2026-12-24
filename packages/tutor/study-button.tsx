// Begin or Continue, and Keep in my notes: each opens the topic's lesson in the Tutor app.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, type Held, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type TopicId, type TopicKind, TutorApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { TutorRoute } from "./tutor-route.ts";

/** What Learn gives on a topic. */
type Learn = NonNullable<Held<typeof TopicKind.contract, readonly []>["can"]["learn"]>;

type Props = { readonly learn: Learn; readonly workspace: WorkspaceId; readonly topic: TopicId };

/** Runs `start`, which answers a session, and opens the topic's lesson on it. */
function useLesson({ learn, workspace, topic }: Props) {
	const links = useLinks();
	const action = useAction(learn);
	const open = async (start: "study" | "keep") => {
		const done = await action.run((ctx) => (start === "study" ? learn.study({}, ctx) : learn.keep({}, ctx)));
		if (done.kind !== "done") return;
		const piece = TutorRoute.format({ kind: "lesson", session: done.value });
		links.open({ kind: "thing", workspace, thing: topic }, { kind: "app", app: TutorApp, piece });
	};
	return { action, open };
}

export function StudyButton({ fresh, ...props }: Props & { readonly fresh: boolean }) {
	const { t } = useMessages(messages);
	const { action, open } = useLesson(props);
	return (
		<>
			<Button hierarchy="primary" onClick={() => open("study")} pending={action.pending}>
				{t(fresh ? "begin" : "study")}
			</Button>
			<ErrorLine text={action.error} />
		</>
	);
}

/** Asks the tutor to keep the topic in the learner's own notes; the lesson shows it at work. */
export function KeepButton(props: Props) {
	const { t } = useMessages(messages);
	const { action, open } = useLesson(props);
	return (
		<>
			<Button hierarchy="secondary" onClick={() => open("keep")} pending={action.pending}>
				{t("keep")}
			</Button>
			<ErrorLine text={action.error} />
		</>
	);
}
