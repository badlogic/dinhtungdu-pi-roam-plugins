// What went wrong, in words an agent can act on and a person understands. The engine's own words name settings that
// aren't there and say little. Rules alone, tested on their own.
import { hostOf } from "./material.ts";

const NEITHER = "Say so instead of guessing what it says.";
const SETTINGS = "a person can choose another search service in Settings, under Web";

/** Why `service` didn't search. No other one is asked in its place. */
export function searchTrouble(why: string, service: string, keyed: boolean): string {
	if (/rate.?limit|\b(?:402|429|432)\b|quota|credits?\b/i.test(why))
		return keyed
			? `${service} has reached the limit of its key. Try again later, or ${SETTINGS}.`
			: `${service}'s free search has reached its limit for now. Try again later, or ${SETTINGS}.`;
	if (keyed && /\b(?:401|403)\b|invalid.{0,40}(?:key|token)|(?:key|token).{0,40}invalid/i.test(why))
		return `${service} doesn't take the key that is kept for it: a person can put in another in Settings, under Web.`;
	if (offline(why)) return `${service} couldn't be reached. This machine may be offline.`;
	if (late(why)) return `${service} took too long to answer. Try once more.`;
	return `${service} didn't answer the search: ${short(why)}`;
}

/** Why the page at `url` couldn't be read. */
export function pageTrouble(why: string, url: string): string {
	const host = hostOf(url) || "The page";
	const status = Number(/\bHTTP (\d{3})\b/.exec(why)?.[1]);
	if (/internal (?:address|hostname)/i.test(why))
		return "This address is inside this machine or its network. Only public pages can be opened.";
	if (/Only HTTP/i.test(why)) return "Only http and https addresses can be opened.";
	if (status === 404 || status === 410)
		return `${host} has no page at this address (${status}). Search for where it is now.`;
	if (status === 401 || status === 402)
		return `${host} shows this page only to who is signed in (${status}). ${NEITHER}`;
	if (status === 403 || status === 429 || status === 451 || /Cloudflare/i.test(why))
		return `${host} doesn't let this page be read by a program (${status || 403}). Look for another source. ${NEITHER}`;
	if (status >= 500) return `${host} has a problem of its own (${status}). Try later, or another source.`;
	if (Number.isFinite(status)) return `${host} didn't give the page (${status}).`;
	if (/ENOTFOUND|EAI_AGAIN|Failed to resolve/i.test(why))
		return `${host} couldn't be found: the address is wrong, or this machine is offline.`;
	if (offline(why)) return `${host} couldn't be reached. It may be down, or this machine offline.`;
	if (late(why)) return `${host} took too long. Try once more, or another source.`;
	if (/too large|maxSizeMB/i.test(why)) return `This page is too large to read (over 5 MB, a PDF over 20 MB).`;
	if (/JavaScript|dynamically|incomplete|readable content/i.test(why))
		return `${host} shows nothing to read without running its scripts, which isn't done here. Look for another source. ${NEITHER}`;
	if (/content type|image|video/i.test(why)) return `This is no page of text: ${short(why)}`;
	return `${host} couldn't be read: ${short(why)}`;
}

const offline = (why: string) =>
	/fetch failed|ENOTFOUND|EAI_AGAIN|ECONN|ENETUNREACH|EHOSTUNREACH|ENETDOWN|socket|Failed to resolve/i.test(why);
const late = (why: string) => /too long|abort|timed? ?out/i.test(why);
const short = (why: string) => {
	const line = why.replace(/\s+/g, " ").trim().slice(0, 200);
	return /[.!?…]$/.test(line) ? line : `${line}.`;
};
