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
