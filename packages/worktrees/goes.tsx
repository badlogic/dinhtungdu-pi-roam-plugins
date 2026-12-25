// Where a project's finished work goes, for whoever may start sessions there: a quiet row of the worktree's sheet, and
// the choice it opens.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ArrowUpwardIcon,
	CallSplitIcon,
	CheckIcon,
	ChoiceRow,
	ErrorLine,
	RowList,
	RowSheet,
	SettingsIcon,
	useAction,
	useHeld,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Start } from "./contract.ts";
import { messages } from "./messages.ts";

const PULLS = ["pulls"] as const;

/** The choice for `place`; `undefined` where there is none, or it isn't the person's to make. */
export function useGoes(place: WorkspaceId | undefined) {
	const hold = useHeld(Start, place === undefined ? undefined : { workspace: place }, PULLS);
	const [open, setOpen] = useState(false);
	if (hold.kind !== "ready") return undefined;
	const { plain: start, data } = hold.held;
	return { start, pulls: data.pulls === true, open, setOpen };
}

type Goes = NonNullable<ReturnType<typeof useGoes>>;

export function GoesRow({ goes, base }: { readonly goes: Goes; readonly base: string }) {
	const { t } = useMessages(messages);
	return (
		<ValueRow
			data={{ "data-tung-worktree-goes": goes.pulls ? "pull" : "main" }}
			Icon={SettingsIcon}
			label={t("goes")}
			onChoose={() => goes.setOpen(true)}
			value={goes.pulls ? t("goesPull") : t("goesMain", base)}
		/>
	);
}

export function GoesSheet({
	goes: { start, pulls, setOpen },
	base,
	again,
}: {
	readonly goes: Goes;
	readonly base: string;
	readonly again: () => Promise<void>;
}) {
	const { t } = useMessages(messages);
	const action = useAction(start);
	const ways = [
		{ way: false, Icon: ArrowUpwardIcon, value: "main", name: t("push", base), description: t("toMainHint") },
		{ way: true, Icon: CallSplitIcon, value: "pull", name: t("toPull"), description: t("toPullHint") },
	];
	return (
		<RowSheet
			data={{ "data-tung-worktree-sheet": "goes" }}
			Icon={SettingsIcon}
			line={t("goesFor")}
			onClose={() => setOpen(false)}
			title={t("goes")}
		>
			{({ close }) => (
				<>
					<ErrorLine text={action.error} />
					<RowList>
						{ways.map(({ way, Icon, value, name, description }) => (
							<ChoiceRow
								current={way === pulls}
								data={{ "data-pick-option": value }}
								description={description}
								disabled={action.pending}
								end={way === pulls ? <CheckIcon /> : undefined}
								Icon={Icon}
								key={value}
								name={name}
								onChoose={async () => {
									const done = await action.run((ctx) => start.go({ pulls: way }, ctx));
									if (done.kind !== "done") return;
									close();
									await again();
								}}
							/>
						))}
					</RowList>
				</>
			)}
		</RowSheet>
	);
}
