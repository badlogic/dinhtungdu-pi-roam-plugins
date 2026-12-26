// All that can be done about one piece: the one thing to do next as its button, the rest as rows under it.
import { Button } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	CheckIcon,
	ChevronRightIcon,
	DeleteIcon,
	ErrorLine,
	OpenInNewIcon,
	RestartAltIcon,
	RowList,
	RowNote,
	RowSheet,
	useAction,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { Face, moodOf } from "./face.tsx";
import { messages } from "./messages.ts";
import { Pictures } from "./pictures.tsx";
import type { Run } from "./pieces.tsx";
import { outcomeOf } from "./points.ts";
import { ProofPart, useStands } from "./proof-part.tsx";
import type { Task } from "./shapes.ts";
import styles from "./work.module.css";

export function PieceSheet({
	piece,
	run,
	line,
	onClose,
}: {
	readonly piece: Task;
	readonly run: Run | undefined;
	/** How it stands, where that is more than its state: why it waits. */
	readonly line?: string;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(run);
	const { id: task, state, session, note, brief, title, said, pictures, worked } = piece;
	// One that was marked done before it began never had any.
	const gone = state === "done" && session === null && worked > 0;
	const stands = useStands(piece);
	const next = run === undefined ? undefined : nextOf(state, run, task);
	const told = brief === title ? "" : brief;
	// Said before it began: its session gets it with the rest.
	const since = said.map(({ by, text }, at) => (
		// biome-ignore lint/suspicious/noArrayIndexKey: they are only ever added to.
		<span className={styles.since} data-tung-piece-said="" key={at}>
			<strong>{by === "" ? t("project") : `${by}:`}</strong> {text}
		</span>
	));
	return (
		<RowSheet
			data={{ "data-tung-piece-sheet": String(task) }}
			Icon={() => <Face mood={moodOf(state)} session={session} size={16} />}
			line={line ?? stands}
			onClose={onClose}
			title={title}
		>
			{({ close }) => {
				const act = async (does: (ctx: Context) => Promise<unknown>) => {
					if ((await action.run(does)).kind === "done") close();
				};
				return (
					<div className={styles.sheet}>
						{/* What went wrong stands at its point. */}
						{note === "" || outcomeOf(piece) === "failed" ? null : <RowNote>{note}</RowNote>}
						{gone ? (
							<RowNote>
								<span data-tung-session-gone="">{t("sessionGone")}</span>
							</RowNote>
						) : null}
						{piece.points.length === 0 ? null : (
							<RowNote>
								<ProofPart piece={piece} />
							</RowNote>
						)}
						{pictures.length === 0 || piece.points.some(({ picture }) => picture !== "") ? null : (
							<Pictures shown={pictures.map((picture) => ({ task, title, picture }))} />
						)}
						{told === "" && since.length === 0 ? null : session === null ? (
							// Not begun: what it would be is what the person decides on.
							<RowNote>
								<span className={styles.brief}>
									{since}
									{told === "" ? null : <span className={styles.first}>{told}</span>}
								</span>
							</RowNote>
						) : (
							<RowNote>
								<details className={styles.told}>
									<summary>
										{t("told")}
										<ChevronRightIcon className={styles.turn} />
									</summary>
									<p className={styles.brief}>
										{since}
										{told === "" ? null : <span className={styles.first}>{told}</span>}
									</p>
								</details>
							</RowNote>
						)}
						<ErrorLine text={action.error} />
						{next === undefined ? null : (
							<Button
								className={styles.next}
								data-studio-ends=""
								data-tung-piece-next={next.name}
								hierarchy={next.name === "stop" ? "secondary" : "primary"}
								onClick={() => void act(next.does)}
								pending={action.pending}
							>
								{t(next.name)}
							</Button>
						)}
						<RowList>
							{session === null ? null : (
								<ActionRow
									data={{ "data-tung-piece-session": session }}
									Icon={OpenInNewIcon}
									label={t("openSession")}
									onChoose={() => links.open({ kind: "workspace", workspace: session })}
									plain
								/>
							)}
							{run === undefined || state === "done" || state === "proposed" ? null : (
								<ActionRow
									disabled={action.pending}
									Icon={CheckIcon}
									label={t("markDone")}
									onChoose={() => act((ctx) => run.done({ task }, ctx))}
									plain
								/>
							)}
							{run === undefined || session === null || state === "working" ? null : (
								<ActionRow
									disabled={action.pending}
									Icon={RestartAltIcon}
									label={t("again")}
									onChoose={() => act((ctx) => run.again({ task }, ctx))}
									plain
								/>
							)}
							{run === undefined || state === "working" ? null : (
								<ActionRow
									danger
									data={{ "data-tung-piece-remove": "" }}
									disabled={action.pending}
									Icon={DeleteIcon}
									label={t("remove")}
									onChoose={() => act((ctx) => run.remove({ task }, ctx))}
								/>
							)}
						</RowList>
					</div>
				);
			}}
		</RowSheet>
	);
}

function nextOf(state: Task["state"], run: Run, task: number) {
	switch (state) {
		case "proposed":
			return { name: "start", does: (ctx: Context) => run.start({ task }, ctx) } as const;
		case "working":
			return { name: "stop", does: (ctx: Context) => run.stop({ task }, ctx) } as const;
		case "stopped":
			return { name: "goOn", does: (ctx: Context) => run.goOn({ task }, ctx) } as const;
		case "review":
			return { name: "push", does: (ctx: Context) => run.land({ task }, ctx) } as const;
		default:
			return undefined;
	}
}
