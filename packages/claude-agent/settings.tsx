// The provider's Settings: how Claude Code stands under its name, its models, and what its costs mean.
import { RowList, RowNote, type ThingSettingsProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { ModelsRow } from "@earendil-works/pi-roam/v1/web/providers";
import type { ClaudeProvider } from "./contract.ts";
import { messages } from "./messages.ts";
import { SignIn, Standing } from "./signed-in.tsx";

export const STATUS_READ = ["claude"] as const;
export const SETTINGS_READ = ["claude", "info", "models"] as const;

export function ClaudeStatus({ held }: ThingSettingsProps<typeof ClaudeProvider, typeof STATUS_READ>) {
	return <Standing claude={held.data.claude} />;
}

export function ClaudeSettings({ held }: ThingSettingsProps<typeof ClaudeProvider, typeof SETTINGS_READ>) {
	const { t } = useMessages(messages);
	const { claude, info, models } = held.data;
	return (
		<div data-claude-settings="">
			<SignIn claude={claude} />
			<RowList>
				<ModelsRow models={models.rows} providerName={info.providerName} />
			</RowList>
			{claude.kind === "signedIn" && claude.by === "plan" ? <RowNote>{t("planCost")}</RowNote> : null}
		</div>
	);
}
