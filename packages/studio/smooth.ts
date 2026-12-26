// A phone's chat as its message box opens and closes and its keyboard comes and goes: all of it is laid out once, in its new
// place, and what is on the page goes there by itself, as a picture that is moved. So nothing jumps, and nothing is laid
// out again for each frame while the phone is busy with its keyboard.

/** As long as an iPhone's keyboard takes, and by its curve: what stands on it goes up with it. */
const MOVES: KeyframeAnimationOptions = { duration: 280, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };

const footShown = () =>
	[...document.querySelectorAll<HTMLElement>("[data-studio-chat]")].find((foot) => foot.checkVisibility());

/** The list a chat is read in, which `foot` stands under. */
export const listOf = (foot: HTMLElement) =>
	foot.closest("[data-attach-drop] > *")?.querySelector<HTMLElement>(":scope > [data-transcript]") ?? undefined;
const scrollerOf = (list: HTMLElement | undefined) => {
	let at = list?.querySelector<HTMLElement>("[data-row-key]")?.parentElement ?? undefined;
	while (at !== undefined && at !== list && getComputedStyle(at).overflowY !== "auto")
		at = at.parentElement ?? undefined;
	return at === list ? undefined : at;
};

/**
 * Makes `change`, and has a chat that stood at its end stand there still. Pi does so once a frame has passed, and not where
 * the room changed twice in one: it takes that for a person who scrolled away.
 */
export function atItsEnd(foot: HTMLElement, change: () => void): void {
	const list = scrollerOf(listOf(foot));
	const was = list !== undefined && list.scrollHeight - list.clientHeight - Math.abs(list.scrollTop) < 5;
	change();
	if (was && list.dataset.reversed === undefined) list.scrollTop = list.scrollHeight;
}

let within = false;

/** Makes `change`, all of it laid out at once, and has the chat go from where it stood to where it stands then. */
export function smoothly(change: () => void, foot = footShown()): void {
	// Part of a larger one, which looks at all of it.
	if (within || foot === undefined || matchMedia("(prefers-reduced-motion: reduce)").matches) {
		change();
		return;
	}
	const list = listOf(foot);
	const last = [...(list?.querySelectorAll("[data-row-key]") ?? [])].at(-1);
	const field = foot.querySelector<HTMLElement>("[data-composer-field]");
	const beside = foot
		.querySelector<HTMLElement>("[data-composer-below]")
		?.querySelector<HTMLElement>("[data-studio-rests]");
	const top = (element: Element | null | undefined) => element?.getBoundingClientRect().top ?? 0;
	const [words, small, pills] = [top(last), field?.getBoundingClientRect(), top(beside)];
	const wasBeside = beside?.checkVisibility() === true;
	for (const element of [list, beside, field])
		for (const each of element?.getAnimations() ?? []) if (each.id === MINE) each.cancel();
	within = true;
	try {
		atItsEnd(foot, change);
	} finally {
		within = false;
	}
	go(list, words - top(last));
	if (wasBeside && beside?.checkVisibility()) go(beside, pills - top(beside));
	if (field === null || small === undefined) return;
	const box = field.getBoundingClientRect();
	if (box.height <= small.height && box.width <= small.width) {
		go(field, small.bottom - box.bottom);
		if (box.height < small.height) closesInto(foot, field, small, box);
		return;
	}
	// It opens out of what it was: its edges go to their places, and it goes down or up by as much as its foot does.
	const by = small.bottom - box.bottom;
	const cut = (value: number) => `${Math.max(0, Math.round(value))}px`;
	const from = `inset(${cut(box.height - small.height)} ${cut(box.right - small.right)} 0px ${cut(small.left - box.left)} round 22px)`;
	field.animate(
		[
			{ clipPath: from, translate: `0 ${by}px` },
			{ clipPath: "inset(-8px -8px -8px -8px round 20px)", translate: "0 0" },
		],
		{ ...MOVES, id: MINE },
	);
}

const MINE = "studio-smooth";

/** What the box was, behind what it is now, whose edges go in to it: what is as small already can't be seen larger. */
function closesInto(foot: HTMLElement, field: HTMLElement, was: DOMRect, is: DOMRect): void {
	const frame = document.createElement("div");
	const { background, boxShadow } = getComputedStyle(field);
	const at = foot.getBoundingClientRect();
	Object.assign(frame.style, {
		position: "absolute",
		zIndex: "-1",
		flex: "none",
		pointerEvents: "none",
		inlineSize: `${was.width}px`,
		blockSize: `${was.height}px`,
		insetInlineStart: `${was.left - at.left}px`,
		insetBlockStart: `${is.bottom - was.height - at.top}px`,
		borderRadius: "20px",
		background,
		boxShadow,
	});
	foot.append(frame);
	const to = `inset(${was.height - is.height}px ${was.right - is.right}px 0px ${is.left - was.left}px round 22px)`;
	const goes = frame.animate(
		[
			{ clipPath: "inset(-8px -8px -8px -8px round 20px)", translate: `0 ${was.bottom - is.bottom}px` },
			{ clipPath: to, translate: "0 0" },
		],
		{ ...MOVES, id: MINE },
	);
	goes.onfinish = goes.oncancel = () => frame.remove();
}

/** Has `element` come from `by` px below where it stands. One on its way is where it is seen: it goes on from there. */
function go(element: HTMLElement | undefined, by: number): void {
	if (element === undefined || Math.abs(by) < 1) return;
	element.animate([{ translate: `0 ${by}px` }, { translate: "0 0" }], { ...MOVES, id: MINE });
}

/** The bar at the page's foot comes up from its edge. */
export function comesUp(bar: HTMLElement | null): void {
	if (bar === null || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	bar.animate([{ translate: "0 100%" }, { translate: "0 0" }], MOVES);
}
