# Dictation

A microphone beside Send, in every message box. Press it and speak; the row it stands in shows how loud and how long it
hears you. The press where Send was writes your words into the message, at the cursor, for you to look over and send. The
cross at the other end drops them, with Undo beside the microphone for a few seconds.

- **It writes down on the machine Pi runs on**, with [Cohere Transcribe 2](https://cohere.com/blog/transcribe-2), an open
  model run by [llama.cpp](https://github.com/ggml-org/llama.cpp): nothing you say goes to anyone else, and it costs nothing.
  It knows English, Vietnamese, French, German, Italian, Spanish, Portuguese, Greek, Dutch, Polish, Chinese, Japanese, Korean
  and Arabic, finds out which it is, and you may change between them as you speak. "Um" and the like are left out.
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

The machine Pi runs on needs ffmpeg, llama.cpp 1.2 or newer and the model, 2.3 GB:

```sh
brew install ffmpeg llama.cpp
mkdir -p ~/.cache/cohere-transcribe && cd ~/.cache/cohere-transcribe
curl -LO https://huggingface.co/ggml-org/cohere-transcribe-2.0-GGUF/resolve/main/cohere-transcribe-2.0-Q8_0.gguf
curl -LO https://huggingface.co/ggml-org/cohere-transcribe-2.0-GGUF/resolve/main/mmproj-cohere-transcribe-2.0-Q8_0.gguf
```

A machine with little memory takes the small model instead, 0.5 GB: the same two files with `2.0-nano` in place of `2.0`, there
and in the address. Where both are there, the large one is used. `DICTATION_MODELS` names another folder for them,
`DICTATION_FOLDER` where recordings lie meanwhile.

The model is in memory from the first seconds you speak until five minutes after the last. llama.cpp's server stays, with some
60 MB, until the machine is started anew; it listens on a file in the temporary folder, not on the network.

## Which model, and why

Tried on an M1 with 16 GB that was busy with other work, on 98 recordings: public ones of people reading (FLEURS) and of
Vietnamese doctors who mix in foreign words (ViMedCSS), some made quiet or noisy, and macOS' voices. Words wrong of a hundred:

| | Transcribe 2 | Transcribe 2 nano | Whisper large-v3-turbo, before |
| --- | --- | --- | --- |
| English | 3.3 | 5.6 | 6.7 |
| English, very quiet | 7.7 | 18.6 | 75.0 |
| English, noisy | 3.8 | 5.1 | 5.8 |
| Vietnamese | 1.7 | 4.3 | 8.2 |
| Vietnamese, very quiet | 0.9 | 3.6 | 48.0 |
| Vietnamese, noisy | 0.9 | 3.6 | 6.7 |
| Vietnamese with foreign words | 8.8 | 11.1 | 21.7 |
| A sentence is there after | 0.7 to 2 s, 2.5 s on a very busy Mac | 0.3 to 0.7 s | 5 to 15 s |
| Memory while in use | 2.2 GB | 0.5 GB | not measured |

Whisper was started for each recording, the others stay loaded; loading takes about 5 seconds, while you speak.

- **Silence and noise** (hiss, hum, clicks, tones) gave no words from the large model, so nothing listens for a voice before it.
- **A change of language** between two sentences made both sizes leave out one of them, unnoticed: 27 words of a hundred. So
  a recording with fewer words than its speech has time for is heard again in halves, cut at a breath: 4 to 5 of a hundred.

## How it works

| File | |
| --- | --- |
| `recorder.ts` | The microphone in the page, and its pieces on their way |
| `route.ts` | What page and server say to each other: plain requests, as a locked phone loses its connection to Pi |
| `recordings.ts` | The pieces on the disk, and when what is written down |
| `hearing.ts`, `sound.ts` | ffmpeg and the model, and whether words are missing; where to cut |
| `model.ts` | llama.cpp's server: started, found again, started anew where it broke |
| `dictate.tsx` | The button, and what waits in its place |
| `bar.tsx`, `wave.tsx` | The recording's row |

## What it doesn't do

Show words while you speak, send by itself, or keep a person's own vocabulary: names of files and tools come out as they
sound ("work tree", "package JSON"). A few words in another language beside a long sentence may still be left out, and
Vietnamese sometimes comes without commas and full stops.

## Develop

`npm run format`, `npm run check` and `npm test` here. The browser test speaks into Chromium's pretended microphone and needs
macOS' `say` and the set-up above; without them it is skipped. `test/states.test.ts` pretends both. `DICTATION_SHOTS=<folder>` keeps pictures,
`DICTATION_BESIDE=studio,checks` runs it with other plugins on.
