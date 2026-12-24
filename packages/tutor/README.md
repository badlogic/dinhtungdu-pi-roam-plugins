# Tutor

A Socratic tutor: topics split into skills, a diagnostic, one question at a time with graded answers, mastery worked out from the evidence, and spaced review.

Open **Tutor** at the top of the Coding app's sidebar and press **Set up Tutor** once. It makes a private workspace for
your topics and study sessions; from then on that workspace's row in the sidebar opens the app.

Add a topic and press **Begin**: the lesson opens in the app, the chat with the skill map beside it (behind **Skills** on
a phone), and the tutor asks its first question. **Continue** opens the same lesson for six hours after your last answer,
then starts a new one that picks up from the recorded state. **Topics** goes back.

Lessons are ordinary sessions, so Coding's sidebar lists them under Tutor too; picked there, they open in Coding.

Home shows a Tutor tile beside Coding while Pi's tour (the `pi.onboarding` plugin, Show me around) is off: Home has room for
one tile there, and the tour's comes first.

New sessions need a default model (Settings).

## How levels work

The agent grades each answer; the plugin works out everything else (`rules.ts`), so levels can't simply be handed out.

- Levels run from 0 (unaware) to 5 (could teach it). The target is 4, or 5 for full mastery.
- The diagnostic places a skill at level 3 at most.
- A level takes two correct answers to questions above it, at least one without help. Level 4 takes two without help;
  level 5 also an edge case and an explanation. A wrong answer starts the count again.
- From level 3, a skill comes back for review after 1, 3, 7, 16, 35, then 90 days. A failed review lowers the level.
- A topic is mastered once every skill passes the final assessment and one problem combining several skills is solved.

A topic keeps its 200 latest answers.

## Changing how it teaches

The workspace has an instructions thing, "How to tutor", which its sessions read. Edit it as you like. Updating the
plugin doesn't change the copy in a workspace you already have.

## Credits

Based on Jane Street's [socratic-tutor skill](https://github.com/janestreet/agent_skills/tree/master/socratic-tutor)
(MIT, see `THIRD_PARTY.md`).

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check`, `npm test` and
`npm run test:page`.
