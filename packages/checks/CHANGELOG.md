## [0.1.0]

### Added

- A project's own check commands, run by Pi: suggested from `package.json` or a `Makefile`, or proposed by an agent, and set by a person.
- One mark in a session's message box, true for exactly the files there are now, and a pane with each command's output.
- Goals: the agent goes on by itself until the checks pass, a number of tries is up, or the same failure keeps coming back.
- For other plugins' server code: whether a session's files passed, and running the checks now.
