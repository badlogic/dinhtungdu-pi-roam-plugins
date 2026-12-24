# Replies

When the agent has answered, shows what you will likely say next as pills above the message box: answers to its questions, next steps, and earlier requests still open.

A press writes the whole reply into the message box, where you can change it before you send it. Nothing is sent for you.
On a phone the pills are one row that scrolls sideways. They go away when the agent starts working again.

## How it works

After each finished answer in a session's main conversation, the session's worker asks **the session's own model** for up
to four replies, without thinking. It reads your messages and the agent's final answers, newest first, up to about 24,000
characters: no tool calls, no files, not what subagents wrote. So requests from earlier in the conversation count, also
those from before a compaction.

- That is one extra model request per answer, also in sessions nobody has open. Its cost is counted in the session's figures.
- An answer that leaves nothing to say gets no pills. A failed request shows none either, and is in the server log.
- The replies are kept with the session, so they are still there after a reload.
- Only people who may write in the session see them.

To stop it, turn the plugin off on the Plugins page.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`REPLIES_SHOTS=<folder>` keeps the browser test's screenshots.
