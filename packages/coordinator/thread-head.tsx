// A thread's own buttons in the panel, in its session's header beside its name: Resolve or Reopen, Open in Coding and
// Close, back to the list. The header is Coding's, for every app that places a session; the buttons show only where the
// panel says what they do (`ThreadHead`), so nowhere else.

import { IconButton, Tooltip } from "@earendil-works/elanor-react";
import { CloseIcon, CodeIcon, RestartAltIcon, TaskAltIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { createContext, type ReactElement, useContext } from "react";
import { messages } from "./messages.ts";

/** What the panel's thread offers in its header. */
export type ThreadActs = {
	/** Resolved now, and the way to change that; none for a reader who may not. */
	readonly resolve: { readonly resolved: boolean; readonly pending: boolean; readonly toggle: () => void } | undefined;
	readonly openInCoding: () => void;
	readonly close: () => void;
};

/** The thread the panel shows; none in any other session. */
export const ThreadHead = createContext<ThreadActs | undefined>(undefined);

/** The buttons, in every session's header (`SessionParts`): nothing outside the panel. */
export function ThreadHeadItem() {
	const { t } = useMessages(messages);
	const acts = useContext(ThreadHead);
	if (acts === undefined) return null;
	const { resolve, openInCoding, close } = acts;
	return (
		<>
			{resolve === undefined ? null : (
				<Named name={t(resolve.resolved ? "reopen" : "resolve")}>
					<IconButton
						aria-label={t(resolve.resolved ? "reopen" : "resolve")}
						data-coordinator-resolve={resolve.resolved ? "resolved" : "open"}
						disabled={resolve.pending}
						hierarchy="tertiary"
						onClick={resolve.toggle}
					>
						{resolve.resolved ? <RestartAltIcon /> : <TaskAltIcon />}
					</IconButton>
				</Named>
			)}
			<Named name={t("openInCoding")}>
				<IconButton
					aria-label={t("openInCoding")}
					data-coordinator-coding=""
					hierarchy="tertiary"
					onClick={openInCoding}
				>
					<CodeIcon />
				</IconButton>
			</Named>
			<Named name={t("closeThread")}>
				<IconButton aria-label={t("closeThread")} data-coordinator-close="" hierarchy="tertiary" onClick={close}>
					<CloseIcon />
				</IconButton>
			</Named>
		</>
	);
}

/** An icon button with its name as its tooltip. */
function Named({ name, children }: { readonly name: string; readonly children: ReactElement }) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger render={children} />
			<Tooltip.Portal>
				<Tooltip.Positioner side="bottom">
					<Tooltip.Popup>{name}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
