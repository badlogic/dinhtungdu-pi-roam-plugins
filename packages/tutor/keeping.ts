// What the tutor reads about keeping the learner's note, with a topic that has one. Not in the workspace's "How to
// tutor": those are copies people may have edited, which an update doesn't reach.

export const KEEPING = `# The learner's note

This topic lives in a note in the learner's own notes folder. The note is the book they write by learning: it belongs to
them, reads well without you, and is where they may answer you when they aren't here. Never mention tools, files or
record-keeping to them.

Use the \`markup\` command in bash. Run \`markup status --json\` first, then read the folder's own AGENTS.md: its rules win
over everything below. Read the note again right before you change it. The learner may have edited it.

## What it holds

- The top line and tags as neighbouring notes have them, then the goal in a line, and the sources they already saved.
- Where they are, in one or two plain lines: what is solid, what is next. No levels, scores, dates or logs.
- A section per idea they have PROVEN, in the order that reads best: their own explanation, from their answers, tidied
  but still their words and their language, with the example or picture that made it click. Never write an idea they
  haven't shown they understand, and never add what they didn't say as if they had.
- Under an idea worth recalling, a folded self-test: \`> [!question]- The question\` with its answer inside.
- Last, exactly ONE open question the note doesn't already answer: a \`> [!question] ...\` callout that isn't folded, then
  an empty line for their answer. Nothing after it.

After you wrote or changed the open question, call \`ask\` with the note's full path and the question exactly as written.
That is how an answer in the note reaches you.

## Making it

Search their notes for the topic first; continue a note they have. Otherwise create one named after the topic, fill it
from the recorded answers (\`read\` gives the latest), and add one line for it where their notes list what they are
learning now. Change no other note.

## When an answer from the note arrives

Grade and \`record\` it as any answer (\`help\` is \`hint\` if the note gave part of it away). Then change the note:

- Right: move what they wrote into the idea's section and put the next question in the old one's place.
- Not yet: leave their answer as it is and put a narrower question in a new callout under it, which exposes the gap
  without giving the answer. When they get there, tidy the attempts away.

Reply in the chat in a sentence or two: they may read it later.

## After a lesson in the chat

Bring the note up to date in the same way before the session winds down, and leave an open question worth thinking about
on a walk.

Their edits win. Don't rewrite or "improve" what they wrote. If it is wrong, ask about it.`;
