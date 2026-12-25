# Automations

Prompts that run by themselves: a report every morning, a check every hour, a reminder on Friday.

- **Open Automations** among Pi's apps and press **New automation**, or say it in any session: "every weekday at nine, look
  through the errors and tell me what is new". **+ New** in a session or a project makes one there too.
- **When:** daily, on the days you choose, every so often (5 minutes or more), or once. Times are your time zone's and stay the
  same over daylight saving.
- **Where:** in a project, every run gets a new session. In a session, that one gets the prompt each time and keeps what was said.
- **The list** says when each runs next and how its last run went, with the way to its session. **Run now** runs it once besides
  its times, **Pause** holds it, a press on its name changes it.

## Good to know

- Pi has to be running. What came due while Pi or this computer was off runs once when it is back, however often it was
  missed, and says it is **late**: in the list, in its session and to the agent.
- One never runs twice at once. When its time comes while it still runs, it waits for the end and runs once.
- Each has 24 runs a day at most, unless you allow more or fewer. Run now counts. What is over the limit waits for the next day.
- What a paused one misses is not made up for.
- In an archived session or project it waits, and runs once when that is back.
- At a time the clocks jump over (02:30 in March) it runs an hour later. At one they show twice it runs the first time.
- Each run costs what its prompt costs. New sessions stay until you archive them.

## What it doesn't do

- No monthly dates and no cron lines: daily, weekdays, every so often, once.
- It keeps how the last run went, not a history. The sessions are the history.
- It sends nothing anywhere. A new answer shows as unread in Pi, as any session's does.
- "Done" means the session answered, not that the answer is right. A question the agent asks counts as an answer.
- Only an owner of the Pi sees all of them in the app. Others find theirs in their project or session.
- The form does not change where one runs: make it again there.

## How it stays right

`when.ts` is the clock and `rules.ts` what happens at each step. Both take the time as an argument and are tested over weekdays,
month ends, daylight saving and long sleeps. The server looks at what is due every 5 seconds and stores a run as taken, with the
next time already set, before it begins. Every step after that can be done again: the message has the run's own id, and a session
made just before a stop is found by its name. So a restart of Pi or a reload of the plugin loses no run and repeats none.

## For agents

`tung__automations__automation`, in any session: `make`, `list`, `change`, `pause`, `resume`, `run`, `delete`. `fresh: true` makes
one in the session's project, for a new session each time. An agent has no role in the project itself; this and looking after
what lives there is all it gets.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`AUTOMATIONS_SHOTS=<folder>` keeps the browser test's screenshots, `AUTOMATIONS_BESIDE=studio` runs it with other plugins on.
`AUTOMATIONS_LOOK_MS` is how often the clock is looked at.
