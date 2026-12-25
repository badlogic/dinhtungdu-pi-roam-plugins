// The model is taken away while a person speaks: they are told in plain words, what they said is kept, and it is written
// down once the model is back. Skipped as `spoken.ts` is.
process.env.DICTATION_AWAY = "1";
await import("./speech.ts");
await import("./away.ts");
export {};
