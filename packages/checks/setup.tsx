// Naming the project's commands: what its files suggest or an agent proposed, for a person to change and confirm.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, type Held, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useId, useState } from "react";
import styles from "./checks.module.css";
import { COMMANDS_MAX, type SessionChecks } from "./contract.ts";
import { messages } from "./messages.ts";
import { commandsIn } from "./rules.ts";

export type Checks = Held<typeof SessionChecks, readonly []>["plain"];

export function Setup({
	checks,
	commands,
	onDone,
	titled = true,
}: {
	readonly checks: Checks;
	/** Not where the row it opened from says what it is. */
	readonly titled?: boolean;
	/** Those in force. */
	readonly commands: readonly string[];
	/** Given where they are changed, not first set. */
	readonly onDone?: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(checks);
	const looking = useAction(checks);
	const first = commands.length === 0;
	const field = useId();
	const [text, setText] = useState(commands.join("\n"));
	const suggest = useEffectEvent(async () => {
		const done = await looking.overlap((ctx) => checks.suggested({}, ctx));
		if (done.kind === "done") setText((now) => (now === "" ? done.value.join("\n") : now));
	});
	useEffect(() => {
		if (first) void suggest();
	}, [first]);
	const named = commandsIn(text);
	const many = named.length > COMMANDS_MAX;
	const use = async () => {
		const done = await action.run((ctx) => checks.use({ commands: named }, ctx));
		if (done.kind === "done") onDone?.();
	};
	return (
		<div className={styles.form} data-tung-checks-setup="">
			<label className={titled ? styles.title : styles.unseen} htmlFor={field}>
				{t("commands")}
			</label>
			<TextArea
				className={styles.field}
				data-tung-checks-commands=""
				id={field}
				monospace
				onChange={(event) => setText(event.currentTarget.value)}
				placeholder={t("commandsEmpty")}
				rows={3}
				spellCheck={false}
				value={text}
			/>
			<p className={styles.hint}>{t(first ? "commandsHint" : "commandsNone")}</p>
			<ErrorLine text={many ? t("commandsMany", COMMANDS_MAX) : (action.error ?? looking.error)} />
			<div className={styles.acts}>
				<Button
					className={styles.press}
					data-tung-checks-use=""
					disabled={many || (first && named.length === 0)}
					hierarchy="primary"
					onClick={() => void use()}
					pending={action.pending}
				>
					{t(first ? "use" : "save")}
				</Button>
				{onDone === undefined ? null : (
					<Button className={styles.press} hierarchy="tertiary" onClick={onDone}>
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
			<span className={styles.title}>{t(commands.length === 0 ? "proposed" : "proposedInstead")}</span>
			<ul className={styles.list}>
				{proposed.map((command) => (
					<li key={command}>
						<code className={styles.code} data-open="">
							{command}
						</code>
					</li>
				))}
			</ul>
			<ErrorLine text={action.error} />
			<div className={styles.acts}>
				<Button
					className={styles.press}
					data-tung-checks-accept=""
					hierarchy="primary"
					onClick={() => void action.run((ctx) => checks.use({ commands: [...proposed] }, ctx))}
					pending={action.pending}
				>
					{t("use")}
				</Button>
				<Button
					className={styles.press}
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
