// What the page and the server say to each other. Requests of their own and not a held object's calls, as a phone that is
// locked drops its connection to Pi and has it back later: each stands alone and may be sent again.
//
//   PUT    <path>/<id>/<part>/<n>?place=   a few seconds of sound, the n-th of its part
//   POST   <path>/<id>                     it is all there: `Written`, waiting a while for it
//   DELETE <path>/<id>                     the words are in the message, or nobody wants them
//   GET    <path>?place=                   `Left`: what was said there and never written down
import { dictationPlugin } from "./plugin.ts";

export const PATH = dictationPlugin.route("sound");

/** A few seconds of sound are far less. */
export const PIECE_MAX = 1024 * 1024;

export type Written =
	| { readonly kind: "working" }
	| { readonly kind: "written"; readonly text: string }
	/** `setup`: the machine can't write down what is said: something isn't installed. */
	| { readonly kind: "failed"; readonly why: "setup" | "gone" | "broken" };

export type Left = { readonly id: string; readonly seconds: number } | null;
