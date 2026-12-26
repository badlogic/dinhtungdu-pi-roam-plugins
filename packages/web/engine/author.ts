// The one file that knows the shape of the author's package: what it is called with and what it answers. A new version
// that no longer fits fails here, in `test/author.test.ts`, and nowhere else.
import type { Answer, Ask, Checked, Found, Question } from "./question.ts";

type Result = {
	readonly content: readonly { readonly type: string; readonly text?: string }[];
	readonly details: Record<string, unknown>;
	readonly isError?: boolean;
	readonly structuredContent?: unknown;
};
type Call = (params: Record<string, unknown>) => Promise<Result>;

/** What is used of `createStandaloneWebToolCore`. */
export type Core = { readonly webSearch: Call; readonly fetchContent: Call; readonly sourceCheck: Call };

type Source = { readonly rank: number; readonly url: string; readonly title: string };
/** What is used of `source-check.ts`: the sentences of the pages that have to do with a claim. */
export type Evidence = {
	readonly buildPassages: (
		sources: readonly Source[],
		fetched: readonly Fetched["urls"][number][],
		claim: string,
	) => Artifact["passages"];
};

type Row = { readonly title: string; readonly url: string; readonly snippet: string };
type Searched = { readonly queries: readonly { answer: string; error: string | null; results: readonly Row[] }[] };
type Fetched = { readonly urls: readonly { url: string; title: string; content: string; error: string | null }[] };
type Artifact = {
	readonly sources: readonly { url: string; title: string; fetch_error?: string }[];
	readonly passages: readonly { source_url: string; text: string }[];
	readonly errors?: readonly { error: string }[];
};

/** More than this no page brings: the rest is cut, and said so. */
const LONGEST = 2_000_000;

export async function answerWith(core: Core, evidence: Evidence, { ask, service }: Question): Promise<Answer> {
	switch (ask.kind) {
		case "search":
			return search(core, ask, service);
		case "open":
			return open(core, ask);
		case "check":
			return check(core, ask, service);
		case "passages":
			return passages(core, evidence, ask);
		case "resolve":
			return { kind: "resolved", urls: await Promise.all(ask.urls.map(leadsTo)) };
	}
}

const narrowed = (ask: { count: number; since?: unknown; sites?: unknown }, service: string) => ({
	provider: service,
	numResults: ask.count,
	...(ask.since === undefined ? {} : { recencyFilter: ask.since }),
	...(ask.sites === undefined ? {} : { domainFilter: ask.sites }),
});

async function search(core: Core, ask: Extract<Ask, { kind: "search" }>, service: string): Promise<Answer> {
	const result = await core.webSearch({ query: ask.query, queries: [ask.query], ...narrowed(ask, service) });
	const answered = (result.structuredContent as Searched | undefined)?.queries[0];
	if (answered === undefined) return failed(result);
	if (answered.error !== null) return { kind: "failed", why: plain(answered.error) };
	return { kind: "found", found: withWords(answered.results, answered.answer) };
}

/**
 * The results with what each says. Exa's words are only in the text the author makes of all of them: each result's, then a
 * line that names it. The others carry theirs themselves.
 */
export function withWords(rows: readonly Row[], answer: string): readonly Found[] {
	let from = 0;
	return rows.map(({ title, url, snippet }) => {
		const line = `Source: ${title} (${url})`;
		const at = answer.indexOf(line, from);
		let words = snippet;
		if (at !== -1) {
			const said = answer.slice(from, at).trim();
			from = at + line.length;
			// What comes right under that line is about the page: its date, its authors.
			const about = /^\n(?!\n)([^\n]+)/.exec(answer.slice(from));
			if (about !== null) from += about[0].length;
			if (words === "") words = [said, about?.[1] ?? ""].filter((part) => part !== "").join("\n");
		}
		return { title, url, text: words };
	});
}

async function open(core: Core, { url, raw }: Extract<Ask, { kind: "open" }>): Promise<Answer> {
	const result = await core.fetchContent({ url, mode: raw ? "raw" : "readable" });
	const page = (result.structuredContent as Fetched | undefined)?.urls[0];
	if (page === undefined) return failed(result);
	// An error with words beside it is a page that came in part.
	if (page.error !== null && page.content.trim() === "") return { kind: "failed", why: plain(page.error) };
	const text = page.content.replace(/^PDF extracted and saved to: .*\n+/, "");
	return { kind: "page", page: { title: page.title, url: page.url, text: text.slice(0, LONGEST) } };
}

async function check(core: Core, ask: Extract<Ask, { kind: "check" }>, service: string): Promise<Answer> {
	const result = await core.sourceCheck({
		claim: ask.claim,
		queries: ask.queries,
		fetchContent: true,
		...narrowed(ask, service),
	});
	const artifact = result.details.artifact as Artifact | undefined;
	if (artifact === undefined) return failed(result);
	const [trouble] = artifact.errors ?? [];
	if (artifact.sources.length === 0 && trouble !== undefined) return { kind: "failed", why: plain(trouble.error) };
	const sources = artifact.sources.map(({ title, url, fetch_error }): Checked => {
		const said = artifact.passages.filter(({ source_url }) => source_url === url).map(({ text }) => text);
		return {
			title,
			url,
			passages: [...new Set(said)],
			...(fetch_error === undefined ? {} : { unread: plain(fetch_error) }),
		};
	});
	return { kind: "checked", sources };
}

async function passages(
	core: Core,
	{ buildPassages }: Evidence,
	{ claim, pages }: Extract<Ask, { kind: "passages" }>,
): Promise<Answer> {
	const result = await core.fetchContent({ urls: pages.map(({ url }) => url), mode: "readable" });
	const fetched = (result.structuredContent as Fetched | undefined)?.urls;
	if (fetched === undefined) return failed(result);
	const said = buildPassages(
		pages.map(({ url, title }, nth) => ({ rank: nth + 1, url, title })),
		fetched,
		claim,
	);
	const sources = pages.map(({ url, title }): Checked => {
		const page = fetched.find((one) => one.url === url);
		const own = said.filter(({ source_url }) => source_url === url).map(({ text }) => text);
		const trouble = page?.error ?? null;
		return {
			...{ url, title: page?.title || title, passages: [...new Set(own)] },
			...(trouble === null ? {} : { unread: plain(trouble) }),
		};
	});
	return { kind: "checked", sources };
}

const GOOGLES = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/";

/** Where one of Google's own redirects leads, or nothing: an address it never gave has no next step. */
async function leadsTo(url: string): Promise<string | null> {
	if (!url.startsWith(GOOGLES)) return null;
	try {
		const { status, headers } = await fetch(url, {
			method: "HEAD",
			redirect: "manual",
			signal: AbortSignal.timeout(5000),
		});
		const next = status >= 300 && status < 400 ? URL.parse(headers.get("location") ?? "") : null;
		return next !== null && /^https?:$/.test(next.protocol) && next.host !== new URL(GOOGLES).host ? next.href : null;
	} catch {
		return null;
	}
}

function failed({ details, content }: Result): Answer {
	const why = typeof details.error === "string" ? details.error : (content[0]?.text ?? "");
	return { kind: "failed", why: why === "" ? "the engine answered nothing" : plain(why) };
}

/** What went wrong, without the author's advice after it: it names settings of his that aren't there. */
function plain(why: string): string {
	return (why.split(/\n\nFallback options:|\n\nThe origin server says/)[0] ?? why).trim().slice(0, 500);
}
