// What the menu copies. By the browser's own copy: it works also where Pi is open at an address without https, which has
// no `navigator.clipboard`.

/** Copies `text`, and `html` for what takes it; whether it did. */
export async function copy(text: string, html?: string): Promise<boolean> {
	let set = false;
	const onCopy = (event: ClipboardEvent) => {
		if (event.clipboardData === null) return;
		event.clipboardData.setData("text/plain", text);
		if (html !== undefined) event.clipboardData.setData("text/html", html);
		event.preventDefault();
		event.stopImmediatePropagation();
		set = true;
	};
	window.addEventListener("copy", onCopy, true);
	try {
		if (document.execCommand("copy") && set) return true;
	} finally {
		window.removeEventListener("copy", onCopy, true);
	}
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}
