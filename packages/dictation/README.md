# Dictation

A microphone beside Send, in every message box. Press it and speak; the row it stands in shows how loud and how long it
hears you. The press where Send was writes your words into the message, at the cursor, for you to look over and send. The
cross at the other end drops them, with Undo beside the microphone for a few seconds.

- **It writes down on the machine Pi runs on**, with [whisper.cpp](https://github.com/ggml-org/whisper.cpp): nothing you say
  goes to anyone else, and it costs nothing. Any language Whisper knows, found out from what you say.
- **It goes on while you are elsewhere**, on a locked phone or in another app, as far as the phone lets a web page: see below.
- **Nothing is lost.** Every three seconds go to Pi by themselves, and are sent again until they arrive. Where the page was
  thrown away meanwhile, or you went elsewhere before the words were there, the message box says "Recorded 2:10" when you
  are back, beside Send, and a press on Add writes it down. What couldn't be written down waits there as well. The sound
  is deleted once its words are in the message, or after two days.
- **It says so when it doesn't hear you:** a muted microphone after four seconds, one the browser blocks or something else
  has, and at the first press what isn't installed where Pi runs.
- **A long one is written down while you speak**, so at its end only the last of it is waited for.

## On a phone

| | |
| --- | --- |
| iPhone (Safari) | Safari should keep a page's microphone on in the back, with its orange mark; not tried on a real one yet. A call or Siri takes it away: Pi says so, and goes on in the same recording once it is free and you look at the page. |
| Android (Chrome) | Chrome should keep recording, with a notification; not tried on a real one yet. |
| Both | The screen doesn't go dark by itself while you speak. The microphone needs an https address (or localhost). |

Going to another session in Pi turns the microphone off, so none is ever on unseen; what you said waits where you said it.

## Set up

The machine Pi runs on needs ffmpeg, whisper.cpp and two models, 550 MB together:

```sh
brew install ffmpeg whisper-cpp
mkdir -p ~/.cache/whisper.cpp && cd ~/.cache/whisper.cpp
curl -LO https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin
curl -LO https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin
```

`DICTATION_MODELS` names another folder for them, `DICTATION_FOLDER` where recordings lie meanwhile.

## How it works

| File | |
| --- | --- |
| `recorder.ts` | The microphone in the page, and its pieces on their way |
| `route.ts` | What page and server say to each other: plain requests, as a locked phone loses its connection to Pi |
| `recordings.ts` | The pieces on the disk, and when what is written down |
| `hearing.ts`, `sound.ts` | ffmpeg and whisper.cpp; where to cut a long recording |
| `dictate.tsx` | The button, and what waits in its place |
| `bar.tsx`, `wave.tsx` | The recording's row |

## What it doesn't do

Show words while you speak, send by itself, or keep a person's own vocabulary.

## Develop

`npm run format`, `npm run check` and `npm test` here. The browser test speaks into Chromium's pretended microphone and needs
macOS' `say` and the set-up above; without them it is skipped. `test/states.test.ts` pretends both. `DICTATION_SHOTS=<folder>` keeps pictures,
`DICTATION_BESIDE=studio,checks` runs it with other plugins on.
