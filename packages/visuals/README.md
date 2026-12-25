# Visual answers

The agent answers with tables, charts, cards, tabs, forms and buttons drawn in its reply, with the whole OpenUI library. What you press or fill in goes back to it as your message.

There is nothing to press to start: ask as you always do. An answer begins with its words, and what has a shape (a comparison, results, figures, a plan, what the agent needs to know from you) is drawn below them while it is written.
Short replies stay words; ask for plain text to have any other answer in words too.

- **A button** sends what it stands for as your message.
- **A form** is sent by its button: the message says each field and what you chose. It folds to that once sent, on every
  device; **Revise** opens it again as you left it on this one.
- **A choice** made stands alone; **Revise** brings the others back.
- **Next steps** show above the message box while [`tung.replies`](../replies) has them there, where one can be edited first;
  else as buttons in the answer.
- **A calculator** follows as you change its numbers.
- **Search, filters and tabs** work in the drawing itself, without asking the agent.
- **Copy** under an answer copies it as it was written, the drawing as its source.

It wears whatever theme Pi does, light or dark. A drawing that can't be drawn shows its source.

## What it costs

The agent is told about every component the library has: about 3,000 tokens at the start of each session's prompt, read
from the provider's cache after the first request. Only the session's main conversation gets them; a subagent answers in words.

The library is part of the page's script, about 1 MB more to load the first time.

## How it works

`worker.ts` adds the `visual_answers` section to the prompt: one page (`guide.ts`) saying what a drawing is, what people
like, and the language, then the signature of every part. It is short on purpose. The model lays out an answer well by
itself, and rules make it literal: before adding one, try it without. `npm run openui` makes the prompt anew.

Pi gives a plugin no part inside an answer. The page finds the answers' code blocks that begin with `root = Card(`
(`places.ts`) and draws each inside its own block, so nothing in Pi is replaced: with the plugin off, the block is there
as code. A change in how Pi marks its answers would do the same.

A drawing looks as if Pi had drawn it, with whatever theme is on. `theme.ts` gives OpenUI Pi's tokens: colours, type,
corners, edges. `parts.module.css` has what no token says, each measure one of Elanor's. The button is Pi's own
(`openui/button.ts`), since a theme such as [`tung.studio`](../studio) draws buttons by what they are. After a change here,
look at every part, light and dark: `VISUALS_SHOTS=<folder>`, and once more with `VISUALS_BESIDE=studio`.

What a drawing offers is told to `tung.replies` by its `AnswerOffers` (`offers.ts`), read from the answer's text with the same
rule for what a drawing is as the page's. Where the page says by that plugin's `data-tung-next-steps` that it has them, the
drawing leaves them out (`visuals.module.css`).

The library itself is in `openui/`: `make.ts` bundles all of it into `library.js` and `library.css`, with that
theme, so installing the plugin installs no packages. To take a newer OpenUI, change its version in
`package.json`, install, and run `npm run openui`.

An answer is drawn as fast as the model writes it, so what it writes is kept short: `openui/short.ts` adds parts that draw
whole cards from one line.

Drawings are the library's components only, never the agent's own HTML or scripts. They open web addresses only.
Pictures from the web don't show, as Pi's page loads none, so OpenUI's picture parts are left out.

To stop it, turn the plugin off on the Plugins page.

## Credits

[OpenUI](https://github.com/thesysdev/openui) (MIT, Thesys Inc.); see `THIRD_PARTY.md`.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`VISUALS_SHOTS=<folder>` keeps the browser test's screenshots.
