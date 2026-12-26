# Notify

Tells your phone when something needs you or is done, so you never have to check in. A press opens the place.

- **What it tells:** a question or an approval, a session that stopped and can't go on, an answer you wait for, and what a
  project's conversation says of its pieces. Never a wake-up, another agent's message, a piece's own session or progress.
- **Never while you look at it**, on any of your devices. What you have seen elsewhere goes from the phone (see below).
- **Several within a short while are one:** "3 finished". Those that need you are kept apart from those that are done, so no
  question hides among them. A session that asks again replaces its own.
- **What it says** is the session's name and one plain line of it, without what looks like a password or a key. Or only
  "Something needs you", if you like that better.

Turn it on where Pi offers it, once, after something came while you were away; or under your settings, **Preferences,
Notifications**. There are also: only what needs you, quiet hours (what came then is told as they end), and what the lock
screen says. A session's or a project's own menu in the sidebar has **Mute notifications**.

## On a phone

| | |
| --- | --- |
| iPhone (Safari) | Only an app on the Home Screen may notify. Pi shows the way: copy the sign-in link, add Pi to the Home Screen, open it there, paste the link. |
| Android (Chrome) | Turn on, and allow. |
| Both | Needs an https address. The first notification comes at once and says that it works. |

What you have seen elsewhere is taken away on Android by a word from Pi. An iPhone allows no word without a notification, so
there it goes with the next one, or once you open Pi.

## How it works

It is Web Push: free, and no account with anyone. The browser's maker (Apple, Google, Mozilla) carries each message, encrypted
for that one browser, so it reads neither words nor names. Pi signs with a key of its own.

It builds on what Pi has and adds only what was missing:

| Pi's own | What for |
| --- | --- |
| A session's state and your read mark, its Inbox | What waits for you: read as you, so only what you may see is told |
| Preferences | The settings |
| Marks, the menu of a sidebar's row | Mute |
| Secrets | The private half of the key, under the thing "Notification keys" |
| Sign-ins | A device hears of nothing once it is signed out |
| Manifest, icon, service worker (`/sw.js`) | Untouched. Notifications have a small worker of their own, for `/x/tung.notify/` alone |

| File | |
| --- | --- |
| `watch.ts`, `rules.ts` | What waits for a person, and what is told of it, when and as what |
| `worker.ts` | What a session answered last, and whom: read in the session, as only it knows |
| `words.ts` | An answer as one line, without secrets |
| `push.ts`, `deliver.ts`, `keys.ts` | Encrypts and signs (RFC 8291, 8292), sends, forgets devices that are gone |
| `service.ts` | The service worker: shows, takes away, follows a press |
| `here.tsx`, `browser.ts`, `turned.ts` | The page: says what is in front of you, keeps the browser subscribed |
| `offer.tsx`, `steps.tsx`, `settings.tsx`, `mute.tsx` | What there is to see |
| `sign-in-here.ts` | A field for the sign-in link on Pi's signed-out page, in an app on the Home Screen, which has no address bar |

## What it doesn't do

- Answer from the lock screen, make a sound of its own, or count on the icon.
- Tell guests who are let in on a project or a session, but not on Pi itself. The switch in Preferences says so to them.
- Know that you left: a page open and in front on a session counts as you looking at it.
- Speak other languages than English on the lock screen.

## For other plugins

A plugin that writes to a session may say, in its own code, what the agent's answer means for the person. While this plugin is
off that waits unread. By a copy of `Origins` (`contract.worker.ts`, a session's worker), contribute for each entry kind you
write `{ kind, of(data) }`, whose answer is:

- `waits`: the person waits for the answer, so they are told of it once they have been in that session.
- `asks`: it has a question for them, so it is told as something that needs them.
- `fails`: a failure of the session over it is told by nobody else.

Of a plugin's words without this, no answer is told but a failure is. What a person says and what agents say to each other
needs no word.

## Develop

The lock screen has the session's name and one plain sentence, never a plugin's name or "New message from". The iPhone's steps are
rows with a number for the icon, so words stand under the title's; the one button is what has to be pressed here (`steps.tsx`).

`npm run format`, `npm run check` and `npm test` here. The tests send to a push service on this machine
(`TUNG_NOTIFY_PUSH` names one); what a windowless browser hasn't, the permission and the lock screen, is stood in for
(`test/device.ts`). `NOTIFY_SHOTS=<folder>` keeps pictures, `NOTIFY_BESIDE=studio,replies` runs it with other plugins on.
