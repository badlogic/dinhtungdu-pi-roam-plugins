// A phone's own bar over the page in the ground's colour, so that the window is one piece up to its edge. Pi names its
// canvas there, by the theme or the device; the browser takes the first `theme-color` that applies, so ours goes first.
//
// iOS 26 reads no `theme-color` in an app on the home screen: it blurs the page under its bar, down past Pi's own bar,
// unless a fixed element across the top has a colour, which it then paints there instead. The strip below is that
// element: as wide as the page, over all, 11px high so WebKit takes its colour from CSS, and clipped to its text, of
// which it has none, so it paints nothing and takes no touch (https://github.com/rexdotsh/ios-pwa-top-blur).
import { reportError } from "@earendil-works/pi-roam/v1";
import { useEffect } from "react";

const STRIP = [
	"position: fixed",
	"inset: 0 0 auto",
	"block-size: 11px",
	"z-index: 2147483647",
	"pointer-events: none",
	"background-color: var(--studio-ground)",
	"-webkit-background-clip: text",
	"background-clip: text",
].join(";");

// TEMPORARY: which rules give a solid button's label its colour on a phone.
function probeLabel(): void {
	let sent = 0;
	const look = () => {
		const button = [
			...document.querySelectorAll<HTMLElement>(
				'button[data-hierarchy="primary"], [data-composer-send]:not(:disabled)',
			),
		].find((one) => one.getBoundingClientRect().width > 0);
		if (button === undefined || sent > 2) return;
		sent++;
		const rules: string[] = [];
		const walk = (list: CSSRuleList, where: string) => {
			for (const rule of list) {
				if (rule instanceof CSSStyleRule) {
					let hit = false;
					try {
						hit = button.matches(rule.selectorText);
					} catch {}
					if (
						hit &&
						(rule.style.color ||
							rule.style.getPropertyValue("-webkit-text-fill-color") ||
							rule.style.getPropertyValue("--semantic-color-text-on-primary-fill"))
					)
						rules.push(
							`${where} ${rule.selectorText.slice(0, 160)} => ${rule.style.color} ${rule.style.getPropertyValue("--semantic-color-text-on-primary-fill")}`,
						);
					if (rule.cssRules?.length) walk(rule.cssRules, where);
				} else if (rule instanceof CSSMediaRule) {
					if (matchMedia(rule.conditionText).matches) walk(rule.cssRules, `${where} @${rule.conditionText}`);
				} else if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules)
					walk((rule as CSSGroupingRule).cssRules, where);
			}
		};
		for (const sheet of document.styleSheets) {
			try {
				walk(sheet.cssRules, (sheet.href ?? "inline").split("/").pop() ?? "");
			} catch {}
		}
		const s = getComputedStyle(button);
		reportError(
			"tung.studio label probe",
			new Error(
				JSON.stringify({
					ua: navigator.userAgent,
					text: button.textContent?.trim().slice(0, 30),
					color: s.color,
					fill: s.getPropertyValue("-webkit-text-fill-color"),
					on: s.getPropertyValue("--semantic-color-text-on-primary-fill"),
					style: button.getAttribute("style"),
					attrs: [...button.attributes].map((a) => a.name).join(" "),
					rules,
				}),
			),
		);
	};
	setInterval(look, 5000);
}

export function BarColour() {
	useEffect(() => {
		if (matchMedia("(pointer: coarse)").matches) probeLabel();
		const root = document.documentElement;
		const ours = document.createElement("meta");
		ours.name = "theme-color";
		const strip = document.createElement("div");
		strip.setAttribute("aria-hidden", "true");
		strip.style.cssText = STRIP;
		document.body.append(strip);
		const paint = () => {
			ours.content = getComputedStyle(root).backgroundColor;
			document.head.prepend(ours);
		};
		paint();
		// Pi says the chosen theme on the root and puts its own colour first meanwhile.
		const chosen = new MutationObserver(paint);
		chosen.observe(root, { attributeFilter: ["data-color-scheme"] });
		const device = matchMedia("(prefers-color-scheme: dark)");
		device.addEventListener("change", paint);
		return () => {
			chosen.disconnect();
			device.removeEventListener("change", paint);
			ours.remove();
			strip.remove();
		};
	}, []);
	return null;
}
