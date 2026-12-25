// A project's conversation says so to Studio, which then has no lines there of what its agent did ("Ran 2 scripts"), only
// the sign that it works: a person sees what they wrote, what Pi answers and how the work stands. With Studio off they
// stand as Pi draws them. Nothing in Pi's page says which session is a project's conversation, so the mark is drawn in
// it, by the one place in every composer that takes no room: a way to attach files, which this is not.
import { useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { AttacherProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect } from "react";
import { Conversations } from "./contract.ts";
import { messages } from "./messages.ts";

const ALL = ["all"] as const;

export function QuietSteps({ where, report }: AttacherProps) {
	const { t } = useMessages(messages);
	useEffect(() => report({ kind: "none", why: t("attachesNothing") }), [report, t]);
	// The sidebar's part holds them as long as the page is open, so they are known before the chat is drawn.
	const hold = useHeld(Conversations, {}, ALL);
	const all = hold.kind === "ready" ? hold.held.data.all : [];
	return all.some(({ session }) => (session as string) === where.workspace) ? (
		<span data-quiet-steps="" hidden />
	) : null;
}
