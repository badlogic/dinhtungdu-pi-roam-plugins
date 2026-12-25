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
| A session: nothing said, working, long answer, question, failed, card, picture, drawn answer, replies, quiet lines, steps, text selected | 2 | fixed, see below |
| Under the message box: model, Worktree, where, context, cost, attach, checks' mark | 2 | fixed, see below |
| Views of a session: Files, a file, Terminals, Changes, Session info, Checks, Tour, New…; split, resized, closed | 2 | fixed, see below. Session info is not among the views offered |
| Document and board | 2 | fixed, see below |
| New session | 2 | fine |
| Next's arrow | 2 | fine; it was seen over a page that isn't available any more, where it points at nothing much (3, left) |
| A project's home, its conversation, pieces in every state, their sheets, the gear | 3 | fixed, see below |
| Worktrees with pull requests, its 31 states | 3 | fine; the amber words darker |
| Automations: none, some, the form, the sheet, one that failed | 3 | fixed, see below |
| Tutor: topics, New topic, a topic, a lesson | 3 | fixed, see below |
| Checks and Tour as they stand beside a chat | 3 | fine |
| Settings of Global, a project and a session; People, Groups, links, Add access, New here, Private | 3 | fixed, see below |
| Plugins: the list, a plugin, Add plugin, the last apply; Models, Claude Agent SDK | 3 | fixed, see below; one that failed to load not reached |
| Account: Profile, Preferences with Notify's, Shortcuts, Sign in another device, Sign-ins | 3 | fixed, see below |
| Signed out, first start, errors | 3 | fixed: "Not available"; signed out is Pi's alone, see the end; the first start not reached |

## The interactions

| Interaction | Part 1 | Part 2 | Part 3 |
| --- | --- | --- | --- |
| Press every control | fine, by the crawl from Home and Inbox; Sign out, Archive and Apply not pressed | fine, by the crawl of eleven screens, 249 steps on a phone and 445 on a desktop; Stop, Archive and Delete not pressed | fine, 409 controls by the crawl; Delete, Private, Create link and Sign out by hand on the rig; Apply not pressed |
| Hover and Tab, one ring, Escape | fine | fine, by the crawl | fine; a place's name in Settings gives no sign under the pointer that a press renames it (3, left: Pi's) |
| Right click | fine | fine: Send's menu | fine: a project's row, by the tests of Tasks |
| Hold, swipe, drag | fine; a drag of a session by hand not reached | fine: drawer, Send held, what waits dragged; a pane's tab by hand not reached | fine: a project's row held, by the tests of Tasks |
| Scroll to both ends, also under a sheet | fine | fixed: a chat with drawings opened in the middle | fine, at 360, 390 and 844 wide |
| Keyboard up | fine, imitated | fine, imitated: only the field stands over it, in both engines and on its side | fine for Tour's field, imitated; other fields in sheets not reached |
| Back, Forward, Reload in the middle | fine | fine: half a message is there after a reload | fine: Back closes each sheet and leaves its page |
| Turned, narrow, while something moves, reduced motion | fixed: the bar's end | fixed: the session's name on a phone's side; reduced motion not reached | fixed: the aurora in a turned phone |
| Two pages on one session; things arriving | fine: Inbox and Home follow | fine; an answer that is done no longer moves the chat | fine: pieces and runs arriving, by the tests; two pages not reached |
| Safari's engine and Chrome's | both | both | both |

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

## Part 2: the chat and the message field

Seen at 420 and 390 wide and at 1304, light and dark, in Safari's engine and Chrome's, with eleven sessions: long, drawn, failed, asking, at
work, never written in. Held by `studio/test/asks.test.ts`, `studio/test/around-field.test.ts` and `visuals/test/end.test.ts`.

**The chat:**

| What | Bad | Mark |
| --- | --- | --- |
| A chat with drawn answers opens in the middle: its blocks were nothing for a moment, and Pi took the list's jump for the reader's own | 1 | fixed: a block keeps its height until its drawing stands (`visuals/places.ts`) |
| A question or a request of Pi's is a grey box with "Question", "Waiting for an answer" and who may answer, while a project's decision beside it is an amber card with the question alone | 2 | fixed: one card for both (`studio/asks.module.css`) |
| Answered it stays a card, with "Declined" as a pill and "Declined by Tung" under it | 2 | fixed: one quiet line, as a decision's; Pi's card at the higher Detail levels |
| A failure is said twice, one red box under the other with the same reason, and in the dark the heaviest thing on the page | 2 | fixed: once, a tint in both schemes |
| Answers to choose from are 24 high to a finger | 2 | fixed: 44 |
| All of the chat goes up by 24 half a second after an answer, as Copy and Quote get their room (desktop) | 2 | fixed: the room is there from the first word |
| "Start of conversation" over every chat | 3 | fixed: gone |
| A figure or an idea without an icon has a dot in a box for one | 3 | fixed: none |
| Copy on code is 24 high to a finger in Steps and in a document | 3 | fixed: 44 |
| The answer to a question stands in its line and again as the person's message, with the question under it | 3 | left: the message is what the agent was told, and it is far from the line in a long chat |
| "Queued (steer)" under a message Pi takes at its next step | 3 | left: Pi's word, and rarely there for long |

**Around the field:**

| What | Bad | Mark |
| --- | --- | --- |
| On a desktop "6.4K/128K", "CH 99%" and the cost stand under every chat, a phone has a bar and the cost | 2 | fixed: the same on both; the figures and the cache are in what a press on the bar opens |
| What stands under the field answers a finger over 24 to 30 | 2 | fixed: 44, and not a pixel into the field |
| Rows of what opens over the field (models, "@", "/", Steer and Queue) are 32 to 34 high on a phone | 2 | fixed: 44 |
| A long folder's name runs out of its row in "Where it works" | 3 | fixed |
| Safari on his iPhone kept the bar over the keyboard (his picture of 14:05) | 1 | fixed before this audit, by `studio/keyboard.ts`; looked at again, imitated |

**Views, and what is around:**

| What | Bad | Mark |
| --- | --- | --- |
| On a phone's side the session is called "C…", with "1 plugin changed" nothing at all and "+" lies on its creature | 2 | fixed: the app in use and the changed plugin are their signs alone there |
| Files' box begins 8 left of everything else in its view | 2 | fixed: at the page's edge |
| A board on a phone has a margin round its sheet | 3 | fixed: it fills the page |
| "Not available" has its lock in the middle and its words at the left | 3 | fixed: both in the middle, by part 3 |
| Changes has two rows for a long file's name on a phone narrower than 400 | 3 | left: Pi's own |

**Not reached in part 2:** a real iPhone with its keyboard, its hold and its text selection; a microphone (Dictation's states were seen with a
pretended one); a chat between two people; a board drawn on; reduced motion; a view dragged to another place by hand.

## Part 3: what was found

Held by `studio/test/pages.test.ts`, `tasks/test/amber.test.ts` and `tasks/test/settings.browser.test.ts`.

**Settings, Plugins and the account:**

| What | Bad | Mark |
| --- | --- | --- |
| In a row with "…" what it is set to lies under the dots ("Model provider", then each one) | 1 | fixed: Studio had taken the room Pi keeps there |
| "Standard" is cut to "Standa…" at 390 while its explanation has room to spare | 2 | fixed: a value stands whole, the explanation goes round it |
| A plugin's page has what it is beside its name when it is short, at once under it when long, and the name a second time over its text | 2 | fixed: under the name, once. The first of it came with part 1 |
| "New here", "Add plugin", "Invite someone new by link" are blue, as links | 2 | fixed: ink, their sign grey |
| What is written in a field begins 4 before the words of the rows around it | 3 | fixed |
| Last apply, Sign in another device and a confirmation have lines on two edges; an invite's links stand left of all that is centred | 3 | fixed |
| The lists under People with access and in the account end 8 short of the others on a phone; headings there have twice the room over them | 3 | fixed |
| A thing's name, which a press renames, answers a finger over 22 | 3 | fixed |
| "Global" is said twice at the top of Global's Settings | 3 | left: the second is Pi's word for its kind |

**A project's home and conversation:**

| What | Bad | Mark |
| --- | --- | --- |
| A long text under "What holds for all work here" cuts Save in half in a window | 1 | fixed |
| Amber words on the amber ground are 4.1 to 1 in the light, in Automations and Worktrees too | 2 | fixed: 4.9 |
| "Waiting on you" here, "Needs you" on Home and in the bar | 2 | fixed: "Needs you" |
| The gear answers a finger over 24 | 2 | fixed |
| A browser's own triangle before "What it was told" and "Looked after the work" | 3 | fixed: the chevron of every other line |
| The card that asks to sign in has twice as much room over its words as under them | 3 | fixed |
| A turned phone has the aurora behind the model's name | 3 | fixed: none there, on New session neither |

**A session just begun:** a press on Send or on the field in the first half second of a conversation went nowhere, and on a phone no words could
be written then (2, fixed). It had nothing to do with a run's end: Studio's field on its way from the start to the conversation (`packages/studio/field.ts`)
lay over the real one and took what was meant for it; a run of no length ends in that same half second. A person could hit it, by a quick
second message. The real field now has every press and word from the moment it is there. With our plugins off, or any other of them on without
Studio, it never happened, nor in about 170 messages written around the end of a run.

**Pi's own, left:** what is typed on in the third of a second after a session is begun, before its conversation is drawn, goes nowhere. Begin one
from a project's start with all our plugins off, and go on typing a letter every 40 ms: the first may stay in the start's own draft, the next
five to seven are gone. Pi's `StartComposer` opens the new session as its message is handed over (`plugins/coding/start-composer.tsx`, `send`), its
field leaves with the focus, and the next takes the focus only once it is drawn (`plugins/transcript/composer.tsx`, `DraftRoot`).

**Tutor:**

| What | Bad | Mark |
| --- | --- | --- |
| Topics are boxes with a large wheel, a blue underlined name and a black button each | 1 | fixed: rows, how far you are and what is due in words, one main button on the page |
| The way back is blue over a line across the page; in Settings it is grey | 2 | fixed |
| A topic's name is smaller than any other page's | 2 | fixed |
| Lines between skills and between answers; nothing says that an answer unfolds | 3 | fixed: no lines, a chevron |

**Automations:** a field's name stood left of its words (3, fixed).

**Inbox, seen since:** a project's name beside a long session's was cut to "· st…" (2, fixed: whole or not at all).

**Fine as they are:** Checks and Tour in all states, the 31 states of a pull request, Notify's offer, steps and settings, Claude Agent SDK signed in and
out, Files, a file, Changes, Terminals, a board.

**Not reached in part 3:** a real iPhone, a second person's Viewer and Editor screens but for a project's home, a machine over SSH, a plugin that fails to
load, the first start of an empty Pi, Session info (it isn't among the views offered), Radius signed in, larger text.

## What only Pi could fix

- **Signed out** is a small title in the corner of an empty page: Studio isn't there before someone is signed in.
- **Changes on a phone** scrolls a long line sideways, and cuts a file's folder to "s…" beside its marks.
- **The model picker** says a provider's name over its models and again beside each.
- **Two past requests that read the same.** Pi's Inbox names the session that asked only while it can still be seen: gone or closed to the
  person, the project's name stands there. What it was asked for ("why") is on a row only while it waits; after that it is one press away.
