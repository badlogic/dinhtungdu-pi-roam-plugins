// The message field of a project whose conversation hasn't begun: the first words make it. It has what Pi's own start
// screen has there: the model to begin with, files, and the sign-in where there is no model.
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { firstOffered, ModelCommands, ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { FirstLogin, MakeDefaultCommand, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { Composer, type ComposerHandle, type ComposerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { type Ref, useMemo, useState } from "react";
import { messages } from "./messages.ts";
import type { Run } from "./pieces.tsx";
import styles from "./work.module.css";

/**
 * All but the row under the field: what stands there on a start screen is about a session of its own, as in which copy of
 * the project it works, and the conversation works in the project itself.
 */
const SLOTS: readonly ComposerPart["slot"][] = ["controls", "suggestions", "attach", "below"];

export function FirstWords({
	workspace,
	run,
	composer,
}: {
	readonly workspace: WorkspaceId;
	readonly run: Run;
	readonly composer: Ref<ComposerHandle>;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const where = useMemo(() => ({ workspace }), [workspace]);
	const nearest = useNearestDefaults(workspace);
	const offered = useSessionModels(workspace, "new");
	const models = offered.kind === "ready" ? offered.rows : undefined;
	const [picked, setPicked] = useState<ModelChoice>();
	const model =
		picked ?? (nearest.kind === "ready" ? nearest.defaults?.model : undefined) ?? firstOffered(models) ?? null;
	const [none, setNone] = useState(false);
	return (
		<>
			<ModelCommands models={models} onChange={setPicked} value={model} />
			<MakeDefaultCommand models={models} value={model} workspace={workspace} />
			{none ? (
				<div className={styles.signIn} data-tung-sign-in="">
					<FirstLogin workspace={workspace} />
				</div>
			) : null}
			<Composer
				draft={`tung.tasks/${workspace}`}
				footer={
					<ModelPicker
						addProvidersAt={workspace}
						models={models}
						onChange={setPicked}
						value={model}
						variant="ghost"
					/>
				}
				ref={composer}
				send={async (_parts, _how, context, handOver) => {
					// The message stays, and the way to a model shows over it.
					if (model === null && offered.kind === "ready") {
						setNone(true);
						throw new Error(t("noModelYet"));
					}
					const session = await run.talk(model === null ? {} : { model }, context);
					handOver?.(sessionOf(session));
					links.open({ kind: "workspace", workspace: session });
				}}
				slots={SLOTS}
				where={where}
			/>
		</>
	);
}
