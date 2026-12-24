// The way into the Tutor app before it is set up: a row at the top of the coding app's sidebar. Afterwards the tutor
// workspace's own row there opens the app, and this one goes, unless that workspace opens with something else.
import { ButtonLink } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { homePath, NeurologyIcon, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { CodingRailSection } from "@earendil-works/pi-roam/v1/web/coding";
import { TutorApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import styles from "./tutor.module.css";
import { spaceAmong } from "./tutor-space.ts";

const CHILDREN = ["children"] as const;
const INFO = ["info"] as const;

function TutorRailLink() {
	const { t } = useMessages(messages);
	const pi = useWorkspace(PI_WORKSPACE, CHILDREN);
	const space = pi.kind === "ready" ? spaceAmong(pi.held.data.children.rows)?.workspace : undefined;
	const own = useWorkspace(space, INFO);
	if (pi.kind === "loading" || (space !== undefined && own.kind === "loading")) return null;
	const opens = own.kind === "ready" ? own.held.data.info.opensWith : null;
	if (space !== undefined && opens?.kind === "app" && opens.app === TutorApp) return null;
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
