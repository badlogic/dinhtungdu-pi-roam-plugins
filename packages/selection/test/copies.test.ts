// What this plugin declares again of another's is what that one offers.
import assert from "node:assert/strict";
import { it } from "node:test";
import { type BeginProps as TheirProps, BeginDictation as Theirs } from "../../dictation/begin.ts";
import { BeginDictation, type BeginProps } from "../dictation.ts";

it("begins a dictation by the component Dictation declares", () => {
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const _theirs = (props: BeginProps): TheirProps => props;
	const _ours = (props: TheirProps): BeginProps => props;
	assert.equal(BeginDictation.displayName, Theirs.displayName);
});
