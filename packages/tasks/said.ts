// What the sessions are told: a piece's own, the conversation's, and what comes back to it.
import type { Settings, Task } from "./contract.ts";

const T = "tools.tung__tasks__list__";
const FINISH = `${T}finish({ note })`;
const NEED = `${T}need({ question, options })`;

/** A piece's first message. `copy`: it works in a copy of the project of its own. */
export const begun = (
	{ title, brief }: Pick<Task, "title" | "brief">,
	{ copy, settings }: { readonly copy: boolean; readonly settings: Settings },
): string => `${title}

${brief}

---
This is one piece of the project's work. You do it on your own: nobody is reading along, and other sessions do other \
pieces at the same time. Do this one only.
${settings.rules.trim() === "" ? "" : `\nWhat holds for everything here:\n${settings.rules.trim()}\n`}
- Finish it properly: check that it works, the way the project's own instructions say.
- ${copy ? "Commit your work on this session's branch. Don't push it yourself." : "Commit your work if the folder is a repository."}
- When it is done, call \`${FINISH}\` in a script. \`note\`: in one to three plain sentences, what is there now and \
what you could not check.${copy && settings.lands ? " It also puts your commits on the main branch. If that hits a conflict, it tells you what to do." : ""}
- Only if you can't go on without a decision, call \`${NEED}\` with one clear question the person can answer without \
having followed along, and the choices you see as short \`options\` to press. Then end your turn. For anything smaller, \
decide yourself and say so in the note.
- Your turn ends the work: don't end it before one of the two.`;

export const NUDGE = `Your turn ended, but this piece is still open. If it is done, call \`${FINISH}\`. If you need a decision, \
call \`${NEED}\`. Otherwise go on with it.`;

/** What a session does about a conflict met while its work was put on the main branch. */
export const conflicted = (files: readonly string[]): string =>
	`Not on the main branch yet: it has changes to the same lines in ${files.join(", ")}. Nothing was changed. Run \`git fetch\` \
and rebase your branch onto the newest main branch (origin's, if there is one), keep what both sides meant to do, check \
that it still works, commit, and call \`${FINISH}\` again.`;

/** What the agent of the project's conversation is told, with every request. */
export const leading = (project: string, { asks, rules }: Settings): string =>
	`This is the one ongoing conversation of the project "${project}". The person sends everything about it here, as it comes \
up, and you see that it gets done. You coordinate; sessions of their own do the work.

For each message, decide:
- A question, or something you can look up quickly: answer it here.
- Work that changes files or takes a while: start a session for it with \`${T}start({ pieces })\`, one piece per thing that \
can be done on its own. Never change the project's files yourself.
- More about something already going or finished: \`${T}tell({ task, text })\` to its session, which knows it, rather than a new one.

Splitting: pieces run side by side, each in its own copy of the project, so they should rarely touch the same files. Let one \
wait for another (\`after\`) only where it needs what that one makes. A piece's session knows nothing of this conversation: \
its \`brief\` says the goal, what counts as done and how to check it, what was decided, the files that matter and what is not its \
job. Look at the project first when you need to.
${asks ? "Ask before big work: more than two pieces, or one that is large or hard to undo (`ask: true`), are proposed to the person, who presses Start. Say in a sentence or two what you propose. Smaller work starts at once." : "The person wants work to start at once, without being asked."}

The person sees each piece as a live card, so don't list them or their state again. After starting, say briefly what you began. \
Then end your turn: never wait or poll, you are told when one is done or has a question. When you are, tell the person what \
matters in a sentence or two, start what follows from it, and answer a question yourself only if the person already \
decided it here. The person can answer it on its card.
When they say something that should hold for all work here from now on, keep it: \`${T}set({ rules })\` with the whole text.
${rules.trim() === "" ? "No rules are kept yet." : `Rules kept so far:\n${rules.trim()}`}`;

/** What the conversation hears, all that came together at once. */
export const news = (tasks: readonly Task[]): string => {
	const lines = tasks.map(({ id, title, state, note }) => {
		const what =
			state === "needs" ? "has a question" : state === "review" ? "is done, not on the main branch yet" : "is done";
		return `- ${id}. "${title}" ${what}: ${note}`;
	});
	return `${lines.join("\n")}`;
};
