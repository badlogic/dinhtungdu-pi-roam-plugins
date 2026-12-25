## [0.1.0]

### Added

- Every command of an agent has a limit, in every session, without the agent having to think of it.
- At its limit, and at a Stop, everything the command started ends with it.
- A model that gives no answer is asked once more, then the run ends with words.
- A tool that never returns is ended, also one that doesn't listen, and the session goes on.
- What a command is about that runs for longer than a minute, in a line over the message field.
- The browser of a test that is gone is ended too.
- One that asks for too long is refused, with where a thing that must keep running belongs.

### Fixed

- The line of a long command is never drawn over the subagents' bar or anything else in its row: it stands beside them, or not at all where there is no room.
