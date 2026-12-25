// The sheets that make an automation and change one, and what Pi's own "+ New" shows for it.
import { Button, Input } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	type Held,
	type MakeProps,
	PickRow,
	RowList,
	SheetFrame,
	useAction,
	useMakeIn,
	useMakeState,
	useMessages,
	useSelection,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useId, useMemo, useState } from "react";
import styles from "./automations.module.css";
import { AutomationKind, type Make, ProjectsHere, SessionsHere, type State } from "./contract.ts";
import { draftOf, Fields, Plan, read } from "./fields.tsx";
import { messages } from "./messages.ts";

const NONE = [] as const;
const INFO = ["info"] as const;
export type Steer = NonNullable<Held<typeof AutomationKind.contract, typeof NONE>["can"]["steer"]>;

/** A name from the prompt's first words. */
export function nameOf(prompt: string): string {
	const line = prompt.trim().split("\n")[0] ?? "";
	if (line.length <= 48) return line.replace(/[.:]$/, "");
	return `${line.slice(0, 48).replace(/\s+\S*$/, "")}…`;
}

export function NewSheet({ onClose }: { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const makeIn = useMakeIn();
	const action = useAction();
	const { places, loading } = usePlaces();
	const [draft, setDraft] = useState(() => draftOf(undefined, Date.now()));
	const [chosen, setChosen] = useState<WorkspaceId | undefined>(undefined);
	const place = chosen ?? places[0]?.value;
	const keeps = places.find((one) => one.value === place)?.keeps === true;
	const said = read(draft, Date.now());
	const make = async () => {
		if ("missing" in said || place === undefined) return;
		const { input } = said;
		const made = await action.run((ctx) => makeIn(place, AutomationKind, { name: nameOf(input.prompt), input }, ctx));
		if (made.kind === "done") onClose();
	};
	return (
		<SheetFrame onClose={onClose} title={t("add")}>
			<div className={styles.form} data-automation-form="new">
				<Fields autoFocus disabled={action.pending} draft={draft} inSession={keeps} onChange={setDraft} />
				{places.length === 0 ? null : (
					<RowList>
						<PickRow
							data={{ "data-automation-place": place ?? "" }}
							description={keeps ? t("whereKeeps") : undefined}
							label={t("where")}
							onPick={setChosen}
							options={places}
							placeholder={t("choose")}
							value={place ?? ("" as WorkspaceId)}
						/>
					</RowList>
				)}
				<ErrorLine text={action.error} />
				<div className={styles.foot}>
					{places.length === 0 && !loading ? (
						<p className={styles.plan} data-automation-nowhere="">
							{t("needWhere")}
						</p>
					) : (
						<Plan draft={draft} />
					)}
					<Button
						className={styles.save}
						data-automation-make=""
						data-studio-ends=""
						disabled={"missing" in said || place === undefined}
						hierarchy="primary"
						onClick={() => void make()}
						pending={action.pending}
					>
						{t("make")}
					</Button>
				</div>
			</div>
		</SheetFrame>
	);
}

/** Where one can live: every project, each run a new session, and the newest sessions, one kept for all runs. */
function usePlaces() {
	const { t } = useMessages(messages);
	const projects = useSelection(ProjectsHere, { workspace: PI_WORKSPACE });
	const sessions = useSelection(SessionsHere, { workspace: PI_WORKSPACE });
	const places = useMemo(
		() => [
			...(projects.kind === "ready" ? projects.rows : []).map((row) => ({
				value: row.row,
				label: t("fresh", row.name),
				keeps: false,
			})),
			...(sessions.kind === "ready" ? sessions.rows : []).map((row) => ({
				value: row.row,
				label: t("same", row.name),
				keeps: true,
			})),
		],
		[projects, sessions, t],
	);
	return { places, loading: projects.kind === "loading" || sessions.kind === "loading" };
}

function Name({
	value,
	onChange,
	disabled,
}: {
	readonly value: string;
	readonly onChange: (name: string) => void;
	readonly disabled: boolean;
}) {
	const id = useId();
	const { t } = useMessages(messages);
	return (
		<div className={styles.field}>
			<label htmlFor={id}>{t("name")}</label>
			<Input
				data-automation-name=""
				disabled={disabled}
				id={id}
				maxLength={200}
				onChange={(event) => onChange(event.currentTarget.value)}
				value={value}
			/>
		</div>
	);
}

export function ChangeSheet({
	thing,
	name: before,
	place,
	state,
	steer,
	onClose,
	onSaved,
}: {
	readonly thing: string;
	readonly name: string;
	readonly place: WorkspaceId;
	readonly state: State;
	readonly steer: Steer;
	readonly onClose: () => void;
	readonly onSaved: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(steer);
	const where = useWorkspace(place, NONE);
	const inSession = useIsSession(place);
	const rename = where.kind === "ready" ? where.held.can.rename : undefined;
	const [began] = useState(() => draftOf(state, Date.now()));
	const [draft, setDraft] = useState(began);
	const [name, setName] = useState(before);
	const said = read(draft, Date.now());
	// One that is over keeps its time as long as only its words change.
	const words = { ...draftOf(state, 0), prompt: draft.prompt, limit: draft.limit, quiet: draft.quiet };
	const sameTime = JSON.stringify(whenIn(words)) === JSON.stringify(whenIn(draft));
	const missing = "missing" in said && !(said.missing === "past" && sameTime && draft.prompt.trim() !== "");
	const changed = JSON.stringify(draft) !== JSON.stringify(began) || (name.trim() !== "" && name.trim() !== before);
	const save = async () => {
		const saved = await action.run(async (ctx) => {
			const to = name.trim();
			if (to !== "" && to !== before) await rename?.renameThing({ thing: thing as ThingId, name: to }, ctx);
			if ("input" in said) await steer.change(said.input, ctx);
			else await steer.change({ prompt: draft.prompt.trim(), quiet: draft.quiet }, ctx);
		});
		if (saved.kind === "done") onSaved();
	};
	return (
		<SheetFrame onClose={onClose} title={t("change")}>
			<div className={styles.form} data-automation-form="change">
				<Fields disabled={action.pending} draft={draft} inSession={inSession} onChange={setDraft} />
				{rename === undefined ? null : <Name disabled={action.pending} onChange={setName} value={name} />}
				<ErrorLine text={action.error} />
				<div className={styles.foot}>
					{sameTime && "missing" in said && said.missing === "past" ? null : <Plan asks draft={draft} />}
					{changed ? (
						<Button
							className={styles.save}
							data-automation-save=""
							data-studio-ends=""
							disabled={missing}
							hierarchy="primary"
							onClick={() => void save()}
							pending={action.pending}
						>
							{t("save")}
						</Button>
					) : null}
				</div>
			</div>
		</SheetFrame>
	);
}

/** Whether `place` is a session, once that is known. */
function useIsSession(place: WorkspaceId): boolean {
	const where = useWorkspace(place, INFO);
	return where.kind === "ready" && where.held.data.info.kind === SessionWorkspace.name;
}

const whenIn = ({ kind, date, time, days, every, unit }: ReturnType<typeof draftOf>) => [
	kind,
	date,
	time,
	days,
	every,
	unit,
];

/** In "+ New": the place is the one it is pressed in, and the frame has the name and the button. */
export function MakeAutomation({ workspace, onState, blocked, prefill }: MakeProps<Make>) {
	const inSession = useIsSession(workspace);
	const { t } = useMessages(messages);
	const [draft, setDraft] = useState(() => {
		const empty = draftOf(undefined, Date.now());
		return prefill?.prompt === undefined ? empty : { ...empty, prompt: prefill.prompt };
	});
	useMakeState(onState, () => {
		const said = read(draft, Date.now());
		if ("missing" in said) return { kind: "missing", line: t(said.missing) };
		return { kind: "ready", input: said.input, name: nameOf(said.input.prompt) };
	}, [draft, t]);
	return (
		<div className={styles.form}>
			<Fields disabled={blocked} inSession={inSession} draft={draft} onChange={setDraft} />
			<Plan draft={draft} />
		</div>
	);
}
