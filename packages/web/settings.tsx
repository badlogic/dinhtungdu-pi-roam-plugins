// The Settings of the web tools, where Pi shows a place's: what agents may do there, one switch each, and which service
// searches. A service that needs a key asks for it right there and is used once it is kept; the one without a key is
// always there to go back to.
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { MANAGE } from "@earendil-works/pi-roam/v1/harness";
import {
	ActionRow,
	CheckRow,
	ErrorLine,
	InputRow,
	type MakeProps,
	PickRow,
	RowList,
	RowNote,
	SwitchRow,
	type ThingSettingsProps,
	useAction,
	useMakeState,
	useMessages,
	useOverriddenStart,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { ManageRow } from "@earendil-works/pi-roam/v1/web/harness";
import { useState } from "react";
import { SWITCHES, type Switch, WebKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { KEYLESS, SERVICE_IDS, SERVICES, type ServiceId } from "./services.ts";
import styles from "./settings.module.css";

export const SETTINGS_READ = ["disabled", "service", "keys", "google"] as const;

const LABELS = { search: "toolSearch", open: "toolOpen", check: "toolCheck" } as const;

export function WebSettings({ held, readOnly }: ThingSettingsProps<typeof WebKind, typeof SETTINGS_READ>) {
	const { disabled, service, keys, google } = held.data;
	const { t } = useMessages(messages);
	const flips = useAction(held);
	const edit = readOnly ? undefined : held.can.edit;
	return (
		<div data-tung-web-settings="">
			<RowNote>{t("note")}</RowNote>
			<Switches
				off={disabled}
				onSwitch={
					edit === undefined || flips.pending
						? undefined
						: (tool, on) => void flips.run((ctx) => edit.switchTool({ tool, on }, ctx))
				}
				row={SwitchRow}
			/>
			<ErrorLine text={flips.error} />
			<div className={styles.apart}>
				<ServicePart google={google} held={held} keys={keys} readOnly={readOnly} service={service} />
			</div>
		</div>
	);
}

function ServicePart({
	held,
	readOnly,
	service: chosen,
	keys,
	google,
}: Pick<ThingSettingsProps<typeof WebKind, typeof SETTINGS_READ>, "held" | "readOnly"> & {
	readonly service: ServiceId;
	readonly keys: readonly ServiceId[];
	readonly google: boolean;
}) {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const choose = readOnly ? undefined : held.can.pay;
	/** The service whose key is being put in; the one in use stays until it is kept. */
	const [asking, setAsking] = useState<ServiceId>();
	const [key, setKey] = useState("");
	// Where Antigravity isn't, nothing is said of it: the one without a key searches, and is what is chosen.
	const service = chosen === "google" && !google ? KEYLESS : chosen;
	const offered = SERVICE_IDS.filter((id) => id !== "google" || google);
	const shown = asking ?? service;
	const { name, key: needs } = SERVICES[shown];
	const nameOf = (id: ServiceId) =>
		id === "google" ? t("google") : t(SERVICES[id].key === undefined ? "free" : "keyed", SERVICES[id].name);
	const leave = () => {
		setAsking(undefined);
		setKey("");
	};
	const pick = (id: ServiceId) => {
		leave();
		if (id === service || choose === undefined) return;
		if (SERVICES[id].key !== undefined && !keys.includes(id)) setAsking(id);
		else void action.run((ctx) => choose.choose({ service: id }, ctx));
	};
	const save = async () => {
		if (asking === undefined || choose === undefined || key.trim() === "" || action.pending) return;
		const done = await action.run((ctx) => choose.keep({ service: asking, key: key.trim() }, ctx));
		if (done.kind === "done") leave();
	};
	return (
		<>
			<RowList data={{ "data-tung-web-service": shown }}>
				{choose === undefined ? (
					<ValueRow label={t("searchWith")} value={nameOf(service)} />
				) : (
					<PickRow
						data={{ "data-tung-web-pick": "" }}
						label={t("searchWith")}
						onPick={pick}
						options={offered.map((id) => ({ value: id, label: nameOf(id) }))}
						pending={action.pending}
						presentation="dropdown"
						value={shown}
					/>
				)}
				{asking === undefined || needs === undefined ? null : (
					<>
						<InputRow
							autoFocus
							data={{ "data-tung-web-key": "" }}
							label={t("keyFor", name)}
							onChange={setKey}
							onSubmit={() => void save()}
							placeholder={t("keyHint")}
							secret
							value={key}
						/>
						<ActionRow
							data={{ "data-tung-web-save": "" }}
							disabled={key.trim() === "" || action.pending}
							label={t("saveKey")}
							onChoose={() => void save()}
						/>
						<ActionRow href={needs.from} label={t("keyFrom")} plain />
					</>
				)}
				{asking !== undefined || needs === undefined ? null : (
					<ValueRow label={t("keyFor", name)} value={t("keyKept")} />
				)}
				{asking !== undefined || needs === undefined || choose === undefined ? null : (
					<ActionRow
						danger
						data={{ "data-tung-web-forget": "" }}
						disabled={action.pending}
						label={t("removeKey")}
						onChoose={() => void action.run((ctx) => choose.forget({ service }, ctx))}
					/>
				)}
			</RowList>
			<ErrorLine text={action.error} />
			<RowNote>{shown === "google" ? t("googleGoes") : t("goesTo", name)}</RowNote>
		</>
	);
}

function Switches({
	off,
	onSwitch,
	row: Row,
}: {
	readonly off: readonly Switch[];
	/** Left out: only to be seen. */
	readonly onSwitch: ((tool: Switch, on: boolean) => void) | undefined;
	readonly row: typeof CheckRow;
}) {
	const { t } = useMessages(messages);
	return (
		<RowList data={{ "data-tung-web-switches": "" }}>
			{SWITCHES.map((tool) => (
				<Row
					checked={!off.includes(tool)}
					data={{ "data-tung-web-switch": tool }}
					key={tool}
					label={t(LABELS[tool])}
					onChange={onSwitch === undefined ? undefined : (on) => onSwitch(tool, on)}
				/>
			))}
			<ManageRow off={off} onSwitch={onSwitch === undefined ? undefined : (on) => onSwitch(MANAGE, on)} row={Row} />
		</RowList>
	);
}

type Input = { readonly disabled: Switch[] };

/** A place's own: the switches from those that count there, the search without a key until one is chosen. */
export function WebMake({ overrides, ...props }: MakeProps<Input>) {
	return overrides === undefined ? <Form {...props} start={[]} /> : <Over {...props} thing={overrides} />;
}

function Over({ thing, ...props }: MakeProps<Input> & { readonly thing: ThingId }) {
	const { start } = useOverriddenStart(WebKind, props.workspace, thing, ["disabled"], (data) => data.disabled, []);
	return start === undefined ? null : <Form {...props} start={start} />;
}

function Form({ start, prefill, blocked, onState }: MakeProps<Input> & { readonly start: readonly Switch[] }) {
	const [off, setOff] = useState<readonly Switch[]>(prefill?.disabled ?? start);
	useMakeState(onState, () => ({ kind: "ready", input: { disabled: [...off] } }), [off]);
	return (
		<Switches
			off={off}
			onSwitch={
				blocked
					? undefined
					: (tool, on) => setOff((now) => (on ? now.filter((name) => name !== tool) : [...now, tool]))
			}
			row={CheckRow}
		/>
	);
}
