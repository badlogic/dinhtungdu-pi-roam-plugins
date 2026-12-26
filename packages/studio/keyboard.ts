// A phone's on-screen keyboard, told to the whole page by a mark on its root: what stands at the page's foot makes way
// for it by that mark alone (`dock.module.css`, `places.module.css`), whichever field is written in. Pi has the same for
// its composer, but offers neither the measure nor a mark where no composer is, so it is measured as Pi does it
// (`plugins/transcript/keyboard.ts`): by what is seen of the page, not by which field has the focus, as a keyboard can be
// put down and leave the focus, and an outer one never comes up.
import { useEffect } from "react";
import { comesUp, smoothly } from "./smooth.ts";

/** More than a browser's own bar coming and going, less than any keyboard. */
const KEYBOARD = 150;
/** After the foot has made way (`--studio-quick`). */
const SETTLED_MS = 220;
const SAID_MS = 50;
/** What an iPhone and an iPad lay over the end of what they say is seen: a bar of their own (up, down, a tick) over the
 * keyboard, 36 of it, and some air. No page can take it away, nor ask for it. */
const OS_BAR = 44;
/** Told by what the engine has: only theirs has a finger's long press to style. */
const hasBar = () => CSS.supports("-webkit-touch-callout", "none");

/**
 * `over`: it lies over the page, which Safari on an iPhone pushes up as it is. `beside`: the page itself got shorter (Android), all at once. `left`: it was over the page. None of them: there is none, also where one
 * was asked for and did not come. With `over` the root says too whether the phone has a bar over its keyboard
 * (`data-studio-keyboard-bar`): what is written in stands above that.
 */
type Keyboard = "over" | "beside" | "left";

/** A keyboard asked for comes within this, or there is none (an outer one). */
const COMES_MS = 1_000;
let expected = 0;
let leaves = 0;
/** One was there since the last was asked for. */
let came = false;
let look: (() => void) | undefined;

/** One comes now, or goes: what makes way does so at once, as Safari pushes the page up by where the field is then. */
export function expectKeyboard(comes: boolean): void {
	const until = performance.now() + COMES_MS;
	expected = comes ? until : 0;
	if (comes) came = false;
	leaves = comes ? 0 : until;
	look?.();
	setTimeout(() => look?.(), COMES_MS + 20);
}

export function KeyboardMark() {
	useEffect(() => {
		const viewport = window.visualViewport;
		if (!viewport) return;
		const root = document.documentElement;
		const touch = matchMedia("(pointer: coarse)");
		// The tallest at this width: a phone turned has another. The window's own counts too, as an iPhone turned while
		// its keyboard is up shows no more than what is left.
		let width = 0;
		let tallest = 0;
		let now: Keyboard | undefined;
		let settled: ReturnType<typeof setTimeout> | undefined;
		/** Again until nothing changes any more: a keyboard, the page under it and that bar come one after another. */
		let short = 0;
		let comesUntil = 0;
		const settle = () => {
			clearTimeout(settled);
			settled = setTimeout(() => {
				if (now !== "over") return;
				const by = hidden(viewport);
				if (by === short) return;
				short = by;
				if (by > 1) written()?.scrollIntoView({ block: "end" });
				settle();
			}, SETTLED_MS);
		};
		const measure = () => {
			// In the screen's own measure, as a page zoomed in shows less of itself.
			const wide = Math.round(viewport.width * viewport.scale);
			const height = viewport.height * viewport.scale;
			if (wide !== width) tallest = 0;
			width = wide;
			tallest = Math.max(tallest, height, innerHeight);
			let next: Keyboard | undefined;
			const leaving = performance.now() < leaves;
			if (touch.matches && !leaving && height < tallest - KEYBOARD)
				next = innerHeight < tallest - KEYBOARD ? "beside" : "over";
			else if (touch.matches && performance.now() < expected) next = "over";
			else if (came && (now === "over" || now === "left")) next = "left";
			came ||= height < tallest - KEYBOARD;
			if (next === "over") {
				short = 0;
				settle();
			}
			if (next === now) return;
			const was = now;
			now = next;
			smoothly(() => {
				if (next === undefined) delete root.dataset.studioKeyboard;
				else root.dataset.studioKeyboard = next;
				root.toggleAttribute("data-studio-keyboard-bar", next === "over" && hasBar());
			});
			if (was === "over" || was === "beside") comesUp(document.querySelector("[data-studio-dock]"));
		};
		look = measure;
		measure();
		// Safari looks at a `:has()` again only when the style around it changes, which the mark does: gone from over the
		// page, Pi's composer has to have said so on itself first, or its foot stays as it was.
		let left: ReturnType<typeof setTimeout> | undefined;
		const resized = () => {
			clearTimeout(left);
			if (now === "over") left = setTimeout(measure, SAID_MS);
			else measure();
		};
		viewport.addEventListener("resize", resized);
		// While it comes the page is pushed up; what moves later is a person, who reads on.
		const pushed = () => performance.now() < comesUntil && resized();
		const comes = () => {
			comesUntil = performance.now() + 2 * COMES_MS;
			leaves = 0;
			settle();
		};
		viewport.addEventListener("scroll", pushed);
		// Another field too, with the keyboard up already.
		document.addEventListener("focusin", comes);
		return () => {
			viewport.removeEventListener("scroll", pushed);
			document.removeEventListener("focusin", comes);
			viewport.removeEventListener("resize", resized);
			clearTimeout(left);
			clearTimeout(settled);
			delete root.dataset.studioKeyboard;
			root.removeAttribute("data-studio-keyboard-bar");
			look = undefined;
		};
	}, []);
	return null;
}

/** What has to be seen of what is written in: with its buttons, and in a chat with the room under it. */
const written = () => {
	const at = document.activeElement;
	return at?.matches("input, textarea, select, [contenteditable]")
		? (at.closest("[data-main-foot]") ?? at.closest("[data-composer]") ?? at)
		: undefined;
};

/**
 * How much of that is out of sight, as Safari pushes the page up only as far as the words need. A chat's foot keeps clear of
 * the phone's bar by itself (`places.module.css`). What is higher than all that is seen is left as it is.
 */
function hidden(viewport: VisualViewport): number {
	const at = written();
	if (at === undefined) return 0;
	const { bottom, height } = at.getBoundingClientRect();
	const over = hasBar() && !at.matches("[data-main-foot]") ? OS_BAR : 0;
	return height > viewport.height - over ? 0 : Math.round(bottom + over - viewport.offsetTop - viewport.height);
}
