// What the program is asked and what it answers, one of each: it ends after its answer. Shared by both sides of it.

/** How far back a search looks. */
export type Since = "day" | "week" | "month" | "year";

export type SearchFor = {
	readonly query: string;
	readonly count: number;
	readonly since?: Since | undefined;
	/** Sites it keeps to, `-` before one to leave out. */
	readonly sites?: readonly string[] | undefined;
};

export type Ask =
	| ({ readonly kind: "search" } & SearchFor)
	| { readonly kind: "open"; readonly url: string; readonly raw: boolean }
	/** Where the search's own addresses lead: only Google's, each asked for its next step and no further. */
	| { readonly kind: "resolve"; readonly urls: readonly string[] }
	/** What the pages themselves say about a claim, where the search was somebody else's. */
	| { readonly kind: "passages"; readonly claim: string; readonly pages: readonly Omit<Found, "text">[] }
	| ({ readonly kind: "check"; readonly claim: string } & Omit<SearchFor, "query"> & {
				readonly queries: readonly string[];
			});

export type Question = {
	readonly ask: Ask;
	/** The search service by the author's name for it, and its key under the name the author reads it by. */
	readonly service: string;
	readonly key?: { readonly name: string; readonly value: string } | undefined;
	/** A folder of its own, taken away after it. */
	readonly folder: string;
	/** How long one page may take. */
	readonly pageSeconds: number;
};

export type Found = { readonly title: string; readonly url: string; readonly text: string };
export type Page = { readonly title: string; readonly url: string; readonly text: string };
export type Checked = {
	readonly title: string;
	readonly url: string;
	readonly passages: readonly string[];
	/** Why its page couldn't be read, where only the search's words on it are there. */
	readonly unread?: string | undefined;
};

export type Answer =
	| { readonly kind: "found"; readonly found: readonly Found[] }
	| { readonly kind: "page"; readonly page: Page }
	| { readonly kind: "checked"; readonly sources: readonly Checked[] }
	/** In the order they were asked for; none where one leads nowhere. */
	| { readonly kind: "resolved"; readonly urls: readonly (string | null)[] }
	| { readonly kind: "failed"; readonly why: string };
