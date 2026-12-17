/* Pip Talk voice engine: everything here runs on the device. No audio is stored or sent anywhere.
 *
 * - detectPitch(): McLeod-style normalised square difference (NSDF) pitch tracker, 80-800 Hz,
 *   which covers children's voices (typically ~200-450 Hz) and grown-ups for demos.
 * - analyse(): turns a recording's frames into simple voice measurements: pitch range in
 *   semitones ("voice sparkle"), loudness, loudness variation, how the voice ends (up/down/flat).
 * - score(): converts measurements into kid-friendly 0-100 scores. The thresholds are teaching
 *   heuristics, not clinical norms: Pip is a practice coach, not a speech assessment.
 * - alignWords(): lenient matching of what the recogniser heard against the target sentence.
 */
(function (root) {
  "use strict";
  const MIN_F0 = 80, MAX_F0 = 800;

  const clamp01 = x => Math.max(0, Math.min(1, x));
  function percentile(arr, p) {
    if (!arr.length) return 0;
    const a = arr.slice().sort((x, y) => x - y), i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return a[lo] + (a[hi] - a[lo]) * (i - lo);
  }
  const median = arr => percentile(arr, 0.5);
  function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }
  const db = x => 20 * Math.log10(Math.max(x, 1e-6));
  const semis = (f, ref) => 12 * Math.log2(f / ref);

  /* Pitch of one frame. Returns {f0, clarity}; f0 = 0 when no clear pitch (noise, breath, whisper). */
  function detectPitch(x, sr) {
    const N = x.length, minLag = Math.max(2, Math.floor(sr / MAX_F0)), maxLag = Math.min(Math.floor(sr / MIN_F0), N >> 1);
    if (maxLag <= minLag + 2) return { f0: 0, clarity: 0 };
    const nsdf = new Float32Array(maxLag + 2);
    for (let tau = 0; tau <= maxLag + 1; tau++) {
      let acf = 0, m = 0;
      for (let j = 0, n = N - tau; j < n; j++) { const a = x[j], b = x[j + tau]; acf += a * b; m += a * a + b * b; }
      nsdf[tau] = m > 0 ? 2 * acf / m : 0;
    }
    // key maxima: highest point between each positive-going and the next negative-going zero crossing
    const peaks = []; let tau = 1;
    while (tau <= maxLag && nsdf[tau] > 0) tau++;                 // skip the lobe around lag 0
    while (tau <= maxLag) {
      while (tau <= maxLag && nsdf[tau] <= 0) tau++;
      let best = -1, bestTau = -1;
      while (tau <= maxLag && nsdf[tau] > 0) { if (nsdf[tau] > best) { best = nsdf[tau]; bestTau = tau; } tau++; }
      if (bestTau >= minLag) peaks.push(bestTau);
    }
    if (!peaks.length) return { f0: 0, clarity: 0 };
    let top = 0; peaks.forEach(p => { if (nsdf[p] > top) top = nsdf[p]; });
    const pick = peaks.find(p => nsdf[p] >= 0.9 * top);
    const a = nsdf[pick - 1], b = nsdf[pick], c = nsdf[pick + 1], den = a - 2 * b + c;
    const shift = den !== 0 ? 0.5 * (a - c) / den : 0;           // parabolic interpolation
    const period = pick + (Math.abs(shift) < 1 ? shift : 0), f0 = sr / period;
    if (!(f0 >= MIN_F0 && f0 <= MAX_F0)) return { f0: 0, clarity: 0 };
    return { f0, clarity: b };
  }

  /* One live frame from an AnalyserNode buffer. Downsamples 2x at 32 kHz+ to keep phones fast. */
  function analyseFrame(buf, sampleRate) {
    const level = rms(buf);
    if (level < 0.003) return { rms: level, f0: 0, clarity: 0 };
    let x = buf, sr = sampleRate;
    if (sampleRate >= 32000) {
      const half = new Float32Array(buf.length >> 1);
      for (let i = 0; i < half.length; i++) half[i] = 0.5 * (buf[2 * i] + buf[2 * i + 1]);
      x = half; sr = sampleRate / 2;
    }
    const p = detectPitch(x, sr);
    return { rms: level, f0: p.f0, clarity: p.clarity };
  }

  /* Recording -> measurements. frames: [{t (s), rms, f0, clarity}] */
  function analyse(frames) {
    const out = { ok: false, frames: frames.length, speechSec: 0, voicedSec: 0, voicedRatio: 0, medianF0: 0, rangeSt: 0, sdSt: 0,
      levelDb: -99, dynDb: 0, endMove: "unknown", endDelta: 0, contour: [], gate: 0 };
    if (frames.length < 5) return out;
    const dts = []; for (let i = 1; i < frames.length; i++) dts.push(frames[i].t - frames[i - 1].t);
    const hop = Math.min(0.05, Math.max(0.005, median(dts) || 1 / 60));
    const levels = frames.map(f => f.rms);
    const floor = percentile(levels, 0.15), loud = percentile(levels, 0.95);
    const gate = Math.max(0.006, Math.min(floor * 2.5, loud * 0.3));
    out.gate = gate;
    const speech = frames.filter(f => f.rms > gate);
    let voiced = speech.filter(f => f.f0 > 0 && f.clarity >= 0.75);
    out.speechSec = speech.length * hop;
    if (voiced.length >= 3) {                                     // drop octave jumps and stray frames
      const m0 = median(voiced.map(f => f.f0));
      voiced = voiced.filter(f => Math.abs(semis(f.f0, m0)) <= 9);
    }
    out.voicedSec = voiced.length * hop;
    out.voicedRatio = speech.length ? voiced.length / speech.length : 0;
    if (speech.length) {
      const d = speech.map(f => db(f.rms));
      out.levelDb = median(d);
      out.dynDb = percentile(d, 0.9) - percentile(d, 0.1);
    }
    if (voiced.length < 8) return out;                            // ~0.15 s of clear voice: too little to judge
    out.ok = true;
    const ref = median(voiced.map(f => f.f0));
    out.medianF0 = ref;
    const st = voiced.map(f => semis(f.f0, ref));
    out.rangeSt = percentile(st, 0.9) - percentile(st, 0.1);
    const mean = st.reduce((a, b) => a + b, 0) / st.length;
    out.sdSt = Math.sqrt(st.reduce((a, b) => a + (b - mean) * (b - mean), 0) / st.length);
    // smoothed contour for drawing (median of 5)
    out.contour = voiced.map((f, i) => {
      const win = st.slice(Math.max(0, i - 2), i + 3);
      return { t: f.t, st: median(win) };
    });
    // how the voice ends: the final syllable (last ~20% of the voiced speech, at least 0.25 s) vs the body of the sentence
    const t0 = out.contour[0].t, t1 = out.contour[out.contour.length - 1].t, span = Math.max(t1 - t0, 0.01);
    const endFrom = t1 - Math.max(0.25, span * 0.2);
    const mid = out.contour.filter(c => c.t >= t0 + span * 0.15 && c.t < Math.min(endFrom, t0 + span * 0.7)).map(c => c.st);
    const end = out.contour.filter(c => c.t >= endFrom).map(c => c.st);
    if (mid.length >= 3 && end.length >= 3) {
      out.endDelta = median(end.slice(-Math.max(3, Math.ceil(end.length * 0.5)))) - median(mid);   // the rise/fall sits in the very last part
      out.endMove = out.endDelta >= 1.5 ? "up" : out.endDelta <= -1.5 ? "down" : "flat";
    }
    return out;
  }

  /* ---------- long reading (a paragraph or a story) ---------- */
  /* Adds pauses, flat stretches, voice fading and reading time to analyse(). */
  function analyseReading(frames, passage) {
    const m = analyse(frames);
    const out = Object.assign({}, m, { pauses: [], longPauses: 0, readSec: 0, flatShare: 0, fadeDb: 0, sentences: 1, commas: 0 });
    const txt = String(passage || "");
    out.sentences = (txt.match(/[.!?]+["”’)]*(\s|$)/g) || []).length || 1;
    out.commas = (txt.match(/[,;:—–]/g) || []).length;
    if (frames.length < 5 || !m.gate) return out;
    const speech = frames.map(f => f.rms > m.gate);
    const first = speech.indexOf(true), last = speech.lastIndexOf(true);
    if (first < 0) return out;
    out.readSec = frames[last].t - frames[first].t;
    let quietFrom = null;
    for (let i = first; i <= last; i++) {
      if (!speech[i]) { if (quietFrom == null) quietFrom = frames[i].t; continue; }
      if (quietFrom != null) { const dur = frames[i].t - quietFrom; if (dur >= 0.35) out.pauses.push({ t: quietFrom, dur }); quietFrom = null; }
    }
    out.longPauses = out.pauses.filter(p => p.dur >= 1.5).length;
    // flat stretches: 2.5 s windows of the voiced pitch line whose range is under 2.5 semitones
    const c = m.contour;
    if (c.length >= 6) {
      let flat = 0, total = 0;
      for (let w = c[0].t; w < c[c.length - 1].t; w += 2.5) {
        const pts = c.filter(p => p.t >= w && p.t < w + 2.5).map(p => p.st);
        if (pts.length < 6) continue;
        total++; if (percentile(pts, 0.9) - percentile(pts, 0.1) < 2.5) flat++;
      }
      out.flatShare = total ? flat / total : 0;
    }
    // fading: loudness in the first third vs the last third of the reading
    const sp = frames.slice(first, last + 1).filter(f => f.rms > m.gate), t0 = frames[first].t, span = Math.max(out.readSec, 0.01);
    const a = sp.filter(f => f.t < t0 + span / 3).map(f => db(f.rms)), b = sp.filter(f => f.t > t0 + span * 2 / 3).map(f => db(f.rms));
    if (a.length >= 5 && b.length >= 5) out.fadeDb = median(a) - median(b);
    return out;
  }
  /* r: analyseReading(); al: alignWords(passage, heard); opt: {level 1-3}. Heuristic teaching scores, not reading norms. */
  const PACE = { 1: [20, 80], 2: [40, 120], 3: [60, 150] };
  function scoreReading(r, al, opt) {
    opt = opt || {};
    let lastHit = -1; al.matched.forEach((x, i) => { if (x) lastHit = i; });
    const total = al.target.length, correct = al.matched.filter(Boolean).length;
    const coverage = total ? (lastHit + 1) / total : 0, accuracy = correct / Math.max(1, lastHit + 1);
    const wcpm = r.readSec >= 2 ? Math.round(correct / (r.readSec / 60)) : 0;
    const band = PACE[opt.level] || PACE[2];
    const pace = !wcpm ? "unknown" : wcpm < band[0] ? "slow" : wcpm > band[1] ? "fast" : "steady";
    const expected = Math.max(0, r.sentences - 1) + r.commas * 0.5, n = r.pauses.length;
    const phrasing = !r.readSec ? "unknown" : n > expected * 2 + 3 ? "choppy" : (r.sentences > 2 && n < (r.sentences - 1) * 0.4) ? "rushing" : "smooth";
    const smooth = clamp01(1 - Math.abs(n - expected) / (expected + 4) - r.longPauses * 0.08);
    const sparkle = r.ok ? 0.6 * clamp01((r.rangeSt - 2) / 6) + 0.25 * (1 - r.flatShare) + 0.15 * clamp01((r.dynDb - 5) / 10) : 0;
    const volume = clamp01((r.levelDb + 45) / 15), strongEnd = r.fadeDb < 4;
    const overall = 0.45 * accuracy + 0.25 * sparkle + 0.2 * smooth + 0.1 * (strongEnd ? 1 : 0.4);
    let stars = overall >= 0.78 ? 3 : overall >= 0.5 ? 2 : 1;
    if (coverage < 0.6) stars = Math.min(stars, 1);
    if (!correct && !r.ok) stars = 0;
    const seen = new Set(), missed = [];
    al.target.forEach((w, i) => { if (!al.matched[i] && i <= lastHit && w.length >= 3 && !seen.has(w)) { seen.add(w); missed.push(w); } });
    return { accuracy, coverage, correct, total, wcpm, pace, phrasing, smooth, sparkle, volume, strongEnd, overall, stars,
      extra: Math.max(0, al.heardCount - correct), missed, lastHit };
  }

  /* ---------- words ---------- */
  const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
  const SAME = [["to", "too", "two"], ["for", "four"], ["there", "their", "theyre"], ["i", "eye"], ["see", "sea"], ["right", "write"], ["hi", "high"], ["no", "know"], ["by", "bye", "buy"],
    ["mum", "mom", "mam"], ["colour", "color"], ["favourite", "favorite"], ["ok", "okay"], ["woof", "wolf", "woo"], ["yummy", "yumi"], ["pip", "pep", "pipp"], ["oh", "o"], ["ate", "eight"], ["won", "one"], ["whole", "hole"], ["hear", "here"], ["its", "it"]];
  const SAME_MAP = {}; SAME.forEach(g => g.forEach(w => { SAME_MAP[w] = g[0]; }));
  function words(text) {
    return String(text || "").toLowerCase().replace(/[’‘`]/g, "'").replace(/-/g, " ")
      .replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean)
      .map(w => { w = w.replace(/'/g, ""); return /^\d+$/.test(w) && +w <= 20 ? NUM[+w] : w; });
  }
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function similar(a, b) {
    if (a === b) return true;
    if ((SAME_MAP[a] || a) === (SAME_MAP[b] || b)) return true;
    const L = Math.max(a.length, b.length), d = lev(a, b);
    return L >= 6 ? d <= 2 : L >= 4 ? d <= 1 : false;
  }
  /* -> {matched: [bool per target word], score 0-1, heardCount, missed: [target words]} */
  function alignWords(target, heard) {
    const T = words(target), H = words(heard);
    // LCS on suffixes, then walk forwards so each heard word takes the EARLIEST fitting target word.
    // (Walking backwards would pin a partial reading's last word, e.g. "the", to the passage's last "the".)
    const nT = T.length, nH = H.length, sim = T.map(t => H.map(h => similar(t, h)));
    const dp = Array.from({ length: nT + 1 }, () => new Int32Array(nH + 1));
    for (let i = nT - 1; i >= 0; i--) for (let j = nH - 1; j >= 0; j--)
      dp[i][j] = sim[i][j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const matched = new Array(nT).fill(false);
    for (let i = 0, j = 0; i < nT && j < nH;) {
      if (sim[i][j] && dp[i][j] === dp[i + 1][j + 1] + 1) { matched[i] = true; i++; j++; }
      else if (dp[i][j + 1] >= dp[i + 1][j]) j++; else i++;
    }
    const hits = matched.filter(Boolean).length;
    return { target: T, matched, score: T.length ? hits / T.length : 0, heardCount: H.length, missed: T.filter((w, i) => !matched[i]) };
  }
  function bestAlign(target, candidates) {
    let best = alignWords(target, ""), text = "";
    (candidates || []).forEach(c => { const a = alignWords(target, c); if (a.score > best.score) { best = a; text = c; } });
    if (!text && candidates && candidates.length) text = candidates[0];
    return Object.assign(best, { heard: text });
  }

  /* ---------- scores ---------- */
  const WANT_END = { yn: "up", wh: "down", st: "down", ex: "down" };
  function endScore(move, want) {
    if (!want || move === "unknown") return 0.6;
    if (want === "up") return move === "up" ? 1 : move === "flat" ? 0.55 : 0.25;
    return move === "down" ? 1 : move === "flat" ? 0.7 : 0.35;
  }
  /* m: analyse() result; item: {text, kind, feel}; opt: {wordsInfo, baseF0, wordCount} */
  function score(m, item, opt) {
    opt = opt || {};
    const range = clamp01((m.rangeSt - 2) / (8 - 2));            // ~2 semitones = flat, ~8+ = very lively
    const dyn = clamp01((m.dynDb - 5) / (15 - 5));
    const volume = clamp01((m.levelDb + 45) / 15);                // about -45 dBFS quiet .. -30 dBFS strong (approximate)
    const want = item.feel ? (item.feel === "surprised" ? "up" : null) : WANT_END[item.kind] || null;   // acting tasks ignore normal endings
    const ending = endScore(m.endMove, want);
    const nWords = opt.wordCount || words(item.text).length || 1;
    const secPerWord = m.speechSec / nWords;
    const pace = m.speechSec ? (secPerWord < 0.22 ? "fast" : secPerWord > 0.75 ? "slow" : "ok") : "unknown";
    let sparkle = 0.55 * range + 0.2 * dyn + 0.25 * ending;
    let feelScore = null;
    if (item.feel) {
      const base = opt.baseF0 || 280, lower = clamp01(semis(base, m.medianF0 || base) / 4), higher = clamp01(semis(m.medianF0 || base, base) / 4);
      const slow = clamp01((secPerWord - 0.35) / 0.4);
      feelScore = {
        excited: 0.6 * range + 0.25 * volume + 0.15 * dyn,
        robot: 0.75 * clamp01((6 - m.rangeSt) / 4.5) + 0.25 * (1 - dyn),
        sleepy: 0.4 * (1 - range) + 0.3 * (1 - volume) + 0.3 * slow,
        surprised: 0.5 * ending + 0.5 * range,
        mouse: 0.7 * higher + 0.3 * (1 - volume),
        giant: 0.55 * lower + 0.3 * volume + 0.15 * slow
      }[item.feel];
      if (feelScore == null) feelScore = sparkle;
      sparkle = feelScore;                                        // in Voice Actor, "sparkle" = acting the feeling
    }
    if (!m.ok) sparkle = 0;
    const w = opt.wordsInfo;
    const hasWords = !!(w && w.heardCount);
    const parts = hasWords ? [[w.score, 0.5], [sparkle, 0.35], [volume, 0.15]] : [[sparkle, 0.7], [volume, 0.3]];
    const overall = parts.reduce((a, [v, k]) => a + v * k, 0);
    const stars = !m.ok && !hasWords ? 0 : overall >= 0.78 ? 3 : overall >= 0.5 ? 2 : 1;
    return {
      words: hasWords ? w.score : null, sparkle, volume, ending, overall, stars, wantEnd: want, pace,
      feel: item.feel || null, feelScore,
      rangeLabel: m.rangeSt < 3 ? "flat" : m.rangeSt < 5.5 ? "a little bouncy" : m.rangeSt < 9 ? "bouncy" : "super bouncy",
      loudLabel: volume < 0.35 ? "quiet" : volume > 0.85 ? "loud" : "good"
    };
  }

  const api = { detectPitch, analyseFrame, analyse, analyseReading, scoreReading, alignWords, bestAlign, score, words, percentile, median, rms };
  root.PipVoice = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
