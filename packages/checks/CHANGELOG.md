## [Unreleased]

### Changed

- The mark in the message box is a sign alone while there is nothing to do, "Failed" in red when they failed, and "Try 2" while Pi works towards a goal.
- A failed command shows what went wrong first, not the end of a stack trace, and all of it on the page itself, not in a small window to scroll in.
- A goal is one row, "Give Pi a goal", which opens to its field. While one goes on it stands first, with the only Stop; after one that didn't come true its words are there to start again.
- The pane is as wide as its view allows, without a box around the commands, and says nothing twice. A pencil beside Run changes the commands.
- With `tung.replies`, a pill over the message box runs the checks while the files have not passed.

### Fixed

- More than 12 commands are refused in words, before they are sent.
- A folder whose commands are taken away leaves no empty entry behind.

## [0.1.0]

### Added

- A project's own check commands, run by Pi: suggested from `package.json` or a `Makefile`, or proposed by an agent, and set by a person.
- One mark in a session's message box, true for exactly the files there are now, and a pane with each command's output.
- Goals: the agent goes on by itself until the checks pass, a number of tries is up, or the same failure keeps coming back.
- For other plugins' server code: whether a session's files passed, and running the checks now.
