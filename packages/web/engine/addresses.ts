// The lock on where the program may connect to: only public addresses, whoever asks for the connection. The author's own
// guard looks a name up and lets the request look it up again; here the address is judged that is connected to.
import dns from "node:dns";
import net from "node:net";

const inside = new net.BlockList();
for (const [address, bits] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 3],
] as const)
	inside.addSubnet(address, bits, "ipv4");

/** The eight groups of an IPv6 address, or none where it isn't one. */
function groups(address: string): number[] | undefined {
	const plain = address.replace(/%.*$/, "");
	if (!net.isIPv6(plain)) return undefined;
	const dotted = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(plain);
	const hex = (high: string | undefined, low: string | undefined) => (Number(high) * 256 + Number(low)).toString(16);
	const spelled = dotted === null ? plain : `${dotted[1]}${hex(dotted[2], dotted[3])}:${hex(dotted[4], dotted[5])}`;
	const [left = "", right] = spelled.split("::");
	const before = left === "" ? [] : left.split(":");
	const after = right === undefined || right === "" ? [] : right.split(":");
	const between = right === undefined ? [] : Array<string>(8 - before.length - after.length).fill("0");
	return [...before, ...between, ...after].map((group) => Number.parseInt(group, 16));
}

/** Whether `address` is one of the public internet's: nothing of this machine, its network or a reserved range. */
export function isPublic(address: string): boolean {
	if (net.isIPv4(address)) return !inside.check(address, "ipv4");
	const parts = groups(address);
	if (parts === undefined) return false;
	// Only 2000::/3 is given out. What stands for an IPv4 address inside it (6to4, Teredo) is no way to a page.
	const [first = 0, second = 0] = parts;
	// A network that has IPv6 alone reaches the others through this one, the IPv4 address at its end.
	if (first === 0x64 && second === 0xff9b && parts.slice(2, 6).every((group) => group === 0)) {
		const [high = 0, low = 0] = parts.slice(6);
		return isPublic([high >> 8, high & 255, low >> 8, low & 255].join("."));
	}
	if (first < 0x2000 || first > 0x3fff) return false;
	return !(first === 0x2002 || (first === 0x2001 && (second < 0x200 || second === 0xdb8)));
}

export class InsideAddress extends Error {
	constructor(host: string) {
		super(`Blocked internal address for ${host}`);
	}
}

/** From here on nothing in this process connects anywhere but to public addresses. */
export function lockAddresses(): void {
	const { lookup } = dns;
	const judged = (host: string, options: dns.LookupOptions, answer: (...args: unknown[]) => void) =>
		lookup(host, { ...options, all: true }, (error, found) => {
			if (error !== null) return answer(error);
			if (found.length === 0 || !found.every(({ address }) => isPublic(address)))
				return answer(new InsideAddress(host));
			if (options.all) return answer(null, found);
			answer(null, found[0]?.address, found[0]?.family);
		});

	// What every way out ends in: `fetch`, `http`, `https` and `tls` all open their connection through it.
	const { connect } = net.Socket.prototype;
	net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
		// Node hands its own calls on as one list of [options, callback].
		const [first, second] = (Array.isArray(args[0]) ? args[0] : args) as [unknown, unknown];
		const given = typeof first === "object" && first !== null ? (first as net.NetConnectOpts) : undefined;
		if (given === undefined || !("port" in given) || ("path" in given && given.path))
			throw new InsideAddress("a connection that is no request to a page");
		const host = given.host ?? "localhost";
		if (net.isIP(host) !== 0 && !isPublic(host)) throw new InsideAddress(host);
		const options = { ...given, lookup: judged };
		return Reflect.apply(connect, this, typeof second === "function" ? [options, second] : [options]);
	} as typeof connect;
}
