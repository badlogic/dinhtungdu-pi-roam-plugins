# Selection

Select text in a conversation and a small menu comes at it:

| | |
| --- | --- |
| **Quote in message** | Puts the text in your message as a quote, the cursor under it. |
| **Discuss in new session** | Opens a new session in the same place, its message begun with the quote and a mention of the session it is from. Nothing is sent until you do. |
| **Copy** | Markdown, and formatted text for what takes it (a mail, a document). |
| **Copy as plain text** | Only the words. A file is its full path. |
| **Copy link to message** | A link that opens the session at the message the selection starts in. |

With a mouse it comes above the selection as you let go; by touch below it, as the phone's own menu comes above. Escape or
a click elsewhere closes it. It is there for what you, others and the agent said, in subagents' conversations too, not in
the steps of the agent's work.

## How it works

- Quotes and Copy are made from what the page shows, so bold, code, lists, tables and links in the selection come along.
  A file's chip says its whole path, which the page doesn't show.
- Without the right to write in a session there is no Quote; where you may not see the place around it, no new session.
- What isn't a message yet (an answer still being written) has no link.
- It runs in the page alone: no model is asked, nothing is stored.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`SELECTION_SHOTS=<folder>` keeps the browser test's screenshots.
