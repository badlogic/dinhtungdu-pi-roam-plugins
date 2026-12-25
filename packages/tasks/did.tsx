// A line in the project's conversation about what was done with its sessions, with its way back where Pi has one. The
// person undoes it as themselves, by what they may do in the project.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ArchiveIcon,
	ChatBubbleIcon,
	EditIcon,
	ErrorLine,
	StopCircleIcon,
	UnarchiveIcon,
	useAction,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentType, Fragment } from "react";
import type { Did } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./work.module.css";

const ICONS: Readonly<Record<Did["did"], ComponentType>> = {
	archived: ArchiveIcon,
	restored: UnarchiveIcon,
	renamed: EditIcon,
	stopped: StopCircleIcon,
	told: ChatBubbleIcon,
};

/** Stands for a name while the words around it are cut out of a text; its quotes are cut with it. */
const NAME = "\u0000";
const QUOTED = `“${NAME}”`;

export function DidSaid({ entry }: EntryRendererProps<Did>) {
	const { t } = useMessages(messages);
	const { did, sessions } = entry.data;
	const [first] = sessions;
	if (first === undefined) return null;
	const { name, was } = first;
	const count = sessions.length;
	const Icon = ICONS[did];
	const words = {
		archived: (one: string) => t("didArchive", count, one),
		restored: (one: string) => t("didRestore", count, one),
		renamed: (one: string, before: string) => t("didRename", before, one),
		stopped: (one: string) => t("didStop", one),
		told: (one: string) => t("didTell", one),
	}[did];
	const names = did === "renamed" ? [was, name] : [name];
	return (
		<div data-tung-did={did}>
			<div className={styles.did}>
				<Icon />
				<span
					className={styles.didWords}
					title={count === 1 ? words(name, was) : sessions.map((one) => one.name).join("\n")}
				>
					{/* A name too long is cut, and what is said of it stays whole. No quote behind the cut: it would stand off it. */}
					{words(NAME, NAME)
						.split(QUOTED)
						.map((said, nth) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: the words of one line do not change.
							<Fragment key={nth}>
								{nth === 0 ? null : <span className={styles.didName}>{`“${names[nth - 1]}”`}</span>}
								<span>{said}</span>
							</Fragment>
						))}
				</span>
				{did === "archived" ? <BackFromArchive sessions={sessions} /> : null}
				{did === "renamed" ? <NameBefore name={name} session={first.session as WorkspaceId} was={was} /> : null}
			</div>
		</div>
	);
}

const CHILDREN = ["children"] as const;

/** Undo, while any of them is still in the Archive. */
function BackFromArchive({ sessions }: { readonly sessions: Did["sessions"] }) {
	const parent = sessions[0]?.parent as WorkspaceId;
	const hold = useWorkspace(parent, CHILDREN);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const move = held?.can.move;
	const action = useAction(move);
	if (held === undefined || move === undefined) return null;
	const live = new Set<string>(held.data.children.rows.map(({ workspace }) => workspace));
	const away = sessions.filter(({ session, parent: at }) => at === parent && !live.has(session));
	return (
		<Undo
			action={action}
			press={async (ctx) => {
				for (const { session } of away)
					await move.archiveWorkspace({ workspace: session as WorkspaceId, archived: false }, ctx);
			}}
			there={away.length > 0}
		/>
	);
}

const INFO = ["info"] as const;

/** Undo, while it still has the name it was given. */
function NameBefore({
	session,
	name,
	was,
}: {
	readonly session: WorkspaceId;
	readonly name: string;
	readonly was: string;
}) {
	const hold = useWorkspace(session, INFO);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const rename = held?.can.rename;
	const action = useAction(rename);
	if (rename === undefined) return null;
	return (
		<Undo
			action={action}
			press={async (ctx) => void (await rename.setName({ name: was }, ctx))}
			there={held?.data.info.name === name}
		/>
	);
}

function Undo({
	action,
	press,
	there,
}: {
	readonly action: ReturnType<typeof useAction>;
	readonly press: Parameters<ReturnType<typeof useAction>["run"]>[0];
	readonly there: boolean;
}) {
	const { t } = useMessages(messages);
	return (
		<>
			{there ? (
				<Button
					className={styles.undo}
					data-tung-undo=""
					density="compact"
					hierarchy="tertiary"
					onClick={() => void action.run(press)}
					pending={action.pending}
				>
					{t("undo")}
				</Button>
			) : null}
			<ErrorLine text={action.error} />
		</>
	);
}
