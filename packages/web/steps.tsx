// A call of the web tools as a chat shows it: one line of what was looked up, and in its step the pages it came to, each a
// link. After its script is over only these are kept of it, not what the pages said.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { CardCall, Label, ToolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ToolName } from "./contract.ts";
import { hostOf } from "./material.ts";
import { messages } from "./messages.ts";
import { type Seen, sourcesOf } from "./sources.ts";
import styles from "./steps.module.css";

function Sources({ call }: { readonly call: Seen }) {
	const { t } = useMessages(messages);
	if (call.status !== "done") return null;
	const sources = sourcesOf(call);
	if (sources.length === 0) return <p className={styles.none}>{t("nothingFound")}</p>;
	return (
		<ul className={styles.sources} data-tung-web-sources="">
			{sources.map(({ title, url }) => (
				<li key={url}>
					<a className={styles.source} href={url} rel="noreferrer" target="_blank">
						<span className={styles.title}>{title}</span>
						<span className={styles.host}>{hostOf(url)}</span>
					</a>
				</li>
			))}
		</ul>
	);
}

const argument = (call: CardCall, name: string): string | undefined => {
	const value = call.args.kind === "object" ? call.args.value[name] : undefined;
	return typeof value === "string" && value !== "" ? value : undefined;
};

const shared = { input: () => null, detail: Sources, callDetail: Sources } satisfies ToolCard;

function searchLabel(call: CardCall, running: boolean): Label {
	const query = argument(call, "query");
	if (query === undefined)
		return { kind: "search", verb: messages.message(running ? "searchingPlain" : "searchedPlain") };
	return { kind: "search", verb: messages.message(running ? "searching" : "searched", query), object: query };
}

function openLabel(call: CardCall, running: boolean): Label {
	const host = hostOf(argument(call, "url") ?? "");
	if (host === "") return { kind: "read", verb: messages.message(running ? "openingPlain" : "openedPlain") };
	return { kind: "read", verb: messages.message(running ? "opening" : "opened", host), object: host };
}

function checkLabel(call: CardCall, running: boolean): Label {
	const claim = argument(call, "claim");
	if (claim === undefined) return { kind: "tool", verb: messages.message(running ? "checkingPlain" : "checkedPlain") };
	return { kind: "tool", verb: messages.message(running ? "checking" : "checked", claim), object: claim };
}

export const CARDS: Readonly<Record<ToolName, ToolCard>> = {
	search: {
		...shared,
		describe: (call) => searchLabel(call, false),
		running: (call) => searchLabel(call, true),
		summary: (count, place) => ({ message: messages.message("searchedTimes", count, place), count }),
	},
	open: {
		...shared,
		describe: (call) => openLabel(call, false),
		running: (call) => openLabel(call, true),
		summary: (count, place) => ({ message: messages.message("openedTimes", count, place), count }),
	},
	read: {
		...shared,
		describe: () => ({ kind: "read", verb: messages.message("readOn") }),
		running: () => ({ kind: "read", verb: messages.message("readingOn") }),
	},
	check: {
		...shared,
		describe: (call) => checkLabel(call, false),
		running: (call) => checkLabel(call, true),
		summary: (count, place) => ({ message: messages.message("checkedTimes", count, place), count }),
	},
};
