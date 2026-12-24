// Parts of our own for what answers are made of most, each one short line to write: an answer is drawn as fast as it is
// written, and OpenUI's cards take several times the words. They draw OpenUI's own cards.
import { type ComponentRenderProps, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";

type Props = Record<string, unknown>;
type Node = { readonly props: Props };

/** A call of one of OpenUI's components, as its parser makes it. */
const part = (typeName: string, props: Props) => ({ type: "element", typeName, props, partial: false });
/** The parts there are so far: while an answer is written, the later ones are still missing. */
const written = (items: unknown): Node[] =>
	Array.isArray(items) ? items.filter((one): one is Node => typeof one === "object" && one !== null) : [];

const tone = z.enum(["neutral", "info", "success", "warning", "danger"]);
const ICONS: Record<string, string> = {
	info: "info",
	success: "circle-check",
	warning: "triangle-alert",
	danger: "circle-x",
};
const iconOf = ({ icon, tone }: Props) => part("Icon", { name: icon ?? ICONS[String(tone)] ?? "circle-dot" });
/** Drawn by the part it stands in. */
const inside = () => null;

const Fact = defineComponent({
	name: "Fact",
	props: z.object({
		title: z.string(),
		value: z.union([z.string(), z.number()]),
		note: z.string().optional(),
		tone: tone.optional(),
		icon: z.string().optional(),
	}),
	description: "One fact of Facts. The tone brings an icon of its own; icon is another lucide name.",
	component: inside,
});

const Facts = defineComponent({
	name: "Facts",
	props: z.object({ facts: z.array(Fact.ref) }),
	description: "Two to four facts as cards: results, figures, what is done and what is open.",
	component: ({ props, renderNode }: ComponentRenderProps<{ facts: unknown[] }>) =>
		renderNode(
			part("SnippetCardBlock", {
				items: written(props.facts).map(({ props: fact }) =>
					part("SnippetCardItem", {
						lhs: part("IconText", {
							icon: iconOf(fact),
							iconVariant: fact.tone ?? "neutral",
							title: fact.title,
							subtitle: fact.note,
						}),
						rhs: part("BoldText", { variant: "number", value: String(fact.value ?? "") }),
					}),
				),
			}),
		),
});

const Choice = defineComponent({
	name: "Choice",
	props: z.object({
		name: z.string(),
		note: z.string(),
		values: z.array(z.string()),
		icon: z.string().optional(),
	}),
	description: "One option of Choices: its values in the order of the labels.",
	component: inside,
});

const Choices = defineComponent({
	name: "Choices",
	props: z.object({ labels: z.array(z.string()), choices: z.array(Choice.ref), verb: z.string().optional() }),
	description:
		'Two to four options as cards, your pick first: it stands out. Each has a button that says and sends the verb ("Use" when left out) and its name.',
	component: ({
		props,
		renderNode,
	}: ComponentRenderProps<{ labels: string[]; choices: unknown[]; verb?: string | undefined }>) =>
		renderNode(
			part("CompositeCardBlock", {
				items: written(props.choices).map(({ props: choice }, at) => {
					const values = Array.isArray(choice.values) ? choice.values : [];
					return part("CompositeCardItem", {
						header: part("IconText", {
							icon: iconOf({ icon: choice.icon, tone: at === 0 ? "success" : undefined }),
							iconVariant: at === 0 ? "success" : "neutral",
							title: choice.name,
							subtitle: choice.note,
							bold: true,
						}),
						body: [
							part("EntityList", {
								size: "small",
								rows: values.map((right, row) => ({
									left: props.labels?.[row] ?? "",
									right: String(right ?? ""),
								})),
							}),
						],
						footer: {
							button: part("Button", {
								label: `${props.verb ?? "Use"} ${choice.name ?? ""}`.trim(),
								variant: at === 0 ? "primary" : "secondary",
							}),
						},
					});
				}),
			}),
		),
});

const Idea = defineComponent({
	name: "Idea",
	props: z.object({
		title: z.string(),
		text: z.string(),
		tone: tone.optional(),
		icon: z.string().optional(),
	}),
	description: "One idea of Ideas: a word or two, and one short sentence.",
	component: inside,
});

const Ideas = defineComponent({
	name: "Ideas",
	props: z.object({ ideas: z.array(Idea.ref) }),
	description: "Two to six ideas, tips or reasons as cards.",
	component: ({ props, renderNode }: ComponentRenderProps<{ ideas: unknown[] }>) =>
		renderNode(
			part("ContextCardBlock", {
				items: written(props.ideas).map(({ props: idea }) =>
					part("ContextCardItem", {
						title: part("Tag", {
							text: idea.title,
							icon: iconOf(idea),
							size: "sm",
							variant: idea.tone ?? "neutral",
						}),
						body: idea.text,
						bgColor: "gray",
					}),
				),
			}),
		),
});

const Ask = defineComponent({
	name: "Ask",
	props: z.object({ labels: z.array(z.string()), lead: z.boolean().optional() }),
	description:
		"Buttons that each send their own words as the person's message. The first stands out, unless lead is false.",
	component: ({ props, renderNode }: ComponentRenderProps<{ labels: string[]; lead?: boolean | undefined }>) =>
		renderNode(
			part("Buttons", {
				buttons: (Array.isArray(props.labels) ? props.labels : []).map((label, at) =>
					part("Button", { label, variant: at === 0 && props.lead !== false ? "primary" : "secondary" }),
				),
			}),
		),
});

const everywhere = ["Card.children", "TabItem.content", "SectionItem.content"];

export const SHORT = {
	components: {
		// Pi's page shows no pictures from the web.
		remove: [
			"Image",
			"ImageBlock",
			"ImageGallery",
			"ImageText",
			"ImageTextLarge",
			"VisualCardBlock",
			"VisualCardItem",
		],
		add: [
			Fact,
			Choice,
			Idea,
			{ component: Facts, slots: everywhere },
			{ component: Choices, slots: everywhere },
			{ component: Ideas, slots: everywhere },
			{ component: Ask, slots: everywhere },
		],
	},
};
