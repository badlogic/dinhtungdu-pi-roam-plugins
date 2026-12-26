// The proof inside a conversation: what an agent proposed, with its buttons, and what Pi said to it for a goal in few
// words.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps, ItemCall, Label, ToolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./checks.module.css";
import { type Said, SessionChecks } from "./contract.ts";
import { messages } from "./messages.ts";
import { Proposal } from "./setup.tsx";

type Verb = `card${"Proposed" | "Proposing" | "Ran" | "Running" | "Said" | "Saying" | "Proved" | "Proving"}`;
const label = (verb: Verb): Label => ({
	kind: "agent",
	verb: messages.message(verb),
});

export const proposeCard: ToolCard = {
	describe: () => label("cardProposed"),
	running: () => label("cardProposing"),
	standalone: true,
	item: Proposed,
};

export const runCard: ToolCard = {
	describe: () => label("cardRan"),
	running: () => label("cardRunning"),
};

export const pointsCard: ToolCard = { describe: () => label("cardSaid"), running: () => label("cardSaying") };
export const proveCard: ToolCard = { describe: () => label("cardProved"), running: () => label("cardProving") };

function Proposed({ call }: { readonly call: ItemCall }) {
	return <Pending session={call.session} />;
}

const NOW = ["now"] as const;

/** What waits for a yes, wherever in the conversation it was proposed; once it is decided, what is in force. */
function Pending({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(SessionChecks, { session }, NOW);
	if (hold.kind !== "ready") return null;
	const { commands, proposed } = hold.held.data.now;
	if (proposed !== null)
		return (
			<div className={styles.here}>
				<Proposal checks={hold.held.plain} commands={commands} proposed={proposed} />
			</div>
		);
	return (
		<p className={styles.settled} data-tung-checks-settled="">
			{commands.length === 0 ? t("settledNone") : `${t("settled")}: ${commands.join(", ")}`}
		</p>
	);
}

/** Pi's words for a goal: what the person wants, or which try begins. What the checks said is in the pane. */
export function SaidHere({ entry }: EntryRendererProps<Said>) {
	const { t } = useMessages(messages);
	const { kind, text, round, of } = entry.data;
	return (
		<div className={styles.said} data-tung-said={kind}>
			{kind === "aim" ? (
				<>
					<span className={styles.hint}>{t("saidGoal")}</span>
					<p className={styles.wish}>{text}</p>
				</>
			) : (
				t("saidAgain", round, of)
			)}
		</div>
	);
}
