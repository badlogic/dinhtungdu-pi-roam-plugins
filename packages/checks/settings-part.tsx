// The switch where Pi shows a place's settings, and the form for a place's own one.
import type { ThingId } from "@earendil-works/pi-roam/v1";
import {
	CheckRow,
	ErrorLine,
	type MakeProps,
	RowList,
	SwitchRow,
	type ThingSettingsProps,
	useAction,
	useMakeState,
	useMessages,
	useOverriddenStart,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { messages } from "./messages.ts";
import { FIRST, SettingsKind } from "./settings.ts";

export const SETTINGS_READ = ["settings"] as const;
type Input = { readonly on?: boolean };

export function SettingsPart({ held, readOnly }: ThingSettingsProps<typeof SettingsKind, typeof SETTINGS_READ>) {
	const action = useAction(held);
	const edit = readOnly ? undefined : held.can.edit;
	return (
		<>
			<Row
				of={SwitchRow}
				on={held.data.settings.on}
				onChange={edit === undefined ? undefined : (on) => void action.run((ctx) => edit.change({ on }, ctx))}
				pending={action.pending}
			/>
			<ErrorLine text={action.error} />
		</>
	);
}

/** A place's own, starting from what counts there. */
export function SettingsMake({ overrides, ...props }: MakeProps<Input>) {
	return overrides === undefined ? <Form {...props} start={FIRST.on} /> : <Over {...props} thing={overrides} />;
}

function Over({ thing, ...props }: MakeProps<Input> & { readonly thing: ThingId }) {
	const { start } = useOverriddenStart(
		SettingsKind,
		props.workspace,
		thing,
		SETTINGS_READ,
		({ settings }) => settings.on,
		FIRST.on,
	);
	return start === undefined ? null : <Form {...props} start={start} />;
}

function Form({ start, prefill, blocked, onState }: MakeProps<Input> & { readonly start: boolean }) {
	const [on, setOn] = useState(prefill?.on ?? start);
	useMakeState(onState, () => ({ kind: "ready", input: { on } }), [on]);
	return <Row of={CheckRow} on={on} onChange={setOn} pending={blocked} />;
}

function Row({
	on,
	onChange,
	pending,
	of: Of,
}: {
	readonly on: boolean;
	/** Left out: only to be seen. */
	readonly onChange: ((on: boolean) => void) | undefined;
	readonly pending: boolean;
	readonly of: typeof CheckRow;
}) {
	const { t } = useMessages(messages);
	return (
		<RowList>
			<Of
				checked={on}
				data={{ "data-tung-proves": on ? "on" : "off" }}
				description={t("provesHint")}
				disabled={pending}
				label={t("proves")}
				onChange={onChange}
			/>
		</RowList>
	);
}
