# Visual answers

The agent answers with tables, charts, cards, tabs, forms and buttons drawn in its reply, with the whole OpenUI library. What you press or fill in goes back to it as your message.

There is nothing to press to start: ask as you always do. An answer begins with its words, and what has a shape (a comparison, results, figures, a plan, what the agent needs to know from you) is drawn below them while it is written.
Short replies stay words; ask for plain text to have any other answer in words too.

- **A button** sends what it stands for as your message.
- **A form** is sent by its button: the message says each field and what you chose.
- **Search, filters and tabs** work in the drawing itself, without asking the agent.
- **Copy** under an answer copies it as it was written, the drawing as its source.

It wears whatever theme Pi does, light or dark. A drawing that can't be drawn shows its source.

## What it costs

The agent is told about every component the library has: about 11,000 tokens at the start of each session's prompt, read
from the provider's cache after the first request. Only the session's main conversation gets them; a subagent answers in words.

The library is part of the page's script, about 1 MB more to load the first time.

## How it works

`worker.ts` adds the `visual_answers` section to the prompt. It is OpenUI's own prompt for its chat library, with when
and how to draw in Pi (`guide.ts`) before it; `npm run openui` makes it anew after either changed.

Pi gives a plugin no part inside an answer. The page finds the answers' code blocks that begin with `root = Card(`
(`places.ts`) and draws each inside its own block, so nothing in Pi is replaced: with the plugin off, the block is there
as code. A change in how Pi marks its answers would do the same.

The library itself is in `openui/`: `make.ts` bundles all of it into `library.js` and `library.css`, with Pi's colours and
type (`theme.ts`), so installing the plugin installs no packages. To take a newer OpenUI, change its version in
`package.json`, install, and run `npm run openui`.

An answer is drawn as fast as the model writes it, so what it writes is kept short: `openui/short.ts` adds parts that draw
whole cards from one line, and `guide.ts` has details left out until someone asks for them.

Drawings are the library's components only, never the agent's own HTML or scripts. They open web addresses only.
Pictures from the web don't show, as Pi's page loads none; the agent is told to draw without them.

To stop it, turn the plugin off on the Plugins page.

## Credits

[OpenUI](https://github.com/thesysdev/openui) (MIT, Thesys Inc.); see `THIRD_PARTY.md`.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`VISUALS_SHOTS=<folder>` keeps the browser test's screenshots.
