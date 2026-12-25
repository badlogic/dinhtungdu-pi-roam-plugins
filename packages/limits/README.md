# Limits

No command of an agent runs without an end.

- **Every bash command has a limit**, in every session, its subagents' and its scripts' too. The agent need not think of it: a
  command that names none gets one as it starts.

| | Names no limit | May ask for |
| --- | --- | --- |
| A session you began | 10 minutes | an hour |
| A piece of a project's work ([`tung.tasks`](../tasks)) | 5 minutes | 15 minutes |

- **All of it ends**, not the shell alone: a server a test left up, a browser, what was sent to the background. No port, lock or
  window stays behind.
- **Stop does the same, at once.**
- **The agent is told** what was ended and to go another way, and one that asks for more than it may is told where a thing that
  must keep running belongs: in Pi's terminals, or in the background with its output in a file.
- **A command that ends by itself** leaves what it began in the background, as before.

There is nothing to set.

## Good to know

- While a command runs its agent reads no message, as Pi hands them over between two steps. So yours reaches it after the limit at the
  latest, or at once with Stop.
- What a command started is found by looking at the machine's processes now and then while it runs. Something that leaves its
  starter and its group within the first moments, before it was seen, is taken for one meant to stay.
- It is for bash. Terminals, MCP servers and other plugins' own programs are not looked at. On Windows Pi ends the command, and
  nothing is looked for behind it.

## For other plugins

A plugin that knows more about a session contributes a rule to `Rules` (`contract.ts`) on its worker: `usual` and `most`, in seconds. The
shortest of all holds.

## Develop

`rules.ts` says how long, `processes.ts` what belongs to a command, `guard.ts` follows and ends it, `worker.ts` ties them to Pi's hooks
around a tool's call (`HarnessPlugins`, `ToolTask`). `test/commands.test.ts` runs commands that never end on a real server.
