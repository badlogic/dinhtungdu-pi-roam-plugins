// The settings where Pi shows a place's: whether new sessions start in a worktree, and where finished work goes. As a
// form for a place's own ones, and changed there at a press.
import type { ThingId } from "@earendil-works/pi-roam/v1";
import {
	CheckRow,
	ErrorLine,
	type MakeProps,
	RowHeading,
	RowList,
	SwitchRow,
	type ThingSettingsProps,
	useAction,
	useMakeState,
	useMessages,
	useOverriddenStart,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Ways } from "./goes.tsx";
import { messages } from "./messages.ts";
import { type Change, FIRST, type Settings, SettingsKind } from "./settings.ts";

export const SETTINGS_READ = ["settings"] as const;

export function SettingsPart({ held, readOnly }: ThingSettingsProps<typeof SettingsKind, typeof SETTINGS_READ>) {
	const action = useAction(held);
	const edit = readOnly ? undefined : held.can.edit;
	return (
		<>
			<Rows
				onChange={edit === undefined ? undefined : (change) => void action.run((ctx) => edit.change(change, ctx))}
				pending={action.pending}
				row={SwitchRow}
				settings={held.data.settings}
			/>
			<ErrorLine text={action.error} />
		</>
	);
}

/** A place's own, starting from those that count there. */
export function SettingsMake({ overrides, ...props }: MakeProps<Change>) {
	return overrides === undefined ? <Form {...props} start={FIRST} /> : <Over {...props} thing={overrides} />;
}

function Over({ thing, ...props }: MakeProps<Change> & { readonly thing: ThingId }) {
	const { start } = useOverriddenStart(
		SettingsKind,
		props.workspace,
		thing,
		SETTINGS_READ,
		(data) => data.settings,
		FIRST,
	);
	return start === undefined ? null : <Form {...props} start={start} />;
}

function Form({ start, prefill, blocked, onState }: MakeProps<Change> & { readonly start: Settings }) {
	const [settings, setSettings] = useState<Settings>({ ...start, ...prefill });
	useMakeState(onState, () => ({ kind: "ready", input: settings }), [settings]);
	return (
		<Rows
			onChange={(change) => setSettings((now) => ({ ...now, ...change }))}
			pending={blocked}
			row={CheckRow}
			settings={settings}
		/>
	);
}

function Rows({
	settings: { on, pulls },
	onChange,
	pending,
	row: Row,
}: {
	readonly settings: Settings;
	/** Left out: only to be seen. */
	readonly onChange: ((change: Change) => void) | undefined;
	readonly pending: boolean;
	readonly row: typeof CheckRow;
}) {
	const { t } = useMessages(messages);
	return (
		<div data-tung-worktree-settings="">
			<RowList>
				<Row
					checked={on}
					data={{ "data-tung-worktree-starts": on ? "on" : "off" }}
					description={t("startsHint")}
					disabled={pending}
					label={t("starts")}
					onChange={onChange === undefined ? undefined : (now) => onChange({ on: now })}
				/>
			</RowList>
			<RowHeading>{t("goes")}</RowHeading>
			<Ways
				onChoose={onChange === undefined ? undefined : (now) => onChange({ pulls: now })}
				pending={pending}
				pulls={pulls}
			/>
		</div>
	);
}
