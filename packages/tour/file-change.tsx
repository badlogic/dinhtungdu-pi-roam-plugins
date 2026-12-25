// One file of a step: its name and how much changed, and under it the lines that did, once it is open.

import type { LocationInput } from "@earendil-works/pi-roam/v1/harness";
import {
	ChevronRightIcon,
	CodeLines,
	codeLanguage,
	ErrorLine,
	ExpandMoreIcon,
	RowNote,
	type ShownLines,
	useCodeColors,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { useAsked } from "./asked.ts";
import { Counts } from "./counts.tsx";
import { messages } from "./messages.ts";
import { linesOf, type PatchLine } from "./patch.ts";
import type { Change, Entry, Review } from "./read.ts";
import styles from "./tour.module.css";

/** Said of a file that is not only changed. */
const WORDS: Partial<Record<Entry["status"], "added" | "deleted" | "renamed" | "copied">> = {
	added: "added",
	deleted: "deleted",
	renamed: "renamed",
	copied: "copied",
};

export function FileChange({
	entry,
	change,
	review,
	location,
	opened,
	since,
}: {
	readonly entry: Entry;
	readonly change: Change;
	readonly review: Review;
	readonly location: LocationInput;
	readonly opened: boolean;
	/** It is not as the tour read it. */
	readonly since: boolean;
}) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(opened);
	const { path, status, additions, deletions, binary, count } = entry;
	const cut = path.replace(/\/$/, "").lastIndexOf("/") + 1;
	const word = WORDS[status];
	// There are no lines to open: its head says what it is.
	const told = binary ? t("binary") : path.endsWith("/") ? t("files", count) : undefined;
	const head = (
		<>
			<span className={styles.path}>
				<strong>{path.slice(cut)}</strong>
				{cut === 0 ? null : <span>{path.slice(0, cut - 1)}</span>}
				{since ? <span className={styles.since}>{t("changedSince")}</span> : null}
			</span>
			<span className={styles.fileEnd}>
				{word === undefined ? null : t(word)}
				{told === undefined ? <Counts additions={additions} deletions={deletions} /> : <span>{told}</span>}
			</span>
		</>
	);
	return (
		<section className={styles.file} data-tung-tour-file={path}>
			{told === undefined ? (
				<button
					aria-expanded={open}
					className={styles.fileHead}
					onClick={() => setOpen(!open)}
					title={path}
					type="button"
				>
					<span aria-hidden="true" className={styles.chevron}>
						{open ? <ExpandMoreIcon /> : <ChevronRightIcon />}
					</span>
					{head}
				</button>
			) : (
				<div className={styles.fileHead}>{head}</div>
			)}
			{open && told === undefined ? (
				<Body change={change} entry={entry} location={location} review={review} />
			) : null}
		</section>
	);
}

function Body({
	entry,
	change,
	review,
	location,
}: {
	readonly entry: Entry;
	readonly change: Change;
	readonly review: Review;
	readonly location: LocationInput;
}) {
	const { t } = useMessages(messages);
	const { path, previous, status } = entry;
	const patch = useAsked(`${change.at}`, (ctx) =>
		review.patch({ at: location, range: change.range, path, ...(previous === undefined ? {} : { previous }) }, ctx),
	);
	const lines = useMemo(() => {
		if (patch.kind !== "ready") return [];
		const all = linesOf(patch.value.text);
		// A whole file that came or went has no place in it to name.
		return status === "added" || status === "deleted" ? all.filter(({ kind }) => kind !== "place") : all;
	}, [patch, status]);
	if (patch.kind === "loading") return <Note>{t("loading")}</Note>;
	if (patch.kind === "failed") return <ErrorLine text={patch.error} />;
	if (lines.length === 0) return <Note>{t("noLines")}</Note>;
	return (
		<>
			<Lines language={codeLanguage(path)} lines={lines} />
			{patch.value.cut ? <Note>{t("patchCut")}</Note> : null}
		</>
	);
}

const Note = ({ children }: { readonly children: ReactNode }) => (
	<div className={styles.fileNote}>
		<RowNote>{children}</RowNote>
	</div>
);

const NO_COLORS = { from: 0, lines: [] };

/** The lines in the colors of their language: read as one text, since most of a patch reads on. */
function Lines({ lines, language }: { readonly lines: readonly PatchLine[]; readonly language: string | undefined }) {
	const { t } = useMessages(messages);
	const [shown, setShown] = useState<ShownLines>();
	const texts = useMemo(() => lines.map(({ kind, text }) => (kind === "place" ? "" : text)), [lines]);
	const code = useMemo(() => texts.join("\n"), [texts]);
	const colors = useCodeColors(code, language, shown);
	const line = useCallback(
		(index: number, content: ReactNode) => {
			const each = lines[index]!;
			return (
				<div className={styles.line} data-kind={each.kind}>
					{each.kind === "place" ? t("line", each.line, each.text) : content}
				</div>
			);
		},
		[lines, t],
	);
	return (
		<div className={styles.lines} data-selectable="" data-tung-tour-lines="">
			<CodeLines colors={language === undefined ? NO_COLORS : colors} line={line} lines={texts} onShown={setShown} />
		</div>
	);
}
