// Begin or Continue: opens the topic's lesson in the Tutor app.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, type Held, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type TopicId, type TopicKind, TutorApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { TutorRoute } from "./tutor-route.ts";

/** What Learn gives on a topic. */
type Learn = NonNullable<Held<typeof TopicKind.contract, readonly []>["can"]["learn"]>;

export function StudyButton({
	learn,
	fresh,
	quiet = false,
	workspace,
	topic,
}: {
	readonly learn: Learn;
	readonly fresh: boolean;
	/** One of several on a page, where none is the main button. */
	readonly quiet?: boolean;
	readonly workspace: WorkspaceId;
	readonly topic: TopicId;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(learn);
	const open = async () => {
		const done = await action.run((ctx) => learn.study({}, ctx));
		if (done.kind !== "done") return;
		const piece = TutorRoute.format({ kind: "lesson", session: done.value });
		links.open({ kind: "thing", workspace, thing: topic }, { kind: "app", app: TutorApp, piece });
	};
	return (
		<>
			<Button hierarchy={quiet ? "secondary" : "primary"} onClick={open} pending={action.pending}>
				{t(fresh ? "begin" : "study")}
			</Button>
			<ErrorLine text={action.error} />
		</>
	);
}
