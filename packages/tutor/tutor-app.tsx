// The Tutor app, opened from the coding app's sidebar: the person's tutor workspace with its topics, or the button that makes one. For a place
// or a topic opened in it, that target's own view.
import { Button, Heading, Text } from "@earendil-works/elanor-react";
import { compareNames, PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import {
	type AppProps,
	ErrorLine,
	HostedView,
	type RouteShape,
	useAction,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TutorSpace } from "./contract.ts";
import { messages } from "./messages.ts";
import { TopicsScreen } from "./topics-screen.tsx";
import styles from "./tutor.module.css";

const CHILDREN = ["children"] as const;

/** The app has no piece of its own: all of it is the shown target's. */
export const TutorRoute: RouteShape<null> = {
	parse: (segments) => ({ value: null, inner: segments }),
	format: () => [],
};

export function TutorAppView({ focus, path, route }: AppProps<null>) {
	const place = path.at(-1);
	const target = focus ?? (place === undefined ? null : ({ kind: "workspace", workspace: place.workspace } as const));
	if (target === null) return <TutorHome />;
	return (
		<HostedView
			onPiece={(piece, how) => (how === "push" ? route.go(null, piece) : route.replace(null, piece))}
			piece={route.inner}
			target={target}
		/>
	);
}

function TutorHome() {
	const { t } = useMessages(messages);
	const pi = useWorkspace(PI_WORKSPACE, CHILDREN);
	const action = useAction();
	if (pi.kind === "loading") return <Text>{t("loading")}</Text>;
	if (pi.kind === "failed") return <ErrorLine text={pi.error} />;
	if (pi.kind === "unavailable") return <Text>{t("unavailable")}</Text>;
	const [space] = pi.held.data.children.rows
		.filter((row) => row.kind === TutorSpace.name && row.presence.kind === "present")
		.sort(compareNames);
	if (space !== undefined) return <TopicsScreen workspace={space.workspace} />;
	const { make } = pi.held.can;
	return (
		<div className={styles.page}>
			<Heading level={1} size={2}>
				{t("app")}
			</Heading>
			<Text>{t("setUpWhy")}</Text>
			{make !== undefined && (
				<div>
					<Button
						hierarchy="primary"
						onClick={() =>
							action.run((ctx) =>
								make.makeWorkspace({ kind: TutorSpace.name, name: t("space"), input: {} }, ctx),
							)
						}
						pending={action.pending}
					>
						{t("setUp")}
					</Button>
				</div>
			)}
			<ErrorLine text={action.error} />
		</div>
	);
}
