// Run: node test/voice.test.js   (no dependencies)
const assert = require("assert");
const V = require("../public/voice.js");

const SR = 48000, N = 2048;
// voiced, speech-like frame: fundamental + harmonics, slight noise
function frame(f0, amp, phase0 = 0) {
  const b = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / SR + phase0;
    b[i] = amp * (0.6 * Math.sin(2 * Math.PI * f0 * t) + 0.3 * Math.sin(4 * Math.PI * f0 * t) + 0.15 * Math.sin(6 * Math.PI * f0 * t)) + (Math.random() - 0.5) * amp * 0.02;
  }
  return b;
}
function record(f0fn, ampfn, seconds = 2, fps = 60) {
  const frames = [];
  for (let k = 0; k < seconds * fps; k++) {
    const t = k / fps, f0 = f0fn(t), amp = ampfn(t);
    const fr = amp > 0 ? V.analyseFrame(frame(f0, amp, t), SR) : { rms: 0.001, f0: 0, clarity: 0 };
    fr.t = t; frames.push(fr);
  }
  return frames;
}
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log("ok -", name); };

ok("pitch accuracy within 2% for 90-700 Hz", () => {
  for (const f of [90, 150, 220, 280, 350, 450, 600, 700]) {
    const p = V.analyseFrame(frame(f, 0.2), SR);
    assert(Math.abs(p.f0 - f) / f < 0.02, `f=${f} got ${p.f0}`);
    assert(p.clarity > 0.8);
  }
});
ok("silence and noise give no pitch", () => {
  assert.strictEqual(V.analyseFrame(new Float32Array(N), SR).f0, 0);
  const noise = new Float32Array(N).map(() => (Math.random() - 0.5) * 0.3);
  const p = V.analyseFrame(noise, SR);
  assert(p.f0 === 0 || p.clarity < 0.75, "noise should be unvoiced");
});
const speaking = t => (t > 0.3 && t < 1.8 ? 0.15 : 0);   // pre-roll silence then speech
ok("monotone voice is flat (low range)", () => {
  const m = V.analyse(record(() => 260, speaking));
  assert(m.ok); assert(m.rangeSt < 1.5, "range " + m.rangeSt); assert.strictEqual(m.endMove, "flat");
});
ok("lively voice has a wide range", () => {
  const m = V.analyse(record(t => 260 * Math.pow(2, (5 * Math.sin(t * 7)) / 12), speaking));
  assert(m.ok); assert(m.rangeSt > 6, "range " + m.rangeSt);
});
ok("rising question ending detected", () => {
  const m = V.analyse(record(t => t < 1.4 ? 250 : 250 * Math.pow(2, ((t - 1.4) * 15) / 12), speaking));
  assert.strictEqual(m.endMove, "up", JSON.stringify({ e: m.endDelta }));
});
ok("falling statement ending detected", () => {
  const m = V.analyse(record(t => t < 1.4 ? 300 : 300 * Math.pow(2, (-(t - 1.4) * 12) / 12), speaking));
  assert.strictEqual(m.endMove, "down");
});
ok("too little voice is not judged", () => {
  const m = V.analyse(record(() => 250, t => (t > 0.5 && t < 0.56 ? 0.15 : 0)));
  assert.strictEqual(m.ok, false);
});
ok("score: lively + correct ending beats flat", () => {
  const item = { text: "Do you like milk?", kind: "yn" };
  const lively = V.analyse(record(t => 250 * Math.pow(2, (4 * Math.sin(t * 6) + (t > 1.4 ? (t - 1.4) * 15 : 0)) / 12), speaking));
  const flat = V.analyse(record(() => 250, speaking));
  const a = V.score(lively, item, {}), b = V.score(flat, item, {});
  assert(a.sparkle > b.sparkle + 0.3, a.sparkle + " vs " + b.sparkle);
});
ok("score: robot voice wins Voice Actor robot", () => {
  const item = { text: "I am a robot.", kind: "st", feel: "robot" };
  const flat = V.score(V.analyse(record(() => 250, speaking)), item, {});
  const lively = V.score(V.analyse(record(t => 250 * Math.pow(2, (5 * Math.sin(t * 7)) / 12), speaking)), item, {});
  assert(flat.feelScore > 0.8 && lively.feelScore < 0.4, flat.feelScore + " / " + lively.feelScore);
});
ok("words: lenient alignment", () => {
  const a = V.alignWords("Do you want to play with me?", "do you want two play with me");
  assert.strictEqual(a.score, 1);
  const b = V.alignWords("She sells seashells by the seashore.", "she sell sea shells by the sea shore");
  assert(b.score >= 0.5, "b " + b.score);
  const c = V.alignWords("I am six.", "I am 6");
  assert.strictEqual(c.score, 1);
  const d = V.alignWords("The monkey is eating a banana.", "the monkey is a banana");
  assert.deepStrictEqual(d.missed, ["eating"]);
  const e = V.bestAlign("Is it big?", ["is it pig", "is it big"]);
  assert.strictEqual(e.heard, "is it big");
});
console.log(`\n${pass} passed`);

// ---------- long reading ----------
const passage = "I have a red ball. I kick the ball. It goes up, up, up! Where is my ball? It is in the tree!";
ok("reading: pauses at sentence ends are found, long pauses counted", () => {
  // 5 sentences: speech blocks of 1.2 s with 0.6 s gaps, plus one 2 s hesitation
  const blocks = [[0.5, 1.7], [2.3, 3.5], [4.1, 5.3], [7.3, 8.5], [9.1, 10.3]];
  const amp = t => blocks.some(([a, b]) => t >= a && t < b) ? 0.15 : 0;
  const r = V.analyseReading(record(t => 260 * Math.pow(2, (4 * Math.sin(t * 5)) / 12), amp, 11), passage);
  assert.strictEqual(r.sentences, 5);
  assert(r.pauses.length === 4, "pauses " + r.pauses.length);
  assert.strictEqual(r.longPauses, 1);
  assert(Math.abs(r.readSec - 9.8) < 0.2, "readSec " + r.readSec);
});
ok("reading: monotone reading has flat stretches, fading voice detected", () => {
  const r = V.analyseReading(record(() => 250, t => (t > 0.5 && t < 9.5 ? 0.2 * (1 - (t - 0.5) / 12) : 0), 10), passage);
  assert(r.flatShare > 0.9, "flat " + r.flatShare);
  assert(r.fadeDb > 2, "fade " + r.fadeDb);
});
ok("reading: score uses the part that was read, lists tricky words", () => {
  const r = V.analyseReading(record(t => 260 * Math.pow(2, (4 * Math.sin(t * 5)) / 12), t => (t > 0.5 && t < 8 ? 0.15 : 0), 9), passage);
  const al = V.alignWords(passage, "I have a red ball I kick the bowl it goes up up up where is my ball");
  const s = V.scoreReading(r, al, { level: 1 });
  assert(s.coverage > 0.7 && s.coverage < 0.85, "coverage " + s.coverage);
  assert.deepStrictEqual(s.missed, ["ball"], "missed " + s.missed);   // "bowl" was heard for the second "ball"
  assert(s.accuracy > 0.9, "accuracy " + s.accuracy);
  assert(s.wcpm > 60 && s.wcpm < 200, "wcpm " + s.wcpm);
  assert(["slow", "steady", "fast"].includes(s.pace));
});
ok("reading: a partial reading lines up with the start of the passage", () => {
  const al = V.alignWords(passage, "I have a red ball I kick the ball it");
  assert.strictEqual(al.matched.lastIndexOf(true), 9);          // the first "it", not the later "It is in the tree"
  assert.strictEqual(al.matched.filter(Boolean).length, 10);
  const al2 = V.alignWords("the cat and the dog", "the cat the dog");
  assert.deepStrictEqual(al2.matched, [true, true, false, true, true]);
});
console.log(`${pass} passed (with reading)`);
