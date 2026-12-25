# Tour

Explains a large change as a few steps, in the order in which it is easiest to follow, instead of by folder.

- **Where**: in a session, press **+** and then **Tour**. It opens beside the conversation (on a phone in the chat's
  place). With Studio on a phone, press the session's name instead of **+**.
- **Make the tour** asks the session's own model once, with the changed files and their patches. Nothing is asked before
  you press it. You can leave meanwhile.
- **The steps**: an overview, then one at a time with **Back** and **Next**. Each says in a sentence or two what changes
  there and why, and shows its files with their changed lines.
- **Comment** on a step goes to the agent as your message, with the step's files.
- **When files change afterwards** the tour says how many, marks them, and offers to be made again.

## A tour never hides a change

The change is everything the folder has that its base doesn't, uncommitted files too: the same as **All changes** in Pi's
Changes pane, and read through it. The model's answer is checked in code:

- Every changed file is in exactly one step. Named twice, it stays in the first.
- Files that aren't in the change are dropped.
- What the model left out stands in a last step, **Everything else**. So do files that changed for the first time after
  the tour was made.

## What the model gets

The list of files, the first lines of the commits, and the patches: up to 240,000 characters, less for a model that holds
less. When a change is larger, small patches go whole and long ones are cut, and the model is told so. Lock files, other
generated files and binary files are only named. What it cost is counted in the session's figures.

Anyone who may write to the session's agent may make a tour; anyone in the session can look at it.

## What it doesn't do

- A file is in one step as a whole. It isn't split by its parts.
- No comments on single lines: **Open Changes** leads to Pi's own pane for that.
- It is the tour of the conversation's own folder. A subagent working elsewhere has none.
- A new folder with 100 files or more is one entry, as in Pi's Changes. Changes lists what is in it.
- Making one can't be stopped. It gives up after five minutes.
- It keeps one tour for a conversation: the latest.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`TOUR_SHOTS=<folder>` keeps the browser test's screenshots, and `TOUR_BESIDE=studio` runs it with that plugin on.
