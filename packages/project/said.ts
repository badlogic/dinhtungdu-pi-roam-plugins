// What the sessions are told: a task's own, the lead's, and what comes back to the lead.
import type { Task } from "./contract.ts";

const FINISH = "tools.tung__project__tasks__finish({ note })";
const NEED = "tools.tung__project__tasks__need({ question })";

/** A task's first message. `copy`: it works in a copy of the project of its own. */
export const begun = (
	{ title, brief }: Task,
	{ list, copy, lands }: { readonly list: string; readonly copy: boolean; readonly lands: boolean },
): string => `${brief === title ? title : `${title}\n\n${brief}`}

---
This is one task of the list "${list}". You do it on your own: nobody is reading along, and other sessions do the other \
tasks at the same time. Do this task only.

- Finish it properly: check that it works, the way the project's own instructions say.
- ${copy ? "Commit your work on this session's branch. Don't push it yourself." : "Commit your work if the folder is a repository."}
- When it is done, call \`${FINISH}\` in a script. \`note\`: in one to three plain sentences, what is there now and \
what you could not check.${copy && lands ? " It also puts your commits on the main branch. If that hits a conflict, it tells you what to do." : ""}
- Only if you can't go on without a decision, call \`${NEED}\` with one clear question and end your turn. For \
anything smaller, decide yourself and say so in the note.
- Your turn ends the work: don't end it before one of the two.`;

export const NUDGE = `Your turn ended, but the task is still open. If it is done, call \`${FINISH}\`. If you need a decision, \
call \`${NEED}\`. Otherwise go on with it.`;

/** What a session does about a conflict met while its work was put on the main branch. */
export const conflicted = (files: readonly string[]): string =>
	`Not on the main branch yet: it has changes to the same lines in ${files.join(", ")}. Nothing was changed. Run \`git fetch\` \
and rebase your branch onto the newest main branch (origin's, if there is one), keep what both sides meant to do, check \
that it still works, commit, and call \`${FINISH}\` again.`;

/** The lead's first message, for `wish`. */
export const planned = (wish: string, list: string): string => `${wish}

---
You lead this. Plan it with the person here, then put the work on the task list (tasks: ${list}) with the \
\`tung__project__tasks\` tools. Read their instructions first: \`api("tung__project__tasks")\`. Look at the project before you \
split it up. Show the person the tasks in a few words and start the list once they agree. Don't do the tasks yourself.`;

/** Told to the lead when a task needs something. */
export const needed = ({ id, title, note, session }: Task): string =>
	`Task ${id}, "${title}", needs a decision:\n\n${note}\n\nIf you know the answer from what the person told you, give it with \
\`answer\`. If not, ask them. Its session: ${session}.`;

/** Told to the lead when nothing goes on by itself any more. */
export const rested = (tasks: readonly Task[]): string => {
	const lines = tasks.map(
		({ id, title, state, note }) => `- ${id}. ${title}: ${state}${note === "" ? "" : `. ${note}`}`,
	);
	return `The list has come to rest: nothing is being worked on now.\n\n${lines.join("\n")}\n\nTell the person what is \
there now and what is left, in a few words. Check what matters before you call it done.`;
};
