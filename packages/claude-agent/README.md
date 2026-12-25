# Claude Agent SDK

Claude as a model provider in Pi through Anthropic's [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview):
the Claude Code on this machine answers, with its own sign-in, while Pi carries out the tools.

It stands beside Pi's own Anthropic provider. Nothing switches by itself.

## Use it

1. Have Claude Code signed in: `claude auth login` in a terminal on the machine Pi runs on. With your Claude plan, or with
   `--console` for an API key. Where you use Claude Code already, there is nothing to do.
2. In Pi: **+ New → Model provider → Claude Agent SDK → Make**. When Claude Code isn't signed in, the sheet shows the
   command and follows by itself once you ran it.
3. Its models are in Pi's model picker, under **Claude Agent SDK**. For every new session: Pi's Session defaults.

A token of `claude setup-token` in `CLAUDE_CODE_OAUTH_TOKEN`, or an `ANTHROPIC_API_KEY`, works too, where Pi was started with
it: Claude Code reads it itself. A key helper (`apiKeyHelper`) in Claude Code's settings doesn't, as those settings are left out.

**Going over from Pi's Anthropic provider:** make this one, choose it in Session defaults, and give the sessions that go on
one of its models. Only then remove the old one: a session still set to it gets no answer until it has another model.

## How it works

Pi has a loop of its own: it asks a model, carries out the tools it calls, and asks again. Claude Code has one too. Here one
Claude Code runs for each conversation, and Pi's loop is the one in charge:

- Pi's prompt is the system prompt. All of Claude Code's own tools, settings files, hooks, memory, skills and MCP servers are off.
- Pi's tools are offered to it by a tool server in Pi's process that carries nothing out. When Claude calls one, or several,
  the step ends for Pi, which carries them out under its own permissions. The calls wait in Claude Code until Pi comes back
  with the results. So a run of many steps is one conversation to Claude, with its prompt cache.
- After five minutes without work it is ended; at most six run for a session. It goes on from Claude Code's own session file,
  with what Claude has in its cache. The same after a restart of Pi or a Stop.
- Where Claude Code doesn't have the conversation as Pi has it (compacted, edited, begun with another model), it is written
  down as a session file for it once. That request is read anew by Claude, without the cache.
- A Stop ends the program at once. A program never outlives Pi: a small shell notices when the process that started it is gone.

It is built on Pi's own model provider interface: its kind, `ModelProviderCode`, `ModelDefinitions`, the picker, Session
defaults, Settings' models list and `+ New`. The models, their context sizes and prices are
those that came with Pi, and over them pi.dev's newer list of Claude's, every four hours, as Pi's own provider has it.
Opus 4.6 and Sonnet 4.6 have 200,000 tokens here: more of it is an extra charge on some plans.

## Compared with Pi's own provider

Measured on 25 December 2026 with Claude Haiku 4.5, thinking off, on one Mac:

| Ten steps with one tool call each | This provider | Pi's own |
| --- | --- | --- |
| A step, tool and all | 1.73 s | 1.63 s |
| Tokens told besides Pi's own | about 350 once, 2 or 3 a step | none |
| Cache, 15,000 tokens of prompt | 15,074 written at the first step, then all read, about 880 written a step | not measured on the plan |

Pi's own marks the cache at the same places (compared request by request at a stand-in for Anthropic's server). A Claude Code
takes about 160 MB of memory while it runs, and starting one takes a quarter to half a second. On a plan Claude Code keeps the
cache for an hour, which Anthropic's list price puts higher than five minutes.

**Costs** shown in Pi are Anthropic's list prices. A plan isn't billed for them; they count towards its limits.
A limit that is reached is said in the chat, with when it ends.

## What the terms say

As read on 25 December 2026 in Anthropic's [legal and compliance page](https://code.claude.com/docs/en/legal-and-compliance)
and [the SDK's overview](https://code.claude.com/docs/en/agent-sdk/overview):

- A person may sign in to the unmodified Claude Code with their own subscription.
- Developers may not offer claude.ai sign-in or its limits in their own product, nor send requests with a plan's sign-in on
  behalf of others, nor collect, store or pass on such a sign-in. Products are to use API keys.
- "Advertised usage limits … assume ordinary, individual usage of Claude Code and the Agent SDK."

So this plugin is for your own use on your own machine:

- It runs the `claude` program as Anthropic ships it, and asks it only whether it is signed in. It never signs anyone in, and
  never reads, stores or passes on a sign-in.
- Only an owner of the Pi can add it, and it answers only in sessions where nobody but an owner can write.

This is our reading, not Anthropic's word: they haven't cleared this plugin, and the terms can change. Don't offer it to others.

## What it doesn't do

- Work with the sessions you share: invite someone who can write, and it says so instead of answering.
- Keep Claude Code from adding a few notes of its own: its folder, the system and the date, and where it saved a picture. Pi's
  prompt says that the folder isn't where the tools work.
- Warm the prompt cache, or let you choose how long it is kept: Claude Code sees to that.
- Go on with a cached conversation after the thinking level, the model or the prompt changed: Claude reads it anew.
- Read your Claude Code settings, or show your plan's usage.
- Run on Windows.

Claude Code keeps the conversations in `~/.claude/projects/`, in folders ending in `not-where-your-tools-work`, as it does
yours. This plugin removes those it doesn't need any more, and all of them a week after their last use. What it notes itself, in
`~/.cache/pi-claude-agent`, has no words in it.

## Install

It has a dependency of its own, pinned: `@anthropic-ai/claude-agent-sdk` 0.3.358, some 340 MB with the Claude Code it brings
(used by the tests). Run `npm install --ignore-scripts` at the top of the repository first. Pi doesn't need a restart for a new
plugin; a later change of its `package.json` does need one.

The SDK is Anthropic's, under their [commercial terms](https://www.anthropic.com/legal/commercial-terms); nothing of it is copied
here. How others put Claude Code behind Pi was read before ([`pi-claude-bridge`](https://www.npmjs.com/package/pi-claude-bridge),
MIT); no code is taken from it.

## Tests

They run the real Claude Code of the SDK against a stand-in for Anthropic's server on this machine, with a made-up key: no
sign-in is used. `CLAUDE_AGENT_REAL=1` also runs `test/real.test.ts`, with your sign-in and some thirty requests of the smallest model.
`CLAUDE_AGENT_SHOTS=<folder>` keeps screenshots of the browser test, `CLAUDE_AGENT_BESIDE=studio` runs it with Studio on.
