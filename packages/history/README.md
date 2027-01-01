# Session history

Lets agents read another session's transcript, tool calls and errors included, where their role lets them.

So one session can debug another: what it was asked, what it ran, what failed.

## Tools

In Code Mode, as `tung__history__tools`:

| Tool | Returns |
| --- | --- |
| `read({ session, conversation?, entry?, before?, limit? })` | Its messages, tool calls with their arguments, tool results and errors, oldest first. The newest 30 by default |

Settings: **Settings → Agent tools → Session history** switches it off for a place.

## Who may read what

Pi decides, not this plugin. A session's worker can't reach another session's, so the server reads it through Pi's own
transcript read, and only after asking Pi (`SessionAccess`) whether the asking agents may: it needs their own role on the other session: Read on its agent, which Viewer gives. A session's agents have that only in their own
session. So for another session they ask with `pi__things__workspace__ask_elevation` for the project it is in: a card in the
session and in the Inbox, you approve it for as long as you choose, and it ends by itself. The tool's words tell agents to
ask instead of saying they can't.

Pi's own context tools read only an agent's own conversation, and Session Info is for people only. The proper home for this
is Pi's context tools reading another session where the agent has Read; until then it is this plugin.

## For other plugins

Nothing.
