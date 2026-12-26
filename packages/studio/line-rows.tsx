// What a phone leaves out under the message box, in the sheet of the session's name: a row for each control of that line,
// with what it says, whichever plugin it is of. A press does what a press on the control does, so what opens is Pi's own
// or the plugin's; and the line itself can be had back for good.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { sessionOf } from "@earendil-works/pi-roam/v1";
import {
	AutoAwesomeIcon,
	BoltIcon,
	CallSplitIcon,
	ComputerIcon,
	ErrorLine,
	PersonAddIcon,
	RowHeading,
	RowList,
	SmartToyIcon,
	SwitchRow,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComponentType, useState } from "react";
import styles from "./chat-foot.module.css";
import { usePhone } from "./chat-foot.tsx";
import { LineShown } from "./line-shown.ts";
import { messages } from "./messages.ts";

/** Pi has no icon for these: drawn as its own are, 2 on 24. */
const drawn = (path: string) => () => (
	<svg aria-hidden="true" className={styles.drawn} viewBox="0 0 24 24">
		<path d={path} />
	</svg>
);
const ContextIcon = drawn("M5 20V13M12 20V4M19 20V9");
const CostIcon = drawn(
	"M12 3V21M16.5 8C16 6.500 14.300 5.500 12 5.500C9.500 5.500 7.500 6.700 7.500 8.700C7.500 13.300 16.500 10.700 16.500 15.300C16.500 17.300 14.500 18.500 12 18.500C9.700 18.500 8 17.500 7.500 16",
);
const LineIcon = drawn("M4 5H20V14H4ZM4 19H20");

type Name = "model" | "thinkingLevel" | "computer" | "context" | "cost" | "people" | "agentRights";
type Known = { readonly control: string; readonly name: Name; readonly value?: string; readonly Icon: ComponentType };

/** What a phone leaves out, Pi's own: the line's controls, and who may come in, which stands over the box. They name themselves at more length than a row has. */
const KNOWN: readonly Known[] = [
	{ control: "[data-providers-model-trigger]", name: "model", value: "[data-providers-name]", Icon: SmartToyIcon },
	{ control: "[data-providers-thinking]", name: "thinkingLevel", Icon: AutoAwesomeIcon },
	{ control: "[data-sessions-location]", name: "computer", Icon: ComputerIcon },
	{ control: '[data-figure="context"]', name: "context", value: "[data-figure-value]", Icon: ContextIcon },
	{ control: '[data-figure="cost"]', name: "cost", value: "[data-figure-value]", Icon: CostIcon },
	{ control: "[data-coding-here]", name: "people", value: "[data-coding-here-part]", Icon: PersonAddIcon },
	{ control: "[data-coding-elevated]", name: "agentRights", Icon: BoltIcon },
];

type Control = {
	readonly control: HTMLElement;
	readonly name: Name | undefined;
	/** What it calls itself, "Worktree: calm-river". */
	readonly says: string;
	readonly value: string;
	readonly Icon: ComponentType;
};

/** The controls of the line in the chat that is shown, or else the first there is: read once, as the sheet opens. */
function controls(): readonly Control[] {
	const chats = [...document.querySelectorAll("[data-studio-chat]")];
	const chat = chats.find((each) => each.checkVisibility()) ?? chats[0];
	const all = chat?.querySelectorAll<HTMLElement>(
		"[data-composer-footer] button:not([data-figure='cache']), [data-coding-here], [data-coding-elevated]",
	);
	const found = [...(all ?? [])].flatMap((control) => {
		const known = KNOWN.find((each) => control.matches(each.control));
		const said = (known?.value === undefined ? control : control.querySelector(known.value))?.textContent ?? "";
		const [says = "", ...value] = (control.ariaLabel ?? said).split(": ");
		if (says === "") return [];
		return [
			{
				control,
				name: known?.name,
				says,
				value: known === undefined ? value.join(": ") : said,
				Icon: known?.Icon ?? CallSplitIcon,
			},
		];
	});
	// A plugin's come where the session's work is: after the model, before the machine.
	const at = ({ name }: Control) => (name === undefined ? 1.5 : KNOWN.findIndex((each) => each.name === name));
	return found.sort((a, b) => at(a) - at(b));
}

export function LineRows({
	session,
	go,
}: {
	readonly session: WorkspaceId | undefined;
	/** Has `act` done once the sheet has gone and the chat is there. */
	readonly go: (act: () => void) => () => void;
}) {
	const { t } = useMessages(messages);
	const phone = usePhone();
	const [rows] = useState(controls);
	const [shown, setShown] = usePreference(LineShown);
	const action = useAction();
	if (!phone || rows.length === 0) return null;
	return (
		<>
			<RowHeading>{t("details")}</RowHeading>
			<RowList>
				{rows.map(({ control, name, says, value, Icon }) => (
					<ValueRow
						data={{ "data-studio-detail": name ?? says }}
						Icon={Icon}
						key={name ?? says}
						label={name === undefined ? says : t(name)}
						onChoose={go(() => control.click())}
						value={name === "computer" && session !== undefined ? <Where session={session} /> : value}
					/>
				))}
				<SwitchRow
					checked={shown}
					data={{ "data-studio-line-shown": "" }}
					disabled={action.pending}
					Icon={LineIcon}
					label={t("lineShown")}
					onChange={(on) => void action.run((context) => setShown(on, context))}
				/>
			</RowList>
			<ErrorLine text={action.error} />
		</>
	);
}

/** The machine's name, which the line has as an icon. */
function Where({ session }: { readonly session: WorkspaceId }) {
	const where = useConversationLocation(sessionOf(session), undefined);
	const machines = useMachines(session);
	const at = where.kind === "ready" ? where.chosen?.machine : undefined;
	return machines.kind === "ready" ? machines.rows.find(({ machine }) => machine === at)?.name : null;
}
