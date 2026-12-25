// The queue's place in every composer of a session. Pi gives a plugin one there, with the conversation it writes to, only as
// a way to attach files: this is one that attaches none, and what the queue does to a composer hangs on it.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { AttacherProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useRef, useState } from "react";
import { messages } from "./messages.ts";
import { ComposerWorks } from "./send-hold.tsx";
import { WaitingMessages } from "./waiting.tsx";

export function InComposer({ where, report }: AttacherProps) {
	const { t } = useMessages(messages);
	const mark = useRef<HTMLSpanElement>(null);
	const [composer, setComposer] = useState<HTMLElement>();
	useEffect(() => report({ kind: "none", why: t("attachesNothing") }), [report, t]);
	useEffect(() => {
		setComposer(mark.current?.parentElement?.querySelector<HTMLElement>("[data-composer]") ?? undefined);
	}, []);
	return (
		<>
			<span hidden ref={mark} />
			<ComposerWorks composer={composer} where={where} />
			<WaitingMessages composer={composer} where={where} />
		</>
	);
}
