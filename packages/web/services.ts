// The search services a person can choose from. Data only: every part of the plugin reads it.

export const SERVICE_IDS = ["google", "exa", "exa-key", "brave", "tavily", "perplexity"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];

export type Service = {
	readonly name: string;
	/** The author's name for it; none for the one that isn't his. */
	readonly engine?: string;
	/** Under which name the author reads its key, and where a person gets one; none for the one that needs none. */
	readonly key?: { readonly name: string; readonly from: string };
};

export const SERVICES: Readonly<Record<ServiceId, Service>> = {
	google: { name: "Google" },
	exa: { name: "Exa", engine: "exa" },
	"exa-key": {
		name: "Exa",
		engine: "exa",
		key: { name: "EXA_API_KEY", from: "https://dashboard.exa.ai/api-keys" },
	},
	brave: {
		name: "Brave",
		engine: "brave",
		key: { name: "BRAVE_API_KEY", from: "https://brave.com/search/api/" },
	},
	tavily: {
		name: "Tavily",
		engine: "tavily",
		key: { name: "TAVILY_API_KEY", from: "https://app.tavily.com/" },
	},
	perplexity: {
		name: "Perplexity",
		engine: "perplexity",
		key: { name: "PERPLEXITY_API_KEY", from: "https://www.perplexity.ai/settings/api" },
	},
};

/**
 * What everybody starts with: Google where Antigravity is on this machine and signed in, and where it isn't, or doesn't
 * answer, the one that needs no key. Tung chose this order; no other service ever takes over from one that was chosen.
 */
export const FIRST: ServiceId = "google";
export const KEYLESS: ServiceId = "exa";
