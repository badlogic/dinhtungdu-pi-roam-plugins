# The audit of every screen

Begun on 25 December 2026. Every screen and interaction of [`walk.md`](walk.md), held against [`look.md`](look.md), as one app and not as many.
Three pieces do it, each its own rows: **1** what many screens share, Inbox, Home, Search, the sidebar, sheets and menus;
**2** the chat and all around the message field; **3** projects, our plugins and Settings.

Marks: **fine** seen and nothing to do · **fixed** · **left** with its reason · **open** not reached yet. The audit is done when nothing is open.
How bad: 1 disturbs, 2 is noticed, 3 a detail.

## Off in the same way on many screens

| What | Bad | Where | Rule | Mark |
| --- | --- | --- | --- | --- |
| A page's name had four looks: Automations and Tutor wrote it large at four different edges, Inbox and Plugins small beside a picture in a box, each at another height | 2 | Inbox, Plugins, Automations, Tutor | One name, one place | fixed: `studio/parts.module.css`, `automations`, `tutor`; held by `studio/test/pages.test.ts` |
| Four widths of a page's column on a desktop, so the name jumps from app to app | 2 | the same | the same | fixed: 640 of words everywhere |
| The words on a red button are dark in the dark scheme | 1 | every red button, an answer's too | Contrast | fixed once in `studio/parts.module.css`, held by the same test |
| "Decline", "Cancel" beside a solid button, and "Undo" and "Close" by themselves, are blue, as a link; on a desktop the first are larger than the button | 2 | requests, sheets, dialogs | Blue is links, focus and what is on | fixed: ink, and beside a button its height and type |
| The tab that is shown is told by a grey line alone, its words as light as the other's | 2 | Inbox, wherever Elanor's tabs are | One thing stands out | fixed: ink on ink's line |
| The edge of a small button in a row is cut off above, below and at its end | 3 | "Check now", Settings | | fixed |
| All sessions of the sidebar, also in its slim column, stand a row lower for up to 80 ms while a page loads, so a press opens the neighbour | 1 | every page of Coding on a desktop | Nothing jumps | fixed: `studio/ground.module.css`. Pi gives the sidebar the title bar's room until it has measured that it is free |
| What stands in a line of words or in the phone's bar answers a finger over 24 to 30 only | 2 | "without a project", "1 plugin changed" | 44 to press | fixed |
| A place's picture in Settings stands 8 in from the lists under it | 3 | Settings | Edges line up | fixed: on the lists' edge |

## The screens

| Screen | Part | Mark |
| --- | --- | --- |
| Home: message box, Needs you, Working, Earlier, none at all, its menus | 1 | fixed, see below |
| Desktop bar: the apps, Inbox, Settings, the name, "Needs you", "1 plugin changed" | 1 | fixed, see below |
| Phone's foot and the person's menu | 1 | fixed, see below |
| Sidebar: rows, folds, "…", Pinned, Archive, the layers switch; the phone's drawer; the slim column | 1 | fixed, see below |
| Inbox: waiting, history, empty, one opened, "…" | 1 | fixed, see below |
| Search: nothing, hits, none, the "…" of a hit | 1 | fine, but for what is below |
| Sheets, menus and dialogs in general | 1 | fine, but for what is below |
| A session: nothing said, working, long answer, question, failed, card, picture, drawn answer, replies, quiet lines, steps, text selected | 2 | open |
| Under the message box: model, Worktree, where, context, cost, attach, checks' mark | 2 | open |
| Views of a session: Files, a file, Terminals, Changes, Session info, Checks, Tour, New…; split, resized, closed | 2 | open |
| Document and board | 2 | open |
| New session | 2 | open |
| Next's arrow | 2 | open |
| A project's home, its conversation, pieces in every state, their sheets, the gear | 3 | open |
| Worktrees with pull requests | 3 | open |
| Automations: none, some, the form, the sheet, one that failed | 3 | open |
| Tutor: topics, New topic, a topic, a lesson | 3 | open |
| Checks and Tour as they stand beside a chat | 3 | open |
| Settings of Global, a project and a session; People, Groups, links, Add access, New here, Private | 3 | open |
| Plugins: the list, a plugin, Add plugin, the last apply, one that failed; Models | 3 | open |
| Account: Profile, Preferences, Shortcuts, Sign in another device, Sign-ins | 3 | open |
| Signed out, first start, errors | 3 | open |

## The interactions

| Interaction | Part 1 | Part 2 | Part 3 |
| --- | --- | --- | --- |
| Press every control | fine, by the crawl from Home and Inbox; Sign out, Archive and Apply not pressed | open | open |
| Hover and Tab, one ring, Escape | fine | open | open |
| Right click | fine | open | open |
| Hold, swipe, drag | fine; a drag of a session by hand not reached | open | open |
| Scroll to both ends, also under a sheet | fine | open | open |
| Keyboard up | fine, imitated | open | open |
| Back, Forward, Reload in the middle | fine | open | open |
| Turned, narrow, while something moves, reduced motion | fixed: the bar's end | open | open |
| Two pages on one session; things arriving | fine: Inbox and Home follow | open | open |
| Safari's engine and Chrome's | both | open | open |

## Part 1: what was found

**Home and the phone's foot:**

| What | Bad | Mark |
| --- | --- | --- |
| The Inbox's count is white on coral, 2.9 to 1, and smaller than any other type | 2 | fixed: ink, 12 |
| The ring round the person's circle is square | 3 | fixed |

**The desktop's bar:**

| What | Bad | Mark |
| --- | --- | --- |
| In a turned phone (932) and a tablet (1024) its end is cut off: no Settings, no person, sometimes no Inbox | 1 | fixed: only the app in use says its name there; held at 768, 932, 1024 and 1180 |
| With "1 plugin changed" the person's name is "Tu…" at 1304 wide | 2 | fixed: Pi's cap of half the bar is lifted |

**The sidebar:**

| What | Bad | Mark |
| --- | --- | --- |
| Archive, or a project at its foot, unfolds under the edge: only a chevron turns | 2 | fixed: its rows come in sight (`studio/opened.ts`) |
| A long list fades to white over its foot, on the grey ground | 2 | fixed |
| A session whose question waits is asleep there, while Home has it awake | 3 | left: Pi's rows don't say it, and each would have to ask the Inbox. Its count in the bar says so |

**Not reached in part 1:** a real iPhone, Firefox, larger text, a second person, a bad connection, and Home with nothing in it at all, which is Pi's own.

**In the tests:** every wait for something to be gone in Tasks, Replies, Queue, Tour and Automations let through at once
(`!document… !== null`). Fixed; all of them pass now that they wait, so none hid a flaw.

**Sheets, menus and Search:** pressed, opened and closed by finger, Escape and Back, in light and dark, at 420 and 1304: fine but for what is above.
A sheet of the Inbox is closed after a reload (3, left: Pi keeps which one was open on the page alone).

**Inbox**, all in `studio/inbox.module.css` over Pi's own list, held by `studio/test/pages.test.ts`:

| What | Bad | Mark |
| --- | --- | --- |
| The list lies in a grey box that begins left of the tabs and the name; each row has a line under it | 1 | fixed: no box, no lines, all on one edge |
| The time stands elsewhere in a row with "…" than in one without | 2 | fixed: one column |
| "You answered" is a pill, though nothing is to be done | 2 | fixed: words in the line, "Admin for an agent · You answered" |
| A picture and "Requests from your agents" say what is plain | 2 | fixed: gone |
| "Waiting for me" has a blue count, the bar's is coral | 2 | fixed: a quiet count; the bar's calls |
| Previous and Next stand over a single request, both off | 3 | fixed: there from two on |
| "Open in session" larger than the words it stands among | 3 | fixed |
| "All caught up" stands in the middle, the other apps' empty pages begin at the name's edge | 3 | fixed |
| What waits goes down by 9 as the first one is answered and the lists get their names | 3 | fixed |
| An opened past one ends in a pill, "You already answered" | 3 | left: it says why there is no button |
| A session whose question waits lies asleep under Earlier on Home | 2 | fixed: under "Needs you", awake, with what it asks (`studio/globals.ts`) |

## What only Pi could fix

- **Two past requests that read the same.** Pi's Inbox names the session that asked only while it can still be seen: gone or closed to the
  person, the project's name stands there. What it was asked for ("why") is on a row only while it waits; after that it is one press away.
