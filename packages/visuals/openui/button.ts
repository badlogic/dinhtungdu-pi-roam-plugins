// The drawing's button is Pi's: a theme (`tung.studio`) draws Pi's buttons by what they are, which no token says, so only
// the same part looks the same. What a press does is OpenUI's, as its own button has it.

import { Button as PiButton } from "@earendil-works/elanor-react";
import {
	ACTION_STEPS,
	type ActionPlan,
	defineComponent,
	useFormName,
	useFormValidation,
	useIsStreaming,
	useTriggerAction,
} from "@openuidev/react-lang";
import { openuiChatLibrary } from "@openuidev/react-ui/genui-lib";
import { createElement } from "react";

const theirs = openuiChatLibrary.components.Button;
if (theirs === undefined) throw new Error("OpenUI has no Button any more: draw what it has instead");

export const Button = defineComponent({
	name: theirs.name,
	props: theirs.props,
	description: theirs.description,
	component: ({ props }) => {
		const trigger = useTriggerAction();
		const formName = useFormName();
		const form = useFormValidation();
		const isStreaming = useIsStreaming();
		const given = props as {
			readonly label?: string;
			readonly action?: ActionPlan;
			readonly variant?: "primary" | "secondary" | "tertiary";
			readonly type?: "normal" | "destructive";
		};
		const hierarchy = given.variant ?? "primary";
		const label = given.label ?? "";
		return createElement(
			PiButton,
			{
				hierarchy,
				semantic: given.type === "destructive" ? "negative" : "neutral",
				disabled: isStreaming,
				"data-tung-button": "",
				onClick: () => {
					// A form's main button sends only what is filled in as asked; one that leaves the drawing or changes it in
					// place asks nothing of the form.
					const sends = given.action?.steps?.some(({ type }) => type === ACTION_STEPS.ToAssistant) ?? true;
					if (form && hierarchy === "primary" && sends && !form.validateForm()) return;
					trigger(label, formName, given.action);
				},
			} as Parameters<typeof PiButton>[0],
			label,
		);
	},
});
