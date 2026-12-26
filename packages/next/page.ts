// What the page shows a person can press, read from the page itself: any plugin's buttons and links, by the words they
// have. Nothing here knows a plugin.
import { ACTIONS_MAX, type Action } from "./contract.ts";

/** Something to press on the page. */
export type Pressable = Action & { readonly element: HTMLElement };

const PRESSABLE = "button, a[href], [role='button']";
/**
 * Never the next step: what only goes around the app, the message box's own controls, and what a request of Pi's asks, which
 * the person weighs (an approval, a payment), whatever the model makes of it.
 */
const ASIDE =
	"[data-transcript-entry='pi.things.request'], nav, aside, [role='navigation'], [role='complementary'], [role='tablist'], [data-composer-field], [data-composer-footer], [data-transcript-answer-foot], [data-transcript-actions], [data-tung-next]";
const PLACE = "[aria-label][role], fieldset[aria-label], section[aria-label], [role='region'], [role='group']";

/** What can be pressed now, the nearest to `near` first; at most as many as are asked about, each label once. */
export function pressables(near: Element | undefined): Pressable[] {
	const from = near?.getBoundingClientRect().bottom ?? 0;
	const found: (Pressable & { readonly away: number })[] = [];
	const labels = new Set<string>();
	for (const element of document.querySelectorAll<HTMLElement>(PRESSABLE)) {
		if (element.closest(ASIDE) !== null || !isShown(element)) continue;
		const label = labelOf(element);
		if (label === "" || label.length > 160 || labels.has(label)) continue;
		labels.add(label);
		const place = element.parentElement?.closest(PLACE)?.getAttribute("aria-label")?.slice(0, 80) || null;
		found.push({ element, label, place, away: Math.abs(element.getBoundingClientRect().top - from) });
	}
	return found.sort((a, b) => a.away - b.away).slice(0, ACTIONS_MAX);
}

/** The words a control goes by. */
export function labelOf(element: HTMLElement): string {
	const words = element.getAttribute("aria-label") ?? element.innerText ?? element.title;
	return words.replace(/\s+/g, " ").trim();
}

/** Whether a person can see and press `element` now: on, in the window, and nothing over it. */
export function isShown(element: HTMLElement): boolean {
	if (!element.isConnected || element.matches(":disabled, [aria-disabled='true']")) return false;
	if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
	const { left, top, right, bottom } = element.getBoundingClientRect();
	const [from, to] = [Math.max(left, 0), Math.min(right, innerWidth)];
	if (to - from < 8 || bottom - top < 8 || top < 0 || bottom > innerHeight) return false;
	// One that runs on past its row's end is pressed where it begins.
	const at = document.elementFromPoint(from + Math.min(24, (to - from) / 2), (top + bottom) / 2);
	return at !== null && (element.contains(at) || at.contains(element));
}

/** What lies over the page: a dialog, a sheet, a menu, Pi's area for files dragged over a conversation. */
const OVER = "[role='dialog'], [role='alertdialog'], [role='menu'], [data-attach-drop-scrim][data-shown]";

/** Whether something lies over the page: what is next is in there. */
export function isCovered(): boolean {
	// The area for files says at once that it is coming, before it can be seen.
	return [...document.querySelectorAll<HTMLElement>(OVER)].some(
		(one) => one.matches("[data-shown]") || one.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
	);
}

/** The answer a conversation ends with, once it is finished and nothing was said since. */
export function latestAnswer(conversation: string): HTMLElement | undefined {
	const transcript = document.querySelector(`[data-transcript="${CSS.escape(conversation)}"]`);
	return [...(transcript?.querySelectorAll<HTMLElement>('[data-transcript-answer="final"]') ?? [])].at(-1);
}

/**
 * Where the arrow starts in `answer`: under the words marked in it, else where it ends. A plugin that marks words in a
 * way of its own puts `data-next-from` on an element whose children lie over their lines, one each.
 */
export function endOf(answer: HTMLElement): { x: number; y: number } | undefined {
	const marked = [...answer.querySelectorAll("mark, [data-next-from] > *")].at(-1);
	const box = marked?.getBoundingClientRect() ?? lastLine(answer);
	if (box === undefined || box.bottom < 60 || box.bottom > innerHeight) return undefined;
	return { x: Math.min(box.right + (marked === undefined ? 8 : -6), innerWidth - 24), y: box.bottom + 6 };
}

/** The last line of `answer`'s words. */
function lastLine(answer: HTMLElement): DOMRect | undefined {
	const body = answer.querySelector("[data-transcript-markdown]") ?? answer;
	const range = document.createRange();
	range.selectNodeContents(body);
	return [...range.getClientRects()].filter((box) => box.width > 1).at(-1);
}
