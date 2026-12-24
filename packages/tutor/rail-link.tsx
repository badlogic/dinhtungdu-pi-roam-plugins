// The way into the Tutor app: a row at the top of the coding app's sidebar. Home shows only its own two tiles, so
// without this the app could be reached only through the command menu's Switch app.
import { ButtonLink } from "@earendil-works/elanor-react";
import { homePath, NeurologyIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { CodingRailSection } from "@earendil-works/pi-roam/v1/web/coding";
import { TutorApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import styles from "./tutor.module.css";

function TutorRailLink() {
	const { t } = useMessages(messages);
	return (
		<ButtonLink className={styles.railLink} data-tutor-rail hierarchy="tertiary" href={homePath([], TutorApp)}>
			<NeurologyIcon />
			{t("app")}
		</ButtonLink>
	);
}

/** After the sidebar's Search. */
export const TUTOR_RAIL_LINK: CodingRailSection = {
	slot: "header",
	part: tutorPlugin.id("rail-link"),
	order: 5,
	component: TutorRailLink,
};
