# Replies

When the agent has answered, shows what you will likely say next as pills above the message box: answers to its questions, next steps, and earlier requests still open.

**Press** a pill to send it, exactly as it says. **Hold** it for a moment to edit it first: the
reply goes into the message box, after what is already there, and letting go puts the cursor there. It is the same with
a mouse and with a finger. With a mouse there is a quicker way too: over the arrow it turns into a pencil, and a press
there edits.

The pills are one row that scrolls sideways, the best next step first. They go away when the agent starts working again.

A **highlight**, drawn as with a marker, shows the words of the latest answer that matter most: the question it leaves
with you, or else a problem or the result. An answer where nothing stands out gets none.

**An answer that is drawn** (with [`tung.visuals`](../visuals)) often brings its next steps itself: they show here at once,
as the agent wrote them, and no model is asked. While it waits for you, with a form to fill in or a choice to make,
nothing shows here: the answer is the place to press.

## Turn it off for one conversation

In Coding's sidebar, open the conversation's menu (**…**, or a right click) and press **Suggested replies**. Or tell the
agent: "turn off suggested replies". The same turns them on again.

- **In a project's own conversation** (with [`tung.tasks`](../tasks)) they are off until you turn them on there:
  in the project's menu, as its conversation has no row of its own, or by telling the agent. Everywhere else they are on
  until you turn them off. What you chose stays.
- Off, nothing of this shows there: no pills, no highlight, no next steps an answer brings, and Pi's icons stand as they do
  without the plugin. Forms and choices in an answer stay.
- It is your own choice, for that conversation alone, on all your devices. Others there keep theirs.
- No model is asked while nobody there wants replies: "there" is who has said something in the part of the conversation
  the model would read, or has it open, and may write.
- On again, what the latest answer had comes back. An answer given while no model was asked gets none: the next one does.

## How it works

After each finished answer in a session's main conversation, the session's worker asks a **cheap model** for up to four
replies and the words to mark, in one request, without thinking: the cheapest one with a price from the provider the session itself uses (Claude Haiku for a
session on Claude Opus), so the conversation goes to no other company. It reads your messages and the agent's final
answers, newest first, up to about 24,000 characters: no tool calls, no files, not what subagents wrote. So requests
from earlier in the conversation count, also those from before a compaction.

- When nothing is cheaper, or the provider has a configuration of its own (an address, headers or models you set), the
  session's own model writes them.
- That is one extra model request per answer (none for a drawn one that brings its next steps or waits for you), also in sessions nobody has open, but none where
  nobody wants them. Its cost is counted in the session's figures.
- An answer that leaves nothing to say gets no pills. A failed request shows none either, and is in the server log.
- The highlight is drawn over the words as ink is, found again in the answer as the page shows it: the answer itself stays as it
  is. When the model misquotes the answer, nothing is marked.
- The replies are kept with the session, so they are still there after a reload.
- Only people who may write in the session see them.
- Who has turned them off or on where is kept on the server, and goes with the session.

To stop it everywhere, turn the plugin off on the Plugins page.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`REPLIES_SHOTS=<folder>` keeps the browser test's screenshots.
