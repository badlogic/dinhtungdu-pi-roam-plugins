// A session on a phone. Its name is the bar's title, and a press on it lists what is in the session: the views open,
// and what can be opened. Tabs show only once there is more than the conversation to go between.
import { IconButton } from "@earendil-works/elanor-react";
import {
	ActionRow,
	AddIcon,
	ChatBubbleIcon,
	CheckIcon,
	ChoiceRow,
	CloseIcon,
	KeyboardArrowDownIcon,
	RowHeading,
	RowList,
	RowSheet,
	useKindIcon,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarTitle } from "@earendil-works/pi-roam/v1/web/chrome";
import type { CodingScreenTitleProps, SessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { useRef, useState } from "react";
import { useMood } from "./awake.ts";
import { CreatureTile } from "./creature.tsx";
import { messages } from "./messages.ts";
import { useShownSession } from "./shown.ts";
import styles from "./strip.module.css";
import { useCodingSession } from "./title.tsx";

/** A session names itself, always: in the title bar (`title.tsx`), on a phone too (`StudioStrip`). Anything else is Pi's to name. */
export function StudioScreenTitle({ shows, BuiltIn }: CodingScreenTitleProps) {
	return shows.kind === "session" ? null : <BuiltIn shows={shows} />;
}

const INFO = ["info"] as const;

export function StudioStrip({ tabs }: { readonly tabs: SessionTabs }) {
	const session = useCodingSession();
	const held = useWorkspace(session, INFO);
	const mood = useMood(session);
	const [open, setOpen] = useState(false);
	const name = held.kind === "ready" ? held.held.data.info.name : "";
	return (
		<>
			{session !== undefined ? (
				<TitleBarTitle
					icon={<CreatureTile id={session} mood={mood} stand="title" />}
					title={
						<button
							aria-expanded={open}
							className={styles.name}
							data-studio-title=""
							onClick={() => setOpen(true)}
							type="button"
						>
							<span data-studio-name="">{name}</span>
							<KeyboardArrowDownIcon />
						</button>
					}
				/>
			) : null}
			{tabs.views.length > 1 ? <Views tabs={tabs} /> : null}
			{open ? <Inside name={name} onClose={() => setOpen(false)} tabs={tabs} /> : null}
		</>
	);
}

function Views({ tabs }: { readonly tabs: SessionTabs }) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.views} data-coding-strip="">
			{tabs.views.map((view) => (
				<span
					className={styles.view}
					data-active={view.shown ? "" : undefined}
					data-coding-chip={view.pane}
					key={view.pane}
				>
					<button
						aria-current={view.shown ? "true" : undefined}
						onClick={() => tabs.show(view.pane)}
						onDoubleClick={() => tabs.keep(view.pane)}
						type="button"
					>
						<span>{view.title}</span>
						{view.unseen ? <span aria-hidden="true" className={styles.unseen} /> : null}
					</button>
					{view.shown && view.closable ? (
						<IconButton
							aria-label={t("closeView", view.title)}
							className={styles.close}
							data-coding-chip-close={view.pane}
							onClick={() => tabs.close([view.pane])}
						>
							<CloseIcon />
						</IconButton>
					) : null}
				</span>
			))}
		</div>
	);
}

/** What is in the session: a press goes there, once the sheet has gone. */
function Inside({
	name,
	tabs,
	onClose,
}: {
	readonly name: string;
	readonly tabs: SessionTabs;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const iconOf = useKindIcon();
	const session = useShownSession();
	const mood = useMood(session);
	const then = useRef<(() => void) | undefined>(undefined);
	const things = tabs.things.kind === "ready" ? tabs.things.rows : [];
	return (
		<RowSheet
			Icon={() => (session === undefined ? null : <CreatureTile id={session} mood={mood} />)}
			line={null}
			onClose={() => {
				onClose();
				then.current?.();
			}}
			title={name}
		>
			{({ close }) => {
				const go = (act: () => void) => () => {
					then.current = act;
					close();
				};
				return (
					<>
						<RowList>
							{tabs.views.map((view) => (
								<ChoiceRow
									current={view.shown}
									end={view.shown ? <CheckIcon /> : undefined}
									Icon={view.icon ?? ChatBubbleIcon}
									key={view.pane}
									name={view.title}
									onChoose={go(() => tabs.show(view.pane))}
								/>
							))}
						</RowList>
						<RowHeading>{t("open")}</RowHeading>
						<RowList>
							{things.map((thing) => (
								<ChoiceRow
									Icon={iconOf(thing.kind)}
									key={thing.thing}
									name={thing.name}
									onChoose={go(() => tabs.open({ kind: "thing", thing: thing.thing }))}
								/>
							))}
							{tabs.entries.map((entry) => (
								<ChoiceRow
									Icon={entry.icon}
									key={entry.part}
									name={entry.title}
									onChoose={go(() => tabs.open({ kind: "part", part: entry.part }))}
								/>
							))}
							{tabs.make === undefined ? null : (
								<ActionRow Icon={AddIcon} label={t("newAny")} onChoose={go(tabs.make)} plain />
							)}
						</RowList>
					</>
				);
			}}
		</RowSheet>
	);
}
