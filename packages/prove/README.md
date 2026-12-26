# Prove

What an agent changed is tried in the running app by a fresh agent before you hear that it is done.

When an agent's turn ends and it changed files that somebody can see, press, run or call, one prompt goes into its session. It asks for
a few plain sentences that should be true, for a new subagent that tries to make them fail (with [Drive](../drive), where that is on), for
mending what isn't true, three rounds at most, and for an answer that says what was seen, with a picture, and what wasn't checked and why.

- **It comes by code, not by a model:** git says which files changed since the work began, their names say whether they count. Words,
  tests, lock files and set-up files don't. A turn of talk brings nothing.
- **Once for the files as they are.** It comes again only if files changed after the last try, and three times at most until somebody
  writes to the session.
- **A piece of a project's work** ([Tasks](../tasks)) gets it when it calls itself done, so before anything is on main.
- **In the chat** it is a message from Prove. [Studio](../studio) shows that as one quiet line, or none, by Pi's Detail level; without it the whole prompt stands there.

There is nothing to set. To stop it, turn the plugin off on the Plugins page. The whole method is `prompt.txt`: change it there.

## Good to know

- It asks; whether the agent did all of it, you read in its answer. Nothing else is kept or held up.
- It needs a git repository. What a pull brought from others doesn't count, but for commits made while the agent worked.
- While subagents of the session work it waits for the turn after them. Subagents themselves aren't asked, nor is a turn you stopped.
- What it knows goes with the session's worker: after a restart of Pi amid a turn, that turn may end without it.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`. `change.ts` asks git,
`worker.ts` is the hooks. It builds on Pi's hooks around a tool's call and an answer (`ToolTask.beforeTool`, `GenerationTask.onYield`) and its own way
to speak to a session's agent (`SessionHarness.submit`). `PROVE_REAL=1` and `PROVE_SHOTS=<folder>` walk through it with Claude, as you are signed in there.
