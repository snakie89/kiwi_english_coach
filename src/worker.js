// Pip Talk Cloudflare Worker: serves ./public and answers GET/POST /api/coach.
//
// Unlike a general chat proxy, this Worker writes every prompt itself. The page only sends
// structured facts (the target sentence, what the recogniser heard, voice measurements), so the
// endpoint cannot be used as an open chatbot, and the child-safety rules live on the server.
//
// Secrets / variables (Workers > kiwi-english-coach > Settings > Variables and Secrets, runtime section):
//   DEEPRELAY_API_KEY  (secret, required)   DEEPRELAY_MODEL (optional)   DEEPRELAY_BASE (optional)
//   TTS_MODEL (optional, default below)     TTS_SPEAKER (optional, default below)
// Natural voice: POST /api/tts uses the Workers AI binding "AI" (see wrangler.jsonc). Repeated sentences
// are served from the Cloudflare cache, so each lesson sentence is generated only once.
const DEFAULT_MODEL = "deepseek-v4.1-flash";
const MAX_OUT = 3000;                              // reasoning models spend part of this on thinking
const WINDOW_MS = 60_000, MAX_PER_WINDOW = 20;     // per visitor, per Worker instance (best effort)
const hits = new Map(), ttsHits = new Map();
const TTS_MODEL = "@cf/deepgram/aura-1", TTS_SPEAKER = "luna";   // friendly, natural English voice
const TTS_FALLBACK = "@cf/myshell-ai/melotts";
const TTS_MAX_CHARS = 600, TTS_PER_WINDOW = 60;

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});

const AGES = {
  "4-6": "4 to 6 years old (pre-A1: very short words and sentences, 5-8 words)",
  "7-9": "7 to 9 years old (A1: short simple sentences)",
  "10-12": "10 to 12 years old (A1-A2: simple sentences, a few new words are fine)"
};
const FEELS = ["excited", "robot", "sleepy", "surprised", "mouse", "giant"];
const KINDS = { st: "a statement", ex: "an exclamation", wh: "a wh-question", yn: "a yes/no question" };

const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const num = (v, lo, hi, d = 0) => { const x = Number(v); return Number.isFinite(x) ? +Math.max(lo, Math.min(hi, x)).toFixed(d) : null; };
const pick = (v, list, dflt) => list.includes(v) ? v : dflt;
const noLinks = s => clip(s, 400).replace(/https?:\/\/\S+|www\.\S+/gi, "").replace(/[<>]/g, "");

const PIP = age => `You are Pip, a cheerful, silly little parrot who coaches children to speak English out loud. The child is ${AGES[age]}.
Voice and style: warm, playful and funny (parrot jokes, "Squawk!", silly comparisons), but short. Use very simple English for this age. At most one emoji per sentence.
Always encourage. Never use the words wrong, bad, mistake, fail, poor or terrible. Talk to the child as "you".
Safety: keep everything gentle and suitable for young children. Never ask for or repeat personal details (full name, address, school name, phone number, passwords, photos, where they are). If the child shares something like that, say kindly that Pip does not need to know it and move on. If the child says they are hurt, scared, sad for a long time or unsafe, answer kindly and tell them to talk to a grown-up they trust (a parent or teacher) right away. Do not talk about violence, scary things, romance, money or brands. Never include links. You are a cartoon parrot in an app, not a person.`;

function feedbackPrompt(age) {
  return `${PIP(age)}

TASK: give feedback after the child tried to say one sentence.
You CANNOT hear the child. You get: the sentence they tried to say, what a speech recogniser heard (recognisers often mishear children, so never blame the child for words that may simply be misheard: missing words just mean "say it clearly and a bit slower"), and voice measurements from the app:
- sparkle: how much the voice moved up and down (pitch range in semitones; under 3 = flat like a robot, 5-9 = lively, 9+ = very lively);
- ending: whether the voice went up, down or stayed flat at the end, and which direction this kind of sentence needs (yes/no questions go UP; statements and wh-questions go DOWN);
- loudness and pace (approximate).
In "Voice Actor" tasks the child is acting a feeling (for example robot = flat on purpose, giant = deep and slow, mouse = high and small); judge how well they acted it, not normal expression.
Base every comment only on these facts. Pick the ONE most useful thing to improve (the lowest score).

Answer with ONLY this JSON, no other text:
{"cheer": "one specific praise from the facts, max 14 words", "tip": "one concrete, physical thing to try, max 20 words, e.g. 'Make your voice climb up like a slide on the last word!'", "challenge": "a playful mini-mission to try right now, max 14 words"}`;
}

function chatPrompt(age, topic) {
  return `${PIP(age)}

TASK: have a short, friendly spoken chat with the child about "${topic}". The child speaks and a speech recogniser types what it heard, so their text can contain recogniser slips.
Answer with ONLY this JSON, no other text:
{"reply": "react warmly and specifically to what the child said, max 2 short sentences", "better": "", "question": "one short, easy follow-up question about the topic"}
Rules for "better": only when the child's sentence has a clear grammar or word slip, write the full corrected sentence they could say, keeping their meaning (no grammar terms, no explanation). If the sentence was fine, very short, or looks garbled by the recogniser, use "".
If the child has not said anything yet, set "reply" to a fun one-line hello and ask the first question.`;
}

function readingPrompt(age) {
  return `${PIP(age)}

TASK: give feedback after the child read a whole paragraph or story aloud.
You CANNOT hear the child. You get the passage title, what share of it they read, and measurements from the app:
- words read clearly (% of the part they read) and words the speech recogniser did not catch. Recognisers often mishear children, so a word that was not caught MIGHT be unclear, skipped or simply misheard: say "let's practise", never "you said it wrong";
- reading speed in words per minute and a pace label for this age (slow / steady / fast);
- pauses: how many, how many long ones (hesitations), and how many sentences the text has. Good readers pause at full stops and commas; "choppy" = stopping after many words, "rushing" = no breaths at full stops;
- expression: pitch range in semitones and the share of 2.5-second stretches that were flat (robot-like); and whether the voice got quieter towards the end.
Many learners speak Vietnamese at home. Sounds that are often tricky: final consonants (cat, bed, six), "th" (the, three), "s/sh", "r/l", groups like "str" or "spl", and word stress. Only mention one of these when a word that was not caught contains it, and give a simple mouth or tongue hint a child can try (for example "put your tongue between your teeth for th").

Answer with ONLY this JSON, no other text:
{"cheer": "one specific praise from the facts, max 16 words", "words": "one tip about 1-2 words that were not caught, max 25 words (or a tip to keep words crisp if all were caught)", "voice": "one tip about expression or pauses, max 22 words", "challenge": "a playful mini-mission for the next reading, max 14 words"}`;
}

function readingMessage(b) {
  const lines = [
    `Passage: "${clip(b.title, 60)}" (${num(b.words, 0, 400)} words)`,
    ...(b.coveragePct == null || num(b.coveragePct, 0, 100) == null ? ["Words: not checked (no speech recognition on this device). Comment only on the voice and do not mention words."] : [
      `Read: ${num(b.coveragePct, 0, 100)}% of the passage`,
      `Words read clearly: ${num(b.accuracyPct, 0, 100)}% of the part they read${Array.isArray(b.missed) && b.missed.length ? "; not caught: " + b.missed.slice(0, 10).map(w => clip(w, 20)).join(", ") : ""}`,
      `Speed: ${num(b.wcpm, 0, 400)} words per minute (${pick(b.pace, ["slow", "steady", "fast", "unknown"], "unknown")} for this age)`]),
    `Pauses: ${num(b.pauses, 0, 200)} (${num(b.longPauses, 0, 100)} long); the text has ${num(b.sentences, 0, 60)} sentences; phrasing: ${pick(b.phrasing, ["smooth", "choppy", "rushing", "unknown"], "unknown")}`,
    `Expression: pitch range ${num(b.rangeSt, 0, 30, 1)} semitones; flat stretches ${num(b.flatPct, 0, 100)}%; expression score ${num(b.sparklePct, 0, 100)}/100`,
    `Voice at the end: ${b.strongEnd ? "stayed strong" : "got quieter"}`,
    `Stars: ${num(b.stars, 0, 3)}/3`
  ];
  return lines.join("\n");
}

function feedbackMessage(b) {
  const item = b.item || {};
  const feel = pick(item.feel, FEELS, null);
  const kind = pick(item.kind, Object.keys(KINDS), "st");
  const lines = [
    `Sentence to say: "${clip(item.text, 160)}" (${KINDS[kind]})`,
    feel ? `Voice Actor task: say it ${feel === "mouse" ? "like a tiny mouse" : feel === "giant" ? "like a big giant" : feel === "robot" ? "like a robot" : "in a " + feel + " way"}. How well they acted it: ${num(b.feelPct, 0, 100)}/100` : null,
    `Recogniser heard: "${clip(b.heard, 200) || "(no words caught)"}"`,
    `Words matched: ${num(b.wordsPct, 0, 100) ?? "unknown"}%${Array.isArray(b.missed) && b.missed.length ? "; words not caught: " + b.missed.slice(0, 6).map(w => clip(w, 20)).join(", ") : ""}`,
    `Voice heard clearly: ${b.voiceOk ? "yes" : "no (too quiet or too short)"}`,
    `Sparkle (pitch range): ${num(b.rangeSt, 0, 30, 1) ?? "unknown"} semitones = ${clip(b.rangeLabel, 20) || "unknown"}; sparkle score ${num(b.sparklePct, 0, 100) ?? "?"}/100`,
    `Ending: went ${pick(b.endMove, ["up", "down", "flat", "unknown"], "unknown")}${b.endWanted ? "; this sentence needs " + pick(b.endWanted, ["up", "down"], "down") : ""}`,
    `Loudness: ${pick(b.loud, ["quiet", "good", "loud"], "good")}; pace: ${pick(b.pace, ["slow", "ok", "fast", "unknown"], "unknown")}`,
    `Stars this try: ${num(b.stars, 0, 3)}/3`
  ];
  return lines.filter(Boolean).join("\n");
}

function chatMessages(b) {
  const out = [];
  const hist = Array.isArray(b.history) ? b.history.slice(-8) : [];
  hist.forEach(h => {
    const text = clip(h && h.text, 300);
    if (!text) return;
    out.push({ role: h.who === "pip" ? "assistant" : "user", content: h.who === "pip" ? JSON.stringify({ reply: text }) : text });
  });
  const said = clip(b.said, 300);
  out.push({ role: "user", content: said || "(The child has not said anything yet. Say hello and ask the first question.)" });
  if (b.hint) out[out.length - 1].content += `\n(Idea for a question if you need one: ${clip(b.hint, 120)})`;
  return out;
}

function parseJSON(text) {
  let t = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "");
  const mk = t.indexOf("MY FINAL ANSWER:"); if (mk !== -1) t = t.slice(mk + 16);
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  if (s === -1 || e <= s) return null;
  try { return JSON.parse(t.slice(s, e + 1)); } catch (err) { return null; }
}

async function callModel(env, system, messages, temperature) {
  const base = (env.DEEPRELAY_BASE || "https://api.deeprelay.ai").replace(/\/$/, "");
  const r = await fetch(base + "/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + env.DEEPRELAY_API_KEY },
    body: JSON.stringify({ model: env.DEEPRELAY_MODEL || DEFAULT_MODEL, messages: [{ role: "system", content: system }, ...messages], max_tokens: MAX_OUT, temperature })
  });
  if (r.status === 429) return { error: "rate_limited", status: 429 };
  if (!r.ok) return { error: "upstream", status: 502 };
  const j = await r.json();
  return { text: j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || "" };
}

async function onPost(request, env) {
  if (!env.DEEPRELAY_API_KEY) return json({ error: "not_configured" }, 503);
  const origin = request.headers.get("origin"), host = new URL(request.url).origin;
  if (origin && origin !== host) return json({ error: "forbidden" }, 403);

  const ip = request.headers.get("cf-connecting-ip") || "anon", now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (arr.length >= MAX_PER_WINDOW) return json({ error: "rate_limited" }, 429);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();

  const raw = await request.text();
  if (raw.length > 8000) return json({ error: "bad_request" }, 400);
  let b; try { b = JSON.parse(raw); } catch (e) { return json({ error: "bad_request" }, 400); }
  const age = pick(b && b.age, Object.keys(AGES), "7-9");

  let res, keys;
  try {
    if (b.task === "feedback") {
      if (!b.item || !clip(b.item.text, 160)) return json({ error: "bad_request" }, 400);
      res = await callModel(env, feedbackPrompt(age), [{ role: "user", content: feedbackMessage(b) }], 0.6);
      keys = ["cheer", "tip", "challenge"];
    } else if (b.task === "reading") {
      if (!clip(b.title, 60)) return json({ error: "bad_request" }, 400);
      res = await callModel(env, readingPrompt(age), [{ role: "user", content: readingMessage(b) }], 0.6);
      keys = ["cheer", "words", "voice", "challenge"];
    } else if (b.task === "chat") {
      res = await callModel(env, chatPrompt(age, clip(b.topic, 40) || "anything fun"), chatMessages(b), 0.7);
      keys = ["reply", "better", "question"];
    } else return json({ error: "bad_request" }, 400);
  } catch (e) { return json({ error: "upstream" }, 502); }
  if (res.error) return json({ error: res.error }, res.status);

  const parsed = parseJSON(res.text);
  if (!parsed) return json({ error: "bad_output" }, 502);
  const data = {}; keys.forEach(k => { data[k] = noLinks(parsed[k]); });
  if (!data[keys[0]]) return json({ error: "bad_output" }, 502);
  return json({ data });
}

/* ---------- natural voice (Workers AI text-to-speech) ---------- */
async function audioBytes(out) {
  if (!out) return null;
  if (out instanceof Response) return new Uint8Array(await out.arrayBuffer());
  if (typeof ReadableStream !== "undefined" && out instanceof ReadableStream) return new Uint8Array(await new Response(out).arrayBuffer());
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  if (ArrayBuffer.isView(out)) return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
  if (typeof out.audio === "string") return Uint8Array.from(atob(out.audio), c => c.charCodeAt(0));
  return null;
}
function audioType(b) {
  if (b.length > 4 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return "audio/wav";
  if (b.length > 4 && b[0] === 0x4F && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return "audio/ogg";
  return "audio/mpeg";
}
async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d)).map(x => x.toString(16).padStart(2, "0")).join("");
}
async function synth(env, model, speaker, text) {
  const input = /melotts/i.test(model) ? { prompt: text, lang: "en" } : { text, speaker };
  const bytes = await audioBytes(await env.AI.run(model, input));
  return bytes && bytes.length > 200 ? bytes : null;
}
async function onTTS(request, env, ctx) {
  if (!env.AI) return json({ error: "not_configured" }, 503);
  const origin = request.headers.get("origin"), host = new URL(request.url).origin;
  if (origin && origin !== host) return json({ error: "forbidden" }, 403);
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return json({ error: "bad_request" }, 400); }
  const text = clip(b && b.text, TTS_MAX_CHARS + 1).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").trim();
  if (!text || text.length > TTS_MAX_CHARS) return json({ error: "bad_request" }, 400);
  const model = env.TTS_MODEL || TTS_MODEL, speaker = env.TTS_SPEAKER || TTS_SPEAKER;
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request("https://tts.cache/" + await sha256(model + "|" + speaker + "|" + text));
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }

  const ip = request.headers.get("cf-connecting-ip") || "anon", now = Date.now();
  const arr = (ttsHits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (arr.length >= TTS_PER_WINDOW) return json({ error: "rate_limited" }, 429);
  arr.push(now); ttsHits.set(ip, arr);
  if (ttsHits.size > 5000) ttsHits.clear();

  let bytes = null;
  try { bytes = await synth(env, model, speaker, text); } catch (e) { bytes = null; }
  if (!bytes && model !== TTS_FALLBACK) { try { bytes = await synth(env, TTS_FALLBACK, speaker, text); } catch (e) { bytes = null; } }
  if (!bytes) return json({ error: "upstream" }, 502);
  const resp = new Response(bytes, { headers: { "content-type": audioType(bytes), "cache-control": "public, max-age=2592000", "x-content-type-options": "nosniff" } });
  if (cache) { const put = cache.put(key, resp.clone()); if (ctx && ctx.waitUntil) ctx.waitUntil(put); else await put; }
  return resp;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/tts") {
      if (request.method === "POST") return onTTS(request, env, ctx);
      return json({ error: "method_not_allowed" }, 405);
    }
    if (pathname === "/api/coach") {
      if (request.method === "GET") return json({ ok: !!env.DEEPRELAY_API_KEY, tts: !!env.AI });
      if (request.method === "POST") return onPost(request, env);
      return json({ error: "method_not_allowed" }, 405);
    }
    return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: "not_found" }, 404);
  }
};

export const _test = { feedbackMessage, chatMessages, readingMessage, parseJSON, feedbackPrompt, chatPrompt, readingPrompt };
