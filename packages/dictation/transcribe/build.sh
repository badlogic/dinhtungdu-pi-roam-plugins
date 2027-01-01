#!/bin/sh
# Builds dictation's speech-to-text server into the plugin's bin/pi-transcribe, which Git leaves out: transcribe.blood
# (MIT, by the transcribe.blood authors), at the commit below, with our small server (main.blood) as one more member of
# its workspace. It needs Blood (https://github.com/anomalyco/blood), which installs the compiler transcribe.blood pins
# by itself, Git and Apple's command line tools, and takes a few minutes. Pi takes the new one at the next start of it.
set -eu
COMMIT=7a130e2c8c95f652935ac4838e0daf13c18eb59a
here=$(cd "$(dirname "$0")" && pwd)
src=${XDG_CACHE_HOME:-$HOME/.cache}/pi-dictation/transcribe.blood
PATH="$HOME/.blood/bin:$PATH"
[ -d "$src/.git" ] || git clone -q https://github.com/chocochu/transcribe.blood "$src"
cd "$src"
git cat-file -e "$COMMIT^{commit}" 2>/dev/null || git fetch -q origin
git checkout -q --force "$COMMIT"
rm -rf dictation && mkdir dictation && cp "$here/main.blood" "$here/package.blood" dictation/
sed -i.orig 's#"native/engine", "native/cli"#"native/engine", "native/cli", "dictation"#' workspace.blood
# Dictation asks for clean transcripts, without "um" and words begun twice; transcribe.blood takes the model's default.
sed -i.orig 's#let style = read_text(m, "\$prompt.default_transcript_style")?#let style = "clean"#' native/weights/cohere.blood
grep -q '"dictation"' workspace.blood && grep -q 'let style = "clean"' native/weights/cohere.blood
blood pkg fetch
mkdir -p "$here/../bin"
blood --frozen build pidictation.main --release -o "$here/../bin/pi-transcribe.new"
mv "$here/../bin/pi-transcribe.new" "$here/../bin/pi-transcribe"
echo "Built packages/dictation/bin/pi-transcribe"
