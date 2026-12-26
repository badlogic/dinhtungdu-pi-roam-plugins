// What waits for the reader (`useWaiting`): the open requests they may answer themselves, by the session that asks, from
// their own Inbox, so it is each person's own. Read again at each change of the Inbox and each reconnect; the last read
// stays shown meanwhile.

import { RequestInbox, type RequestView, type SessionId } from "@earendil-works/pi-roam/v1";
import { PageConnection, useAction, useHeld, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";

/** The requests waiting for the reader by session, the oldest first. */
export type Waiting = ReadonlyMap<SessionId, readonly RequestView[]>;

const READ = ["revision"] as const;

/** One read's rows (the Inbox's most), and how many reads at most: beyond that the Inbox itself is the place. */
const PAGE = 100;
const PAGES_MAX = 5;

const NOTHING: Waiting = new Map();

/** What waits for the reader (see the file's head); nothing until it is read, or where it can't be. */
export function useWaiting(): Waiting {
	const hold = useHeld(RequestInbox, {}, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const connection = useRegistry(PageConnection);
	const connected = connection === undefined || connection === "connected";
	const { overlap } = useAction(held);
	const [waiting, setWaiting] = useState(NOTHING);
	useEffect(() => {
		if (held === undefined || !connected || revision === undefined) return;
		let current = true;
		void overlap(async (ctx) => {
			const views: RequestView[] = [];
			let after: RequestView["request"] | undefined;
			for (let page = 0; page < PAGES_MAX; page++) {
				const read = await held.plain.actionablePage(
					{ limit: PAGE, ...(after === undefined ? {} : { after }) },
					ctx,
				);
				views.push(...read.rows);
				after = read.next;
				if (after === undefined) break;
			}
			return bySession(views);
		}).then((read) => {
			if (current && read.kind === "done") setWaiting(read.value);
		});
		return () => {
			current = false;
		};
	}, [held, connected, revision, overlap]);
	return waiting;
}

/** `views` by the session whose agent asks; one asked elsewhere is no thread's. */
function bySession(views: readonly RequestView[]): Waiting {
	const waiting = new Map<SessionId, RequestView[]>();
	for (const view of [...views].sort((a, b) => a.raisedAt - b.raisedAt)) {
		const session = view.conversation?.session;
		if (session === undefined) continue;
		const asked = waiting.get(session);
		if (asked === undefined) waiting.set(session, [view]);
		else asked.push(view);
	}
	return waiting;
}
