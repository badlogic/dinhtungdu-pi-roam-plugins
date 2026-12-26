// What stands in the message field, as it is sent with the words in their place, and as it comes back without them.
import assert from "node:assert/strict";
import { it } from "node:test";
import { partsOf, writtenOf } from "../field.ts";

const file = { kind: "mention", id: "1", type: "pi.files.file", subject: { path: "/a.ts" }, label: "a.ts" };
const W = "words-1-2-3";

it("sends chips as Pi's own Send does", () => {
	const paste = { kind: "paste", id: "2", label: "12 lines", text: "one\ntwo" };
	const quote = { kind: "quote", id: "3", label: "Yes", text: "Yes.\n\nIt is." };
	const { id: _id, ...named } = file;
	assert.deepEqual(partsOf(["In ", file, ` ${W} `, paste]), ["In ", named, ` ${W} one\ntwo`]);
	assert.deepEqual(partsOf(["Look ", quote, "  why?"]), ["Look\n\n> Yes.\n>\n> It is.\n\nwhy?"]);
});

it("gives back what was typed, without the room made for the words", () => {
	const back = (...parts: Parameters<typeof partsOf>[0]) =>
		writtenOf({ parts: partsOf(parts), words: W }).map((each) =>
			typeof each === "string" ? each : `@${each.label}`,
		);
	assert.deepEqual(back(W), []);
	assert.deepEqual(back(`Please: ${W}`), ["Please:"]);
	assert.deepEqual(back(`${W} and go`), ["and go"]);
	assert.deepEqual(back(`Take ${W} and go`), ["Take and go"]);
	assert.deepEqual(back("In ", file, ` ${W}`), ["In ", "@a.ts"]);
	assert.deepEqual(back(file, ` ${W} please`), ["@a.ts", " please"]);
});
