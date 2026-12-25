// A question only the person can answer, as one card: its answers to press, the one recommended first and why. Answered
// it is one line, the question and the answer, which can be changed as long as nothing was built on it. The same card
// stands in the chat, in the session that asked, and on the project's page; the Inbox has Pi's sheet with the same answers.
import { Button, Input } from "@earendil-works/elanor-react";
import type { Static, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	ErrorLine,
	type RequestFormProps,
	useAction,
	useLinks,
	useMessages,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { stands } from "./cards.ts";
import { type TasksId, TasksKind } from "./contract.ts";
import styles from "./decision.module.css";
import { canChange, LEAD } from "./decisions.ts";
import { Face } from "./face.tsx";
import { messages } from "./messages.ts";
import { type DecisionRequest, REQUEST_CARD } from "./request.ts";
import type { Decision, Question } from "./shapes.ts";

const READ = ["decisions"] as const;
const TITLES = ["tasks"] as const;

type Asks = Pick<Decision, "question" | "options" | "because" | "unanswered">;

/** `where`: a place that reaches the project's work. `by`: it says which piece asks. */
export function DecisionCard({
	where,
	list,
	id,
	asks,
	by = false,
}: {
	readonly where: WorkspaceId;
	readonly list: TasksId;
	readonly id: number;
	/** What is known of it already, drawn until the rest is. */
	readonly asks?: Asks | undefined;
	readonly by?: boolean;
}) {
	const { t } = useMessages(messages);
	const hold = useThing(TasksKind, where, list, READ);
	const run = hold.kind === "ready" ? hold.held.can.run : undefined;
	const action = useAction(run);
	/** Pressed, and not heard of yet: it folds at once. */
	const [pressed, setPressed] = useState<string>();
	const [again, setAgain] = useState(false);
	const card = useRef<HTMLDivElement>(null);
	const one = hold.kind === "ready" ? hold.held.data.decisions.find((decision) => decision.id === id) : undefined;
	const isOpen = pressed === undefined && (one === undefined ? hold.kind !== "ready" : one.state === "open");
	useLayoutEffect(() => {
		if (isOpen && card.current !== null) return stands(list, id, card.current);
	}, [isOpen, list, id]);
	const drawn = one ?? asks;
	if (drawn === undefined) return null;
	const answer = async (text: string) => {
		setPressed(text);
		setAgain(false);
		await action.run((ctx) => run?.decide({ decision: id, text }, ctx) ?? Promise.resolve({}));
		// From here on it is as the project has it: answered, or, after an error, still open.
		setPressed(undefined);
	};
	if (!isOpen && !again) {
		const said =
			pressed ?? (one?.state === "answered" ? one.answer : t(one?.state === "left" ? "leftToPi" : "noLonger"));
		return (
			<>
				<div className={styles.line} data-tung-decided={id} ref={card}>
					<CheckIcon />
					<span className={styles.asked}>{firstLine(drawn.question)}</span>
					<strong data-quiet={one?.state === "closed" ? "" : undefined}>{said}</strong>
					{run === undefined || one === undefined || pressed !== undefined || !canChange(one) ? null : (
						<Button
							className={styles.change}
							data-tung-decision-change=""
							density="compact"
							hierarchy="tertiary"
							onClick={() => setAgain(true)}
						>
							{t("change")}
						</Button>
					)}
				</div>
				<ErrorLine text={action.error} />
			</>
		);
	}
	const piece = by && one !== undefined && one.task !== LEAD ? one : undefined;
	const other = () => {
		// While the press lasts: a phone brings its keyboard up for no other focus.
		writeNear(card.current);
		if (run !== undefined) void action.run((ctx) => run.other({ decision: id }, ctx));
	};
	return (
		<div className={styles.card} data-tung-decision={id} ref={card}>
			{piece === undefined ? null : <By list={list} session={piece.session} task={piece.task} where={where} />}
			<p className={styles.question}>{drawn.question}</p>
			<Answers
				asks={drawn}
				disabled={run === undefined || action.pending}
				now={again ? one?.answer : undefined}
				press={(text) => void answer(text)}
			>
				<Button
					// With no answers to press it is the one there is.
					className={drawn.options.length === 0 ? styles.option : styles.other}
					data-tung-decision-other=""
					hierarchy={drawn.options.length === 0 ? "secondary" : "tertiary"}
					onClick={other}
				>
					{t(drawn.options.length === 0 ? "inWords" : "somethingElse")}
				</Button>
				{again ? (
					<Button className={styles.other} hierarchy="tertiary" onClick={() => setAgain(false)}>
						{t("keep")}
					</Button>
				) : null}
			</Answers>
			{drawn.unanswered === "" || again ? null : (
				<p className={styles.unanswered}>{t("unanswered", drawn.unanswered)}</p>
			)}
			<ErrorLine text={action.error} />
		</div>
	);
}

/** The piece that asks, and the way to its session. */
function By({
	where,
	list,
	task,
	session,
}: {
	readonly where: WorkspaceId;
	readonly list: TasksId;
	readonly task: number;
	readonly session: WorkspaceId;
}) {
	const links = useLinks();
	const hold = useThing(TasksKind, where, list, TITLES);
	const title = hold.kind === "ready" ? hold.held.data.tasks.find(({ id }) => id === task)?.title : undefined;
	return (
		<a className={styles.by} href={links.href({ kind: "workspace", workspace: session })}>
			<Face mood="wants" session={session} size={16} />
			<span>{title}</span>
		</a>
	);
}

const firstLine = (question: string) => question.replaceAll(/\s+/g, " ");

/** The answers as buttons, the one recommended on a line of its own with why. `now`: the one given before. */
function Answers({
	asks: { options, because },
	disabled,
	now,
	press,
	children,
}: {
	readonly asks: Asks;
	readonly disabled: boolean;
	readonly now?: string | undefined;
	readonly press: (option: string) => void;
	/** What else can be done, after the last. */
	readonly children?: ReactNode;
}) {
	const { t } = useMessages(messages);
	const button = (option: string, first: boolean) => (
		<Button
			className={styles.option}
			data-tung-option={option}
			disabled={disabled || option === now}
			hierarchy={first ? "primary" : "secondary"}
			iconStart={option === now ? <CheckIcon /> : undefined}
			key={option}
			onClick={() => press(option)}
		>
			{option}
		</Button>
	);
	const [first, ...others] = options;
	const recommends = because !== "" && first !== undefined;
	return (
		<div className={styles.answers}>
			{recommends ? (
				<div className={styles.recommended}>
					{button(first, true)}
					<span>
						<strong>{t("recommended")}</strong> {because}
					</span>
				</div>
			) : null}
			{(recommends ? others : options).map((option) => button(option, false))}
			{children}
		</div>
	);
}

/** Puts the cursor in the message field that stands with `near`. */
function writeNear(near: HTMLElement | null): void {
	const around = near?.closest("[data-coding-session], [data-tung-home]") ?? document;
	const field = around.querySelector<HTMLElement>("[data-message]");
	if (field === null) return;
	// Scrolled to as well: an iPhone brings it over its keyboard by that.
	field.focus();
	getSelection()?.selectAllChildren(field);
	getSelection()?.collapseToEnd();
}

/**
 * What a decision's request says of itself, wherever Pi draws it. In a transcript Pi's card holds nothing but this, so
 * the whole of ours stands there (`decision.module.css` clears the rest); in the Inbox it is the question.
 */
export function DecisionWords({ input }: { readonly input: Question }) {
	const words = useRef<HTMLSpanElement>(null);
	const [here, setHere] = useState(false);
	useLayoutEffect(() => {
		setHere(words.current?.closest(`[data-transcript-entry="${REQUEST_CARD}"]`) != null);
	}, []);
	if (!here) return <span ref={words}>{input.question}</span>;
	return (
		<div className={styles.whole} data-tung-asks="">
			<DecisionCard asks={input} id={input.decision} list={input.list as TasksId} where={input.session} />
		</div>
	);
}

type Form = RequestFormProps<Static<typeof DecisionRequest.input>, Static<typeof DecisionRequest.answer>>;

/** The answers under it in the Inbox, with a field of its own there. */
export function DecisionForm({ input, compact, status, mine, canAnswer, pending, failed, answer }: Form) {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const [own, setOwn] = useState(input.options.length === 0);
	if (compact) return null;
	if (status === "resolved" && mine) return <p className={styles.mine}>{mine.text}</p>;
	if (!canAnswer) return null;
	const press = (words: string) => void answer({ text: words });
	return (
		<div className={styles.form} data-tung-decision-form="">
			<Answers asks={input} disabled={pending} press={press}>
				{own ? null : (
					<Button className={styles.other} hierarchy="tertiary" onClick={() => setOwn(true)}>
						{t("somethingElse")}
					</Button>
				)}
			</Answers>
			{own ? (
				<form
					className={styles.own}
					onSubmit={(event) => {
						event.preventDefault();
						if (text.trim() !== "") press(text.trim());
					}}
				>
					<Input
						aria-label={t("answerPlaceholder")}
						autoFocus={input.options.length > 0}
						onChange={(event) => setText(event.currentTarget.value)}
						placeholder={t("answerPlaceholder")}
						value={text}
					/>
					<Button disabled={text.trim() === ""} hierarchy="primary" pending={pending} type="submit">
						{t("answer")}
					</Button>
				</form>
			) : null}
			{input.unanswered === "" ? null : <p className={styles.unanswered}>{t("unanswered", input.unanswered)}</p>}
			{failed ? <ErrorLine text={t("notAnswered")} /> : null}
		</div>
	);
}
