// How calm a chat is, as rules over its rows alone: which take no room, and which quiet lines are one. What a row holds
// is read from the page, and what is found out here put on it, by `quiet-rows.ts`. A plugin says of what it draws how
// quiet that is, by the marks in Studio's README ("For other plugins"); everything else is decided here.

/** A row of the conversation, as far as it matters here. */
export type RowSeen = {
	/** The entry it shows, or what else names it; the same as long as it is there. */
	readonly key: string;
	/**
	 * `message`: somebody's, to the agent. `work`: what the agent does about it, step or words on the way. `none`: there
	 * is nothing of it to see. `other`: whatever else, a failure or a request of Pi's, which always stays.
	 */
	readonly part: "message" | "work" | "none" | "other";
	/** A message: its whole turn is quiet, at a quiet Detail level or at every one. */
	readonly turn?: "quiet" | "always" | undefined;
	/** A quiet line stands in it; one that `stays` does so at every level. */
	readonly line?: "quiet" | "stays" | undefined;
	/** Something in it stays in sight whatever is quiet around it. */
	readonly keeps?: boolean;
	/** Somebody came here by a link or a search: its turn is shown as it was. */
	readonly visited?: boolean;
	/** A style has taken its room for now. It may give it back without a word, so it is judged as any other. */
	readonly hidden?: boolean;
	/** Its line is unfolded: somebody reads it. */
	readonly open?: boolean;
	/** It has a way to what was said before, for where nothing else is there to see. */
	readonly leads?: boolean;
};

/** What is known of the list beside its rows. */
export type Around = {
	/** Whether Pi's Detail level is a quiet one. */
	readonly quiet: boolean;
	/** The conversation's beginning is among the rows. */
	readonly begins: boolean;
};

export type Calm = {
	/**
	 * The rows that take no room, by index. Something that always stays may come to one of them later, or go: a style
	 * leaves such a row in sight, so it is among these all the same.
	 */
	readonly away: ReadonlySet<number>;
	/** The messages among them whose whole turn is quiet. */
	readonly turns: readonly number[];
	/** With those away there is nothing at all to see. */
	readonly nothing: boolean;
	/** The rows that are quiet lines. */
	readonly lines: ReadonlySet<number>;
};

export function calmOf(rows: readonly RowSeen[], { quiet, begins }: Around): Calm {
	const away = new Set<number>();
	const turns: number[] = [];
	/** The rows a visit shows as they were. */
	const visited = new Set<number>();
	const isQuiet = (at: number) => rows[at]?.turn === "always" || (quiet && rows[at]?.turn === "quiet");
	const messages = rows.flatMap(({ part }, at) => (part === "message" ? [at] : []));
	for (const [nth, at] of messages.entries()) {
		if (!isQuiet(at)) continue;
		const end = messages[nth + 1] ?? rows.length;
		const turn = Array.from({ length: end - at }, (_, more) => at + more);
		if (turn.some((one) => rows[one]?.visited)) {
			for (const one of turn) visited.add(one);
			continue;
		}
		away.add(at);
		turns.push(at);
		for (const one of turn) if (rows[one]?.part === "work") away.add(one);
	}
	// The list may begin amid a turn, its message not drawn: one without an answer was a quiet one's, as the next is.
	const first = messages[0];
	if (first !== undefined && isQuiet(first)) {
		const cut = rows.slice(0, first);
		if (!cut.some(({ visited, keeps }) => visited || keeps))
			for (const [at, { part }] of cut.entries()) if (part === "work") away.add(at);
	}
	const lines = new Set<number>();
	for (const [at, { line, keeps }] of rows.entries())
		if (line !== undefined && !keeps && !visited.has(at) && !away.has(at)) lines.add(at);
	const isSeen = (at: number) =>
		rows[at]?.part !== "none" && !rows[at]?.hidden && (!away.has(at) || rows[at]?.keeps === true);
	if (quiet) {
		// What a session was begun with is reachable at its top.
		const top = begins ? rows.findIndex((_, at) => isSeen(at)) : -1;
		const tucked = [...lines].filter((at) => at !== top && rows[at]?.line !== "stays" && !rows[at]?.visited);
		// None of them where nothing else is there to see.
		if (rows.some((_, at) => isSeen(at) && !tucked.includes(at))) for (const at of tucked) away.add(at);
	}
	return { away, turns, nothing: !rows.some((_, at) => isSeen(at)), lines };
}

/**
 * What is shown all the same where the list is `stuck`: it draws no more rows, and those it has leave a screen to fill.
 * `earlier`: the message whose way to what was said before stands in the place of all. Else, with nothing to see, the
 * `lines` of the quiet turns; `were` they shown before, they stay.
 */
export function leftOf(
	rows: readonly RowSeen[],
	{ turns, nothing }: Pick<Calm, "turns" | "nothing">,
	{ begins, stuck, were }: { readonly begins: boolean; readonly stuck: boolean; readonly were: boolean },
): { readonly earlier?: number; readonly lines: readonly number[] } {
	const first = rows.findIndex(({ part }) => part === "message");
	if (stuck && !begins && turns.includes(first) && rows[first]?.leads === true) return { earlier: first, lines: [] };
	return { lines: were || (stuck && nothing) ? turns : [] };
}

export type Run = {
	/** The indexes of its first and its last row. */
	readonly from: number;
	readonly to: number;
	/** How many lines it is; not what isn't seen between them. */
	readonly count: number;
	readonly shown: boolean;
};

/**
 * The runs of two lines and more among what isn't `away`. `unfolded`: the keys of the lines of a run a person unfolded;
 * one that comes to such a run stands in it. One read by itself while its run is folded is left out of it, so that
 * nothing is folded over it.
 */
export function runsOf(
	rows: readonly RowSeen[],
	{ away, lines: quiet }: Pick<Calm, "away" | "lines">,
	unfolded: ReadonlySet<string>,
): readonly Run[] {
	const runs: Run[] = [];
	let lines: number[] = [];
	const end = () => {
		const shown = lines.some((at) => unfolded.has(rows[at]?.key ?? ""));
		let part: number[] = [];
		const close = () => {
			const [from, to] = [part[0], part.at(-1)];
			if (from !== undefined && to !== undefined && part.length > 1)
				runs.push({ from, to, count: part.length, shown });
			part = [];
		};
		for (const at of lines) {
			if (rows[at]?.open === true && !shown) close();
			else part.push(at);
		}
		close();
		lines = [];
	};
	for (const [at, { part, keeps }] of rows.entries()) {
		if (quiet.has(at)) lines.push(at);
		else if (part !== "none" && (!away.has(at) || keeps)) end();
	}
	end();
	return runs;
}
