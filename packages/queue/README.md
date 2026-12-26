# Queue

Lets a message wait until Pi is done, and lets you change what waits: Pi's own queue, with a hand on it.

- **Tap Send, or hold it.** A tap does what it does in Pi: while an agent works, the message goes into the work under way.
  Held for half a second it is queued instead, and waits until Pi is done; a ring fills round the arrow, with the word,
  and moving off before it is full does nothing. With no agent at work both send. Holding Stop stops nobody. Where a
  person took Pi's key for Queue away, a long press opens Pi's own menu, which has it. A finger's long press no longer
  opens that menu otherwise: to send to people, press the chat button; a right click has all of it.
- **What you queued waits over the message field**, a line each, and nothing stands there when nothing waits. A press opens
  one in the field, and Send puts it back in its place; Cancel or Escape leaves it as it was, and what stood in the field
  before is there again. Dragging its handle moves it, or "Move up" behind its dots; "Send now" gives it to Pi in the middle
  of the work, as a tap on Send would have; the cross takes it back, its words into the field if that is empty, else to be
  had for a moment. If Pi took it while you were at it, the line says so, nothing is sent, and your words stay in the field.
  When Pi fails, all of it is kept and one press sends it. Only your own are here: what other people and agents queued
  stands in the chat, as Pi has it.

**What it leaves to Pi:** the queue itself, the same on every device and over a reload or a restart. Stopping Pi yourself
gives what you queued back to the message field, all of it in one, to send or change from there. A widget's press that waits
stays in the chat, as it has no words to change. A message being changed isn't held back: Pi takes it as it was if it is done
first. On a project's own page, whose field writes to its conversation, what waits is a press away, in that conversation.

It has no settings and needs no other plugin. It stores one thing, on each device: which waiting message is being changed. With
it off, Pi's own rows for queued messages are in the chat again, and Pi's long press on Send.

## How it is made

| Part | How |
| --- | --- |
| Send, held | Any press can be held (`hold.ts`). Pi has no call to queue for a plugin, so the field gets the key of Pi's own Queue, whichever it is (`queue.ts`). Whether an agent works is told by a part in the composer's `attach` slot that attaches nothing, the one place in every composer of a session that takes no room (`in-composer.tsx`) |
| What waits | Read from the conversation as Pi's chat reads it, and taken back by Pi's own call. `waiting.tsx` draws it over the field, `waiting-field.ts` has Send mean the message being changed, `editing.ts` remembers which that is, and the chat's rows of the same messages take no room |
| Change, move, send now | Pi has no call for these, so the session's worker does them (`worker.ts`). `inbox.ts` alone writes Pi's inbox, each change in one commit: a message is there or taken, never lost or twice. `as-sent.ts` makes a changed message what Pi would have sent: Pi keeps that to itself, so `test/waiting.test.ts` holds it to the same message sent by Pi |
| The lines | 32 high and 44 on a phone, a sign over the field's first button and a cross over its last. More than four scroll and fade out. The one being changed is tinted blue, with Cancel at its end; the six dots to drag by are there only where there is something to change places with |
| The look | Elanor's tokens alone, so it is Pi's look by itself and Studio's beside it |

## For other plugins

Nothing is offered: what waits is Pi's, and read from Pi.

## Changing it

```sh
npm run format && npm run check
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<Chromium> npm test
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<Chromium> test/only.sh "on a phone"   # the tests with these words in their name
```

`QUEUE_BESIDE=studio,replies` runs the browser tests with other plugins on, `HOLD_SHOTS=<folder>` keeps pictures.
