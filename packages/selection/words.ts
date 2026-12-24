// The selected words as they were written: the page's elements back to plain HTML, and that to Markdown.

/** What a selection is copied and quoted as. */
export type Words = { readonly html: string; readonly markdown: string };

/** Elements kept as they are; any other gives only what is in it. */
const KEPT = new Set(
	"P BR HR STRONG B EM I DEL S CODE PRE A UL OL LI BLOCKQUOTE H1 H2 H3 H4 H5 H6 TABLE THEAD TBODY TR TH TD".split(" "),
);
/** Boxes that part the words around them, as paragraphs do. */
const BOXES = new Set("DIV ARTICLE SECTION DETAILS SUMMARY FIGURE".split(" "));
/** A selection inside one of these is of its kind too: half a code block is code, two of a list's items are a list. */
const AROUND = new Set("STRONG B EM I DEL S CODE PRE A UL OL TABLE THEAD TBODY TR".split(" "));
/** The page's own controls and drawings, which nobody wrote. */
const ASIDE = "button:not([data-mention-copy]), svg, time, style, [aria-hidden='true'], [hidden]";

/** What `range` holds, as written. */
export function wordsOf(range: Range): Words {
	const page = range.startContainer.ownerDocument as Document;
	const plain = page.createElement("div");
	let into: Element = plain;
	const around: Element[] = [];
	const common = range.commonAncestorContainer;
	for (let at = elementOf(common); at !== null; at = at.parentElement) {
		if (at.matches("[data-mention-copy] *")) continue;
		if (!AROUND.has(at.tagName) && at.tagName !== "SPAN") break;
		if (AROUND.has(at.tagName)) around.unshift(at);
	}
	for (const element of around) into = into.appendChild(bare(element, page));
	addPlain(range.cloneContents(), into, page);
	// A list selected from its third item on goes on from three.
	const item = elementOf(range.startContainer)?.closest("li");
	const list = item?.parentElement;
	const first = plain.querySelector("ol");
	if (item && first !== null && list instanceof HTMLOListElement)
		first.start = list.start + [...list.children].indexOf(item);
	return { html: plain.innerHTML, markdown: markdownOf(plain) };
}

function elementOf(node: Node): Element | null {
	return node instanceof Element ? node : node.parentElement;
}

/** `element` without its looks: a link keeps its address, a list its first number. */
function bare(element: Element, page: Document): Element {
	const copy = page.createElement(element.tagName);
	if (element instanceof HTMLAnchorElement && element.hasAttribute("href")) copy.setAttribute("href", element.href);
	const start = element.tagName === "OL" ? element.getAttribute("start") : null;
	if (start !== null) copy.setAttribute("start", start);
	return copy;
}

function addPlain(from: Node, into: Element, page: Document): void {
	for (const node of from.childNodes) {
		if (node.nodeType === Node.TEXT_NODE) into.append(node.nodeValue ?? "");
		if (!(node instanceof Element)) continue;
		// A formula is drawn twice, once hidden, and holds how it was written.
		const formula = node.querySelector("annotation[encoding='application/x-tex']");
		if (node.matches(".katex") && formula !== null) into.append(`$${formula.textContent}$`);
		else if (node.matches(ASIDE)) continue;
		else if (KEPT.has(node.tagName)) addPlain(node, into.appendChild(bare(node, page)), page);
		else if (BOXES.has(node.tagName)) addPlain(node, into.appendChild(page.createElement("div")), page);
		else addPlain(node, into, page);
	}
}

/** The Markdown of plain HTML. */
export function markdownOf(root: Element): string {
	return blocksOf(root).join("\n\n").trim();
}

const BLOCK = /^(P|HR|PRE|UL|OL|LI|BLOCKQUOTE|H[1-6]|TABLE|DIV)$/;

/** The blocks in `parent`, words between them as blocks of their own. */
function blocksOf(parent: Element): string[] {
	const blocks: string[] = [];
	let line = "";
	const end = () => {
		if (line.trim() !== "") blocks.push(line.trim());
		line = "";
	};
	for (const node of parent.childNodes) {
		if (node instanceof Element && BLOCK.test(node.tagName)) {
			end();
			blocks.push(...blockOf(node));
		} else line += inlineOf(node);
	}
	end();
	return blocks;
}

function blockOf(element: Element): string[] {
	const tag = element.tagName;
	if (tag === "HR") return ["---"];
	if (tag === "PRE") {
		const code = (element.textContent ?? "").replace(/\n$/, "");
		if (code.trim() === "") return [];
		const fence = "`".repeat(Math.max(3, longestTicks(code) + 1));
		return [`${fence}\n${code}\n${fence}`];
	}
	if (tag === "UL" || tag === "OL") {
		const from = tag === "OL" ? Number(element.getAttribute("start") ?? 1) : 0;
		const items = [...element.children]
			.map((item, at) => ({ mark: tag === "OL" ? `${from + at}. ` : "- ", blocks: blocksOf(item) }))
			.filter(({ blocks }) => blocks.length > 0)
			.map(({ mark, blocks }) => {
				// A list in an item stands right under its words.
				const text = blocks.reduce((said, block) => said + (/^(- |\d+\. )/.test(block) ? "\n" : "\n\n") + block);
				return mark + text.replace(/\n(?=.)/g, `\n${" ".repeat(mark.length)}`);
			});
		return items.length === 0 ? [] : [items.join("\n")];
	}
	if (tag === "TABLE") return tableOf(element);
	const blocks = blocksOf(element);
	if (blocks.length === 0) return [];
	if (tag === "BLOCKQUOTE") return [quoted(blocks.join("\n\n"))];
	if (/^H\d$/.test(tag)) return [`${"#".repeat(Number(tag[1]))} ${blocks.join(" ")}`];
	return blocks;
}

function tableOf(table: Element): string[] {
	const rows = [...table.querySelectorAll("tr")].map((row) =>
		[...row.children].map((cell) => blocksOf(cell).join(" ").replace(/\n/g, " ").replaceAll("|", "\\|")),
	);
	const width = Math.max(0, ...rows.map((row) => row.length));
	const [head, ...rest] = rows.map((row) => {
		// The first row can start at a later cell.
		const missing = Array.from({ length: width - row.length }, () => "");
		return `| ${(row === rows[0] ? [...missing, ...row] : [...row, ...missing]).join(" | ")} |`;
	});
	return head === undefined ? [] : [[head, `|${" --- |".repeat(width)}`, ...rest].join("\n")];
}

const MARKS: Record<string, string> = { STRONG: "**", B: "**", EM: "*", I: "*", DEL: "~~", S: "~~" };

function inlineOf(node: Node): string {
	if (!(node instanceof Element)) return node.nodeValue ?? "";
	if (node.tagName === "BR") return "\n";
	if (node.tagName === "CODE") {
		const code = node.textContent ?? "";
		if (code === "") return "";
		const ticks = "`".repeat(longestTicks(code) + 1);
		return /^`|`$/.test(code) ? `${ticks} ${code} ${ticks}` : ticks + code + ticks;
	}
	const words = [...node.childNodes].map(inlineOf).join("");
	const mark = MARKS[node.tagName] ?? "";
	const href = node.getAttribute("href");
	// A mark stands right at its words, never at a space.
	const [, before = "", said = "", after = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(words) ?? [];
	if (said === "") return words;
	return before + (href === null || href === said ? mark + said + mark : `[${said}](${href})`) + after;
}

function longestTicks(code: string): number {
	return Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
}

/** `markdown` as a quote. */
export function quoted(markdown: string): string {
	return markdown
		.split("\n")
		.map((line) => (line === "" ? ">" : `> ${line}`))
		.join("\n");
}
