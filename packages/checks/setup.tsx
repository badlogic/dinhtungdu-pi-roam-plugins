// Naming the project's commands: what its files suggest or an agent proposed, for a person to change and confirm.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, type Held, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import styles from "./checks.module.css";
import type { SessionChecks } from "./contract.ts";
import { messages } from "./messages.ts";
import { commandsIn } from "./rules.ts";

export type Checks = Held<typeof SessionChecks, readonly []>["plain"];

export function Setup({
	checks,
	commands,
	onDone,
}: {
	readonly checks: Checks;
	/** Those in force. */
	readonly commands: readonly string[];
	/** Given where they are changed, not first set. */
	readonly onDone?: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(checks);
	const looking = useAction(checks);
	const first = commands.length === 0;
	const [text, setText] = useState(commands.join("\n"));
	const suggest = useEffectEvent(async () => {
		const done = await looking.overlap((ctx) => checks.suggested({}, ctx));
		if (done.kind === "done") setText((now) => (now === "" ? done.value.join("\n") : now));
	});
	useEffect(() => {
		if (first) void suggest();
	}, [first]);
	const named = commandsIn(text);
	const use = async () => {
		const done = await action.run((ctx) => checks.use({ commands: named }, ctx));
		if (done.kind === "done") onDone?.();
	};
	return (
		<div className={styles.form} data-tung-checks-setup="">
			{first ? <p className={styles.lead}>{t("setUp")}</p> : null}
			<div className={styles.field}>
				<span className={styles.heading}>{t("commands")}</span>
				<TextArea
					aria-label={t("commands")}
					className={styles.commands}
					data-tung-checks-commands=""
					onChange={(event) => setText(event.currentTarget.value)}
					placeholder={t("commandsEmpty")}
					rows={Math.max(3, text.split("\n").length)}
					spellCheck={false}
					value={text}
				/>
				<span className={styles.hint}>{t("commandsHint")}</span>
			</div>
			<ErrorLine text={action.error ?? looking.error} />
			<div className={styles.acts}>
				<Button
					data-tung-checks-use=""
					disabled={first && named.length === 0}
					hierarchy="primary"
					onClick={() => void use()}
					pending={action.pending}
				>
					{t(first ? "use" : "save")}
				</Button>
				{onDone === undefined ? null : (
					<Button hierarchy="tertiary" onClick={onDone}>
						{t("cancel")}
					</Button>
				)}
			</div>
		</div>
	);
}

/** What an agent proposed: nothing of it runs before a person says yes. */
export function Proposal({
	checks,
	commands,
	proposed,
}: {
	readonly checks: Checks;
	readonly commands: readonly string[];
	readonly proposed: readonly string[];
}) {
	const { t } = useMessages(messages);
	const action = useAction(checks);
	return (
		<div className={styles.proposal} data-tung-checks-proposal="">
			<span className={styles.heading}>{t(commands.length === 0 ? "proposed" : "proposedInstead")}</span>
			<ul className={styles.list}>
				{proposed.map((command) => (
					<li key={command}>
						<code>{command}</code>
					</li>
				))}
			</ul>
			<ErrorLine text={action.error} />
			<div className={styles.acts}>
				<Button
					data-tung-checks-accept=""
					hierarchy="primary"
					onClick={() => void action.run((ctx) => checks.use({ commands: [...proposed] }, ctx))}
					pending={action.pending}
				>
					{t("use")}
				</Button>
				<Button
					data-tung-checks-dismiss=""
					hierarchy="tertiary"
					onClick={() => void action.run((ctx) => checks.dismiss({}, ctx))}
				>
					{t("dismiss")}
				</Button>
			</div>
		</div>
	);
}
