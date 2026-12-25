// The provider's Settings: how Claude Code stands under its name, its models, and what its costs mean.
import {
	ErrorLine,
	RowList,
	RowNote,
	type ThingSettingsProps,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { ModelsRefreshedRow, ModelsRow } from "@earendil-works/pi-roam/v1/web/providers";
import type { ClaudeProvider } from "./contract.ts";
import { messages } from "./messages.ts";
import { SignIn, Standing } from "./signed-in.tsx";

export const STATUS_READ = ["claude"] as const;
export const SETTINGS_READ = ["claude", "info", "models", "modelsRefreshedAt"] as const;

export function ClaudeStatus({ held }: ThingSettingsProps<typeof ClaudeProvider, typeof STATUS_READ>) {
	return <Standing claude={held.data.claude} />;
}

export function ClaudeSettings({ held, readOnly }: ThingSettingsProps<typeof ClaudeProvider, typeof SETTINGS_READ>) {
	const { t } = useMessages(messages);
	const { claude, info, models, modelsRefreshedAt } = held.data;
	const refresh = readOnly ? undefined : held.can.manage?.refreshModels;
	const refreshing = useAction(held.can.manage);
	return (
		<div data-claude-settings="">
			<SignIn claude={claude} />
			<RowList>
				<ModelsRow models={models.rows} providerName={info.providerName} />
				<ModelsRefreshedRow
					refreshedAt={modelsRefreshedAt}
					{...(refresh === undefined
						? {}
						: {
								refresh: {
									run: () => void refreshing.run((ctx) => refresh({}, ctx)),
									pending: refreshing.pending,
								},
							})}
				/>
			</RowList>
			<ErrorLine text={refreshing.error} />
			{claude.kind === "signedIn" && claude.by === "plan" ? <RowNote>{t("planCost")}</RowNote> : null}
		</div>
	);
}
