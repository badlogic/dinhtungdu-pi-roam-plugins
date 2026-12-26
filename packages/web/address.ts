// The address that is opened for the one that was given: where a site shows its text only inside an app, but has the same
// thing plainly. And what is known beforehand not to work. Rules alone, tested on their own.

export type Way = { readonly url: string } | { readonly refused: string };

const YOUTUBE = /^(?:(?:www|m|music)\.)?youtube\.com$|^youtu\.be$|^(?:www\.)?youtube-nocookie\.com$/;

export function wayTo(given: string): Way {
	const url = URL.parse(given.trim());
	if (url === null || !/^https?:$/.test(url.protocol))
		return { refused: "Only http and https addresses can be opened." };
	if (url.username !== "" || url.password !== "")
		return { refused: "An address with a name or password in it isn't opened." };
	if (YOUTUBE.test(url.hostname))
		return {
			refused: "YouTube shows what is said in a video only to its own player. Look for a page with the text.",
		};
	if (/^(?:www\.)?github\.com$/.test(url.hostname)) {
		// A file of a repository, as it is.
		const [, owner, repository, kind, ...file] = url.pathname.split("/");
		if ((kind === "blob" || kind === "raw") && file.length > 1)
			return { url: `https://raw.githubusercontent.com/${owner}/${repository}/${file.join("/")}` };
	}
	return { url: url.href };
}
