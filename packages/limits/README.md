# Limits

No session stands still: whatever an agent waits for has an end.

- **Every bash command has a limit**, in every session, its subagents' and its scripts' too. The agent need not think of it: a
  command that names none gets one as it starts.

| | Names no limit | May ask for |
| --- | --- | --- |
| A session you began | 10 minutes | an hour |
| A piece of a project's work ([`tung.tasks`](../tasks)) | 5 minutes | 15 minutes |

- **All of it ends**, not the shell alone: a server a test left up, a browser, what was sent to the background. No port, lock or
  window stays behind. The agent is told what was ended, and to go another way.
- **Stop does the same, at once.**
- **A model that says nothing** for 10 minutes is asked once more. The second time in a row the run ends and says so, and a word from
  you goes on with it.
- **Any other tool that shows nothing** for 15 minutes is ended alone, and its agent hears why. One that doesn't even listen to that,
  or to your Stop, has its session's own worker begun anew half a minute later: the session goes on where it was.
- **You see what takes long**: from a minute on a quiet line over the message field says "Runs tests, 3 min". It stands in the row
  with the subagents' bar and Share, and only where it fits whole between them.

There is nothing to set.

## What it leaves alone

- What waits for something known: your answer or approval, a moment that was set, a retry, subagents (who are watched themselves).
- What a command that ended by itself began in the background, such as a server. Only a test's browser whose test is gone is ended.
- Terminals, and everything no agent of the session began. It touches no files.

## Good to know

- While a command runs its agent reads no message, as Pi hands them over between two steps. So yours reaches it after the limit at the
  latest, or at once with Stop. A longer command belongs in the background.
- What a command started is found by looking at the machine's processes now and then while it runs. Something that leaves both its
  starter and its group within the first moments, before it was seen, is taken for one meant to stay.
- What an agent put in the background has no limit. It holds up no session.
- Pi begins a worker anew after a second, and after longer each time it has to within the hour, up to 10 minutes.
- A script of an agent that waits for nothing at all is ended by Pi itself.
- On Windows Pi ends the command, and nothing is looked for behind it.

## For other plugins

On a session's worker (`contract.ts`): a plugin that knows more about a session contributes to `Rules` how long its commands may run,
`usual` and `most` in seconds; the shortest of all holds. `Silences` tells of a run that ends as its model didn't answer. On a page
(`contract.web.ts`): `LongRun` shows what a session's command is about, in the place of what stands there otherwise.

## Develop

`rules.ts` says how long, `processes.ts` what belongs to a command, `guard.ts` follows and ends it. `silence.ts` says what hangs in a run,
`runs.ts` watches and ends it. `worker.ts` ties both to Pi's hooks around a tool's call and a request (`HarnessPlugins`, `ToolTask`,
`GenerationTask`). `long.ts` reads from a conversation what runs for a while, `long-run.tsx` shows it, and
`in-row.ts` finds it a place in Coding's own row, as Pi has no slot there.

`test/commands.test.ts` and `test/silence.test.ts` do on a real server what never ends. `test/ten.test.ts` has ten sessions do only that, side by
side; `LIMITS_RUN_MINUTES=60` goes on with it for an hour.
