// The row at the top of the Tutor app's inner screens: back to the topics, then what is shown.
import { ButtonLink, Link } from "@earendil-works/elanor-react";
import { ChevronLeftIcon, homePath, type Target, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { TutorApp } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./tutor.module.css";

export function TutorBar({
	title,
	to,
	children,
}: {
	readonly title?: string | undefined;
	/** Where the title leads. */
	readonly to?: Target;
	readonly children?: ReactNode;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	return (
		<nav className={styles.bar} data-tutor-bar>
			<ButtonLink className={styles.back} hierarchy="tertiary" href={homePath([], TutorApp)}>
				<ChevronLeftIcon />
				{t("toTopics")}
			</ButtonLink>
			<span className={styles.barTitle}>
				{title !== undefined && to !== undefined && (
					<Link href={links.href(to, { kind: "app", app: TutorApp })}>{title}</Link>
				)}
			</span>
			{children}
		</nav>
	);
}
