## [Unreleased]

### Added

- Quiet, a switch for an automation in a session, off for new ones, which agents can set too: the chat shows nothing at all of a run that brings nothing new, and the session stays read. News shows as its answer alone, a failure as its line. The runs not shown are found under "…" in the list.
- Pi's own Settings of an automation show its plan and change it.
- Studio's Home says when one failed, runs now, or is the next to run today.

### Changed

- Less to read: the list says how a run went only where it failed or was the last, the form when it runs next, and an empty page one line. Change and Delete open once the first sheet has gone, never over it.
- That the chat shows nothing of a quiet run is Studio's to do now. Without Studio it is one quiet line, as any run, over the steps Pi draws, and still ends without a word.
- In a session a run is one quiet line, its automation's name and the time, and "late" where it was. A press unfolds the prompt. Runs already there show the same way, and with Studio they take no room but at a high Detail level of Pi's. It stays unfolded while the page is open.
- The list is one quiet row each: its name, when it runs next and how the last run went. A press opens the run's session, "…" has the rest.
- The form asks what, when and where, and says it back over its button: "Weekdays at 09:00, first tomorrow". The name comes from the first words (Change gives another), and the most runs a day shows only for Hourly.
- The page's column is as wide as every other app's, and a field's name begins where its words do.
- Times of runs are told on your own clock, also where an automation keeps another time zone's.
- With `tung.replies`, a pill over the message box has the agent look again in an hour, with Undo.

### Fixed

- A run's line stays in sight when it is unfolded: a long prompt no longer pushes it off the page.
- A quiet run that failed keeps its line in the chat when its automation is deleted, or has had twenty more that failed.
- Of two automations due together in one session, one that failed is no longer told as done, nor one that is done as failed.
- What went wrong is said in Pi's words for it, not by a code.
- Back closes the form of a change instead of leaving the app.
- Once begins with a time still to come, and a Pi without a project says what is missing.

## [0.1.0]

### Added

- Prompts that run by themselves: once, every day, on chosen weekdays or every so often, in a chosen session or in a new one each time.
- The Automations app: what runs, when next, how the last run went with its session, and Run now, Pause and Delete.
- Tools for agents to make and look after them.
- What came due while Pi or the computer was off runs once afterwards and says it is late.
