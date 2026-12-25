# Next step

Draws an arrow, as with a felt pen, at the best thing to press next, anywhere in Pi: any plugin's button beside an agent's answer, or the session that has waited longest for you.

- **In a session**, once the agent has answered: from the words that matter to the button that moves things on. That can
  be a suggested reply, a link in the answer, a card's Open, or any other plugin's button on the page.
- **Anywhere else**: at the session that has waited longest for you, where the page shows it.

It is drawn once and keeps its shape and place as you scroll: it moves only when what it points at does. It goes as soon
as you press or type anything, and hides while what it points at is out of sight or under a dialog. When
nothing stands out there is no arrow, and it never points into a request of Pi's (an approval, a question), and is told never to point at what allows, pays or deletes: that is yours to weigh. It takes no presses, so what lies under it works as before.

## How it works

Nothing here knows another plugin. The page is read as a person sees it: the buttons and links in sight, by their
words, without sidebars, tabs and the message box's own controls.

In a session, those words and the end of the conversation (your last messages and the agent's answers, up to about 8,000
characters) go to the **cheapest model** of the provider the session itself uses, or the session's own when none is
cheaper, which names one or none.

- That is one small request per answer you look at, up to three when new buttons come in after it, on however many pages
  and however often you come back. Its cost is counted
  in the session's figures. Once there is an arrow, nothing more is asked about that answer. Nothing is asked for sessions you don't open.
- With a provider that has a configuration of its own (an address, headers or models you set), there is no arrow in
  sessions.
- Only people who may write in the session get one there. Elsewhere it needs no model.

It starts under the words marked in the answer, else where the answer ends.

To stop it, turn the plugin off on the Plugins page.

## For other plugins

The arrow starts under the last words marked in an answer: a `<mark>`, or, for a plugin that marks them without changing the
answer, an element with **`data-next-from`** inside it whose children lie over the marked lines, one each.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`NEXT_SHOTS=<folder>` keeps the browser test's screenshots.
