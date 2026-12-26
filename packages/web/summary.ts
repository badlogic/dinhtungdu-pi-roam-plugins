// What Google's search says, taken apart: a summary with numbers in it, and under it what each number stands for. A page
// gets the sentences that rest on it. Rules alone, tested on their own.

export type Rested = {
	/** The site, as the search names it. */
	readonly site: string;
	/** Google's own address for the page, which leads on to it. */
	readonly via: string;
	readonly text: string;
};

const SOURCE = /^\[(\d+)\]\s*\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/gm;

/** The words alone: no signs of Markdown, no numbers of sources. An underscore stays, as names have them. */
const bare = (text: string) =>
	text
		.replace(/\[\d+\]/g, "")
		.replace(/^\s*(?:[#>]+|[-*•]|\d+\.)\s+/, "")
		.replace(/`+|\*\*+|(?<!\w)\*(?=\S)|(?<=\S)\*(?!\w)/g, "")
		.replace(/\s+([.,;:!?])/g, "$1")
		.replace(/\s+/g, " ")
		.trim();

export function restedOn(said: string): readonly Rested[] {
	const at = said.lastIndexOf("\nSources:");
	if (at === -1) return [];
	const pages = new Map<string, { site: string; numbers: Set<string> }>();
	for (const [, number = "", site = "", via = ""] of said.slice(at).matchAll(SOURCE)) {
		const page = pages.get(via) ?? { site, numbers: new Set<string>() };
		page.numbers.add(number);
		pages.set(via, page);
	}
	// A sentence ends where its numbers do, as those stand after it or before its full stop.
	const sentences = said
		.slice(0, at)
		.split("\n")
		.flatMap((line) => line.split(/(?<=[.!?](?:\[\d+\])*)\s+(?=[A-Z"“*(])/));
	return [...pages].map(([via, { site, numbers }]) => ({
		...{ site, via },
		text: sentences
			.filter((sentence) => [...sentence.matchAll(/\[(\d+)\]/g)].some(([, number]) => numbers.has(number ?? "")))
			.map(bare)
			.join(" "),
	}));
}

/** A page's name where the search gives its site alone: what its address calls it. */
export function namedBy(url: string): string {
	const page = URL.parse(url);
	if (page === null) return url;
	const host = page.hostname.replace(/^www\./, "");
	const words = page.pathname
		.split("/")
		.filter((part) => /[a-z]{3}/i.test(part))
		.at(-1)
		?.replace(/\.\w{2,5}$/, "")
		.replace(/[-_+]+|%20/g, " ")
		.trim();
	if (words === undefined || words === "") return host;
	let name = words;
	try {
		name = decodeURIComponent(words);
	} catch {
		// As it stands.
	}
	return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}
