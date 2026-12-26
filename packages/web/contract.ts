// The web for agents, as a thing of Pi's "Agent tools": which of its tools are on, which service searches, and for which
// services a key is kept. Pi seeds one, so every session has it; a place can have its own. The keys themselves are in
// Pi's vault and never here. Data only: every part of the plugin imports it.
import {
	admin,
	arr,
	bool,
	described,
	editor,
	type IdOf,
	int,
	method,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { AgentTools, switchSchemas } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { webPlugin } from "./plugin.ts";
import { SERVICE_IDS } from "./services.ts";

export const TOOLS = ["search", "open", "read", "check"] as const;
export type ToolName = (typeof TOOLS)[number];
/** What can be switched off; reading on goes with opening. */
export const SWITCHES = ["search", "open", "check"] as const;
export const switchOf = (tool: ToolName): (typeof SWITCHES)[number] => (tool === "read" ? "open" : tool);

const switches = switchSchemas(SWITCHES);
export const Switch = switches.Tool;
export type Switch = Static<typeof Switch>;
export const Disabled = switches.Disabled;
export const ServiceName = oneOf(...SERVICE_IDS);

const Query = str({ min: 1, max: 400 });
const Url = str({ min: 1, max: 4000 });

/** What a search and a check have in common, as the agent gives it. */
const NARROWED = {
	count: opt(described(int({ min: 1, max: 10 }), "How many pages, 5 by default.")),
	since: opt(described(oneOf("day", "week", "month", "year"), "Only pages from the last day, week, month or year.")),
	sites: opt(
		described(arr(str({ min: 1, max: 200 })), 'Only these sites ("nodejs.org"); with "-" before it, not this one.'),
	),
};

export const SearchFor = obj({ query: described(Query, "What to look for, in plain words."), ...NARROWED });
export const OpenPage = obj({
	url: described(Url, "The page's address, http or https."),
	raw: opt(described(bool(), "The page's source as it was sent, for JSON, CSV or HTML itself.")),
});
export const ReadPage = obj({
	page: described(str({ min: 1, max: 100 }), "The `page` that open answered."),
	from: opt(described(int({ min: 0 }), "Where to go on: the `next` of the part before.")),
	find: opt(described(str({ min: 1, max: 200 }), "Words to look for: answers the places around them instead.")),
});
export const CheckClaim = obj({
	claim: described(Query, "One sentence that is true or false."),
	queries: opt(
		described(arr(Query, { max: 4 }), "What to search for: also what would speak against it. The claim by default."),
	),
	...NARROWED,
});

const Note = described(str(), "How to take what the pages say.");
const Title = described(str(), "The page's own title.");
const Address = described(str(), "Its address: link it where you use what it says.");
const By = described(str(), "The service that searched.");
const Instead = described(str(), "Why it wasn't the one that is asked first.");

export const Found = obj({
	by: By,
	instead: opt(Instead),
	note: Note,
	words: described(
		oneOf("pages", "summary"),
		"Whose the texts are: the pages' own, or the search's summary of them. Open a page before you rest on a summary.",
	),
	results: arr(obj({ title: Title, url: Address, text: described(str(), "What of it fits the query.") })),
});
export type Found = Static<typeof Found>;

export const Part = obj({
	page: described(str(), "Pass it to read, to go on or to find words in it. Kept for a week."),
	note: Note,
	title: Title,
	url: Address,
	text: described(str(), "This part of the page, as Markdown."),
	length: described(int(), "How many characters the whole page has."),
	next: opt(described(int(), "Pass it to read as `from` for the next part. Not there at the page's end.")),
	places: opt(described(int(), "With `find`: how often the words are there.")),
});
export type Part = Static<typeof Part>;

export const Checked = obj({
	by: By,
	instead: opt(Instead),
	note: Note,
	sources: arr(
		obj({
			title: Title,
			url: Address,
			passages: described(
				arr(str()),
				"What the page says that has to do with the claim. Whether it bears it out is yours to judge.",
			),
			unread: opt(described(str(), "Why the page itself couldn't be read.")),
		}),
	),
});
export type Checked = Static<typeof Checked>;

export const WebKind = webPlugin.thing("tools", {
	implements: AgentTools,
	version: 1,
	make: { atLeast: { people: editor, agents: admin } },
	override: true,
	state: {
		disabled: Disabled,
		service: ServiceName,
		/** The services a key is kept for. */
		keys: arr(ServiceName),
		/** Whether Google can be asked here: Antigravity is on this machine and signed in. */
		google: bool(),
	},
	methods: {
		switchTool: method(obj({ tool: Switch, on: bool() }), Disabled),
		/** Searches with `service` from now on; refused where it needs a key and none is kept. */
		choose: method(obj({ service: ServiceName })),
		/** Keeps `key` for `service` and searches with it from now on. */
		keep: method(obj({ service: ServiceName, key: str({ min: 1, max: 1000 }) })),
		/** Takes the key away; where it was the one in use, the search is the one without a key again. */
		forget: method(obj({ service: ServiceName })),
		search: method(SearchFor, Found),
		open: method(OpenPage, Part),
		readOn: method(ReadPage, Part),
		check: method(CheckClaim, Checked),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["disabled", "service", "keys", "google"], atLeast: viewer },
		use: {
			label: messages.message("tickUse"),
			for: "agents",
			gives: ["read", "search", "open", "readOn", "check"],
			atLeast: viewer,
		},
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "switchTool"],
			atLeast: { people: editor, agents: admin },
		},
		// Which service gets the queries, and who pays for it, only a person says.
		pay: {
			label: messages.message("tickChoose"),
			for: "people",
			gives: ["read", "choose", "keep", "forget"],
			atLeast: editor,
		},
	},
	input: obj({ disabled: Disabled }),
	seed: { name: "Web", input: { disabled: [] as Switch[] } },
});

export type WebId = IdOf<typeof WebKind>;
