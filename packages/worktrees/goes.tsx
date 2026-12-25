// Where a project's finished work goes, for whoever may choose it: a quiet row of the worktree's sheet, and the choice
// it opens, which stands in the project's Settings too.
import {
	ArrowUpwardIcon,
	CallSplitIcon,
	CheckIcon,
	ChoiceRow,
	ErrorLine,
	RowList,
	RowSheet,
	SettingsIcon,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import type { Chosen } from "./use-settings.ts";

/** The settings of the sessions' place, once they may be changed. */
export type Goes = Chosen & { readonly change: NonNullable<Chosen["change"]> };

export function GoesRow({
	pulls,
	base,
	onOpen,
}: {
	readonly pulls: boolean;
	readonly base: string;
	readonly onOpen: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<ValueRow
			data={{ "data-tung-worktree-goes": pulls ? "pull" : "main" }}
			Icon={SettingsIcon}
			label={t("goes")}
			onChoose={onOpen}
			value={pulls ? t("goesPull") : t("goesMain", base)}
		/>
	);
}

/** Both ways, the one that counts marked. */
export function Ways({
	pulls,
	base,
	pending,
	onChoose,
}: {
	readonly pulls: boolean;
	/** The main branch's name, where it is known. */
	readonly base?: string;
	readonly pending: boolean;
	/** Left out: only to be seen. */
	readonly onChoose: ((pulls: boolean) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const ways = [
		{
			way: false,
			Icon: ArrowUpwardIcon,
			value: "main",
			name: base === undefined ? t("toMain") : t("push", base),
			description: t("toMainHint"),
		},
		{ way: true, Icon: CallSplitIcon, value: "pull", name: t("toPull"), description: t("toPullHint") },
	];
	return (
		<RowList>
			{ways.map(({ way, Icon, value, name, description }) => (
				<ChoiceRow
					current={way === pulls}
					data={{ "data-pick-option": value }}
					description={description}
					disabled={pending || onChoose === undefined}
					end={way === pulls ? <CheckIcon /> : undefined}
					Icon={Icon}
					key={value}
					name={name}
					onChoose={() => onChoose?.(way)}
				/>
			))}
		</RowList>
	);
}

export function GoesSheet({
	goes: { settings, change, pending, error },
	base,
	again,
	onClose,
}: {
	readonly goes: Goes;
	readonly base: string;
	readonly again: () => Promise<void>;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<RowSheet
			data={{ "data-tung-worktree-sheet": "goes" }}
			Icon={SettingsIcon}
			line={t("goesFor")}
			onClose={onClose}
			title={t("goes")}
		>
			{({ close }) => (
				<>
					<ErrorLine text={error} />
					<Ways
						base={base}
						onChoose={async (pulls) => {
							if (!(await change({ pulls }))) return;
							close();
							await again();
						}}
						pending={pending}
						pulls={settings.pulls}
					/>
				</>
			)}
		</RowSheet>
	);
}
