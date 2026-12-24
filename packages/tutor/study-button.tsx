// Begin or Continue: opens the topic's study session in the coding app, where sessions are drawn.
import { Button } from "@earendil-works/elanor-react";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { ErrorLine, type Held, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";

/** What Learn gives on a topic. */
type Learn = NonNullable<Held<typeof TopicKind.contract, readonly []>["can"]["learn"]>;

export function StudyButton({ learn, fresh }: { readonly learn: Learn; readonly fresh: boolean }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(learn);
	const open = async () => {
		const done = await action.run((ctx) => learn.study({}, ctx));
		if (done.kind === "done")
			links.open({ kind: "workspace", workspace: done.value }, { kind: "app", app: CodingApp });
	};
	return (
		<>
			<Button hierarchy="primary" onClick={open} pending={action.pending}>
				{t(fresh ? "begin" : "study")}
			</Button>
			<ErrorLine text={action.error} />
		</>
	);
}
