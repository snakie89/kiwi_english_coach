/* Pip Talk app: views, Pip's voice, listening, scoring and the AI coach calls. */
(function () {
  "use strict";
  const C = window.PipContent, V = window.PipVoice;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const choose = a => a[Math.floor(Math.random() * a.length)];
  const app = $("#app");

  /* ---------- progress (this browser only) ---------- */
  const LS = "piptalk.v1";
  const fresh = () => ({ name: "", age: "", stars: 0, best: {}, streak: { last: "", days: 0 }, baseF0: 0, baseN: 0, chats: 0, tries: 0, rate: 1, voice: "natural", read: {}, custom: [] });
  function load() { try { const j = JSON.parse(localStorage.getItem(LS) || "null"); return Object.assign(fresh(), j && typeof j === "object" ? j : {}); } catch (e) { return fresh(); } }
  let S = load();
  if (!S.read || typeof S.read !== "object" || Array.isArray(S.read)) S.read = {};
  if (!Array.isArray(S.custom)) S.custom = [];
  function save() { try { localStorage.setItem(LS, JSON.stringify(S)); return true; } catch (e) { return false; } }
  function storageWorks() { try { localStorage.setItem("__pip", "1"); localStorage.removeItem("__pip"); return true; } catch (e) { return false; } }
  const level = () => ({ "4-6": 1, "7-9": 2, "10-12": 3 })[S.age] || 2;
  const silenceFor = () => ({ 1: 1.8, 2: 1.5, 3: 1.3 })[level()];     // younger children pause longer mid-sentence
  const today = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  function markPractice() {
    const t = today(), y = today(new Date(Date.now() - 864e5));
    if (S.streak.last !== t) { S.streak.days = S.streak.last === y ? S.streak.days + 1 : 1; S.streak.last = t; }
  }
  function addStars(n) {
    const before = Math.floor(S.stars / C.STARS_PER_STICKER);
    S.stars += n; markPractice(); save(); updateTop();
    const after = Math.floor(S.stars / C.STARS_PER_STICKER);
    if (after > before && after <= C.stickers.length) setTimeout(() => toast("New sticker unlocked! " + C.stickers[after - 1]), 900);
  }

  /* ---------- what this device can do ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const CAPS = { ai: null, sr: !!SR, mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), tts: "speechSynthesis" in window, secure: !!window.isSecureContext, neural: null };
  async function checkAI() {
    try { const r = await fetch("/api/coach", { cache: "no-store" }); const j = await r.json(); CAPS.ai = !!(j && j.ok); CAPS.neural = !!(j && j.tts); }
    catch (e) { CAPS.ai = false; CAPS.neural = false; }
  }
  async function coach(body, ms = 16000) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch("/api/coach", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign({ age: S.age }, body)), signal: ctl.signal });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.data) throw new Error((j && j.error) || "http_" + r.status);
      return j.data;
    } finally { clearTimeout(t); }
  }

  /* ---------- little helpers ---------- */
  let toastT = 0;
  function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 3200); }
  function confetti() {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = $("#confetti"), cols = ["#FF7A6B", "#FFC54A", "#4FA8FF", "#33C99A", "#8E72FF", "#FF7EB6"];
    for (let i = 0; i < 70; i++) {
      const p = document.createElement("i");
      p.style.left = Math.random() * 100 + "vw"; p.style.background = choose(cols);
      p.style.setProperty("--dx", (Math.random() * 160 - 80) + "px"); p.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
      p.style.animationDelay = Math.random() * .4 + "s"; box.appendChild(p);
    }
    setTimeout(() => { box.innerHTML = ""; }, 3200);
  }
  function updateTop() {
    $("#starCount").textContent = S.stars;
    $("#streakCount").textContent = S.streak.days;
    $("#streakChip").hidden = !(S.streak.days > 0 && (S.streak.last === today() || S.streak.last === today(new Date(Date.now() - 864e5))));
  }

  /* ---------- Pip ---------- */
  const PIP_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <radialGradient id="pgBody" cx="38%" cy="28%" r="85%"><stop offset="0" stop-color="#9AD8FF"/><stop offset=".55" stop-color="#5DB4FA"/><stop offset="1" stop-color="#3A93EC"/></radialGradient>
    <linearGradient id="pgCrest" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD86B"/><stop offset="1" stop-color="#FF8A6B"/></linearGradient>
    <linearGradient id="pgBeak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFCB57"/><stop offset="1" stop-color="#FF9A3D"/></linearGradient>
    <linearGradient id="pgWing" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3D97EC"/><stop offset="1" stop-color="#2C7DD6"/></linearGradient></defs></svg>`;
  function pipSVG(label) {
    return `<svg class="pip" viewBox="0 0 200 200" role="img" aria-label="${esc(label || "Pip the parrot")}">
      <ellipse cx="100" cy="191" rx="46" ry="6" fill="rgba(31,35,64,.10)"/>
      <g class="body-g">
        <circle class="ear-glow" cx="100" cy="112" r="90" fill="none" stroke="#FFC54A" stroke-width="4" stroke-dasharray="4 12" stroke-linecap="round"/>
        <path d="M90 166 Q82 190 70 197 Q96 192 102 170 Z" fill="#FF8A6B"/><path d="M110 166 Q118 190 130 197 Q104 192 98 170 Z" fill="#33C99A"/>
        <path d="M86 171 q-3 9 -10 12 M86 171 q1 9 -1 13 M114 171 q3 9 10 12 M114 171 q-1 9 1 13" stroke="#FF9A3D" stroke-width="5" stroke-linecap="round" fill="none"/>
        <g transform="rotate(16 50 124)"><ellipse class="wing-l" cx="50" cy="124" rx="16" ry="33" fill="url(#pgWing)"/></g>
        <g transform="rotate(-16 150 124)"><ellipse class="wing-r" cx="150" cy="124" rx="16" ry="33" fill="url(#pgWing)"/></g>
        <ellipse cx="100" cy="118" rx="60" ry="64" fill="url(#pgBody)"/>
        <ellipse cx="100" cy="140" rx="37" ry="36" fill="#EAF6FF"/>
        <path d="M86 140 q6 5 12 0 M102 140 q6 5 12 0 M94 152 q6 5 12 0" stroke="#CFE7FB" stroke-width="3" fill="none" stroke-linecap="round"/>
        <g class="head-g">
          <path d="M100 58 C91 42 95 27 104 20 C104 35 112 46 100 58Z" fill="url(#pgCrest)"/>
          <path d="M94 60 C80 52 75 40 78 30 C86 40 96 46 94 60Z" fill="url(#pgCrest)" opacity=".9"/>
          <path d="M106 60 C120 52 125 40 122 30 C114 40 104 46 106 60Z" fill="url(#pgCrest)" opacity=".9"/>
          <ellipse cx="78" cy="96" rx="15" ry="16" fill="#fff"/><ellipse cx="122" cy="96" rx="15" ry="16" fill="#fff"/>
          <g class="pupils"><circle cx="80" cy="98" r="8.5" fill="#1F2340"/><circle cx="120" cy="98" r="8.5" fill="#1F2340"/>
            <circle cx="83" cy="94.5" r="3" fill="#fff"/><circle cx="123" cy="94.5" r="3" fill="#fff"/></g>
          <rect class="eye-lid" x="61" y="78" width="34" height="36" rx="17" fill="#6FBEFB"/><rect class="eye-lid" x="105" y="78" width="34" height="36" rx="17" fill="#6FBEFB"/>
          <circle cx="63" cy="119" r="8" fill="#FF8DB0" opacity=".55"/><circle cx="137" cy="119" r="8" fill="#FF8DB0" opacity=".55"/>
          <path class="jaw" d="M91 118 Q100 122 109 118 Q105 131 100 133 Q95 131 91 118Z" fill="#E8812E"/>
          <path d="M87 108 Q100 99 113 108 Q109 121 100 127 Q91 121 87 108Z" fill="url(#pgBeak)"/>
          <path d="M93 107 Q100 103 107 107" stroke="#FFE3A6" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        </g>
      </g></svg>`;
  }
  const pipHTML = (cls = "", state = "idle") => `<div class="pip-wrap ${cls}" data-state="${state}">${pipSVG()}<div class="think-dots" aria-hidden="true"><i></i><i></i><i></i></div></div>`;
  function setPip(state) { $$(".pip-wrap.main").forEach(p => { p.dataset.state = state; }); }

  /* ---------- Pip's voice: a natural voice from the server (Workers AI), the device voice as backup ---------- */
  const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Deranged|Good News|Hysterical|Jester|Organ|Superstar|Trinoids|Whisper|Zarvox|Fred|Junior|Ralph|Kathy)\b/i;
  const FEM = /\b(female|samantha|karen|moira|tessa|serena|victoria|allison|ava|susan|zira|aria|jenny|michelle|libby|sonia|clara|emma|catherine|fiona|kate|joanna|salli|kimberly|ivy|nicky|hazel|sara|amy|olivia|nova|zoe|google us english)\b/i;
  const NATURAL_NAME = /natural|neural|online|premium|enhanced|siri/i;
  function englishVoices() { try { return (speechSynthesis.getVoices() || []).filter(v => /^en/i.test(v.lang) && !NOVELTY.test(v.name)); } catch (e) { return []; } }
  function pipVoice() {
    const sc = v => (/natural|neural|online/i.test(v.name) ? 50 : 0) + (/premium|enhanced|siri/i.test(v.name) ? 35 : 0) + (/google/i.test(v.name) ? 20 : 0) +
      (FEM.test(v.name) ? 15 : 0) + (/^en[-_]US/i.test(v.lang) ? 8 : /^en[-_]GB/i.test(v.lang) ? 5 : 0) + (v.localService === false ? 4 : 0);
    return englishVoices().sort((a, b) => sc(b) - sc(a))[0] || null;
  }
  const spoken = t => String(t || "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, "").replace(/…/g, "...").replace(/[*_~#↗↘]/g, "").replace(/\s+/g, " ").trim();
  // device voice settings per feeling; the natural voice uses playback speed instead (shift = let the pitch move with the speed)
  const FEEL_TTS = { excited: { pitch: 1.7, rate: 1.1 }, robot: { pitch: .7, rate: .9, robot: true }, sleepy: { pitch: .85, rate: .7 }, surprised: { pitch: 1.6, rate: 1 }, mouse: { pitch: 2, rate: 1.15 }, giant: { pitch: .2, rate: .72 } };
  const FEEL_NEURAL = { excited: { rate: 1.1, shift: true }, sleepy: { rate: .8 }, surprised: { rate: 1.06, shift: true }, mouse: { rate: 1.35, shift: true }, giant: { rate: .74, shift: true } };
  const useNeural = () => CAPS.neural === true && S.voice !== "device";

  // Split into sentences; a piece that starts in lower case (“Oh no!” cried Nam.) stays with the one before.
  function sentencesOf(text) {
    const out = [];
    (String(text).match(/[^.!?]+(?:[.!?]+["”’)]*|$)/g) || []).forEach(p => {
      p = p.trim(); if (!p) return;
      if (out.length && /^[^A-Za-z0-9]*[a-z]/.test(p)) out[out.length - 1] += " " + p; else out.push(p);
    });
    return out;
  }
  function chunks(text, max = 220) {
    const out = []; let cur = "";
    sentencesOf(text).forEach(p => { if (cur && (cur + " " + p).length > max) { out.push(cur); cur = p; } else cur = cur ? cur + " " + p : p; });
    if (cur) out.push(cur);
    return out.flatMap(c => c.length <= 560 ? [c] : c.match(/.{1,560}(\s|$)/g) || [c.slice(0, 560)]);
  }

  // One shared <audio>. It is "unlocked" by the first tap, so later playback (after a fetch) is allowed on iPhone and iPad.
  const AUD = new Audio(); AUD.preload = "auto";
  let unlocked = false;
  function silentWav() {
    const n = 400, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  }
  function unlockAudio() {
    if (unlocked || !AUD.paused) return; unlocked = true;
    try { AUD.src = silentWav(); const p = AUD.play(); if (p && p.catch) p.catch(e => { if (e && e.name === "NotAllowedError") unlocked = false; }); } catch (e) { unlocked = false; }
  }
  document.addEventListener("pointerdown", unlockAudio, { capture: true, passive: true });
  document.addEventListener("keydown", unlockAudio, { capture: true });

  const TTS_CACHE = new Map(); let ttsFails = 0;
  function ttsURL(text) {
    if (TTS_CACHE.has(text)) { const v = TTS_CACHE.get(text); TTS_CACHE.delete(text); TTS_CACHE.set(text, v); return v; }
    const p = (async () => {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
      try {
        const r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: ctl.signal });
        if (!r.ok) throw new Error("tts_" + r.status);
        const b = await r.blob(); if (b.size < 200) throw new Error("tts_empty");
        ttsFails = 0; return URL.createObjectURL(b);
      } finally { clearTimeout(t); }
    })();
    p.catch(() => { TTS_CACHE.delete(text); if (++ttsFails >= 3) CAPS.neural = false; });   // keeps failing: use the device voice
    TTS_CACHE.set(text, p);
    while (TTS_CACHE.size > 60) { const [k, v] = TTS_CACHE.entries().next().value; TTS_CACHE.delete(k); v.then(u => setTimeout(() => URL.revokeObjectURL(u), 60000), () => {}); }
    return p;
  }
  function playURL(url, o, my) {
    return new Promise((resolve, reject) => {
      if (my !== speakToken) return resolve();
      let done = false, guard = 0;
      const fin = ok => { if (done) return; done = true; clearTimeout(guard); AUD.onended = AUD.onerror = AUD.onpause = AUD.onloadedmetadata = null; ok ? resolve() : reject(new Error("play")); };
      AUD.onended = () => fin(true); AUD.onerror = () => fin(false);
      AUD.onpause = () => { if (my !== speakToken) fin(true); };
      AUD.onloadedmetadata = () => { if (isFinite(AUD.duration)) { clearTimeout(guard); guard = setTimeout(() => fin(true), AUD.duration / o.rate * 1000 + 1500); } };
      guard = setTimeout(() => fin(true), 30000);
      AUD.src = url;
      AUD.defaultPlaybackRate = AUD.playbackRate = o.rate;
      const keep = !o.shift; try { AUD.preservesPitch = keep; AUD.mozPreservesPitch = keep; AUD.webkitPreservesPitch = keep; } catch (e) {}
      const p = AUD.play(); if (p && p.catch) p.catch(() => fin(false));
    });
  }
  function deviceSay(parts, o, my) {          // parts: [[text, index]]
    return new Promise(resolve => {
      if (!CAPS.tts || !parts.length) return resolve();
      const syn = window.speechSynthesis, v = pipVoice(), natural = !!(v && NATURAL_NAME.test(v.name));
      const feel = (o.feel && FEEL_TTS[o.feel]) || {}, robot = o.robot || feel.robot;
      const pieces = []; parts.forEach(([p, k]) => (robot ? p.split(/\s+/) : [p]).forEach(x => pieces.push([x, k])));
      let left = pieces.length, ended = false, chars = 0;
      const done = () => { if (ended) return; ended = true; resolve(); };
      const rate = Math.max(.5, Math.min(1.6, (feel.rate || 1) * (o.rate || 1) * (S.rate || 1) * .95));
      pieces.forEach(([p, k], n) => {
        chars += p.length;
        const u = new SpeechSynthesisUtterance(p);
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
        u.rate = rate; u.pitch = feel.pitch != null ? feel.pitch : o.pitch != null ? o.pitch : natural ? 1.12 : 1.3;
        if (o.onPart && (n === 0 || pieces[n - 1][1] !== k)) u.onstart = () => { if (my === speakToken) o.onPart(k); };
        u.onend = u.onerror = () => { if (--left <= 0) done(); };
        syn.speak(u);
      });
      setTimeout(done, 2500 + chars * 110 / rate);     // some browsers never fire onend
    });
  }
  let speakToken = 0;
  const say = (text, o = {}) => sayParts(chunks(spoken(text)), o);
  /* Speaks the parts in order. o: {feel, robot, rate, pitch, after, onPart(i) (-1 at the end)} */
  async function sayParts(parts, o = {}) {
    const list = parts.map((p, i) => [spoken(p), i]).filter(x => x[0]);
    const my = ++speakToken;
    try { window.speechSynthesis.cancel(); } catch (e) {}
    try { AUD.pause(); } catch (e) {}
    if (!list.length) return;
    setPip("talking");
    let n = 0;
    if (useNeural() && !o.robot && o.feel !== "robot") {
      const feel = (o.feel && FEEL_NEURAL[o.feel]) || {};
      const rate = Math.max(.5, Math.min(2, (feel.rate || 1) * (o.rate || 1) * (S.rate || 1)));
      for (; n < list.length && my === speakToken && useNeural(); n++) {
        try {
          const now = ttsURL(list[n][0]);
          if (n + 1 < list.length) ttsURL(list[n + 1][0]).catch(() => {});     // fetch the next sentence while this one plays
          const url = await now;
          if (my !== speakToken) return;
          o.onPart && o.onPart(list[n][1]);
          await playURL(url, { rate, shift: feel.shift }, my);
        } catch (e) { break; }                                                 // the device voice says the rest
      }
    }
    if (my === speakToken && n < list.length) await deviceSay(list.slice(n), o, my);
    if (my === speakToken) { setPip(o.after || "idle"); o.onPart && o.onPart(-1); }
  }
  function stopSpeaking() { speakToken++; try { window.speechSynthesis.cancel(); } catch (e) {} try { AUD.pause(); } catch (e) {} }

  /* ---------- listening: live pitch/volume + browser speech recognition ---------- */
  /* Stops by itself when the child has finished:
     - after a short silence (longer for younger children, who pause more mid-sentence), or
     - sooner when o.isComplete(L) says all the target words have been heard.
     The noise floor keeps adapting, and the "still talking" gate follows the child's own speaking level (hysteresis),
     so a soft last word or a noisy room does not cut the child off or keep the mic open forever. */
  let ACTIVE = null;
  function createListener(o) {
    const L = { frames: [], finals: [], interim: "", srError: null, srFatal: false, state: "waiting", complete: false, quiet: 0, endIn: 1, reason: "" };
    let ctx, stream, analyser, buf, raf, rec, srEndResolve = () => {}, srEnded = Promise.resolve(), t0 = 0, run = 0, speechAt = -1, lastLoud = 0,
      noise = null, speechLvl = 0, talking = false, finished = false, restarts = 0;
    const silence = o.silence || silenceFor(), doneQuiet = o.doneQuiet || .6;
    L.done = new Promise(r => { L._resolve = r; });
    L.text = () => (L.finals.map(a => a[0]).join(" ") + " " + L.interim).replace(/\s+/g, " ").trim();
    L.candidates = () => {
      const c = [];
      if (L.finals.length === 1) c.push(...L.finals[0]); else if (L.finals.length) c.push(L.finals.map(a => a[0]).join(" "));
      if (L.interim) c.push(L.text());
      return c.map(x => String(x).trim()).filter(Boolean);
    };
    const norm = t => V.words(t).join(" ");
    function addFinal(alts) {            // Android Chrome repeats earlier text in later results: replace instead of adding
      const top = norm(alts[0]), prev = L.finals[L.finals.length - 1];
      if (!top) return;
      if (prev) { const p = norm(prev[0]); if (top === p) return; if (p && top.startsWith(p + " ")) { L.finals[L.finals.length - 1] = alts; return; } }
      L.finals.push(alts);
    }
    function setState(st) { if (L.state !== st) { L.state = st; o.onState && o.onState(st, L); } }
    function checkComplete() { if (o.isComplete && !L.complete) { try { L.complete = !!o.isComplete(L); } catch (e) {} } }
    function finish() {
      if (finished) return; finished = true; cancelAnimationFrame(raf);
      try { stream && stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { ctx && ctx.state !== "closed" && ctx.close(); } catch (e) {}
    }
    L.start = async () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();                                                     // created inside the tap (iOS)
      if (SR) {
        try {
          rec = new SR(); rec.lang = "en-US"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
          rec.onresult = ev => {
            let interim = "";
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const r = ev.results[i];
              if (r.isFinal) { const alts = []; for (let k = 0; k < r.length; k++) alts.push(r[k].transcript); addFinal(alts); }
              else interim += r[0].transcript;
            }
            L.interim = interim; checkComplete(); o.onWords && o.onWords(L.text(), L);
          };
          rec.onerror = ev => { L.srError = (ev && ev.error) || "error"; if (/not-allowed|service-not-allowed|audio-capture|language-not-supported/.test(L.srError)) L.srFatal = true; };
          srEnded = new Promise(r => { srEndResolve = r; });
          rec.onend = () => {                                             // browsers end recognition on their own: start it again
            if (L.interim) { addFinal([L.interim]); L.interim = ""; }
            if (!finished && !L.srFatal && restarts < 20) { restarts++; try { rec.start(); return; } catch (e) {} }
            srEndResolve();
          };
          rec.start();
        } catch (e) { rec = null; L.srError = "start"; }
      }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } }); }
      catch (e) { finish(); if (rec) try { rec.abort(); } catch (x) {} throw e; }
      try { await ctx.resume(); } catch (e) {}
      const src = ctx.createMediaStreamSource(stream); analyser = ctx.createAnalyser(); analyser.fftSize = 2048; src.connect(analyser);
      buf = new Float32Array(analyser.fftSize); t0 = performance.now();
      o.onState && o.onState("waiting", L);
      const tick = () => {
        if (finished) return;
        analyser.getFloatTimeDomainData(buf);
        const fr = V.analyseFrame(buf, ctx.sampleRate); fr.t = (performance.now() - t0) / 1000; L.frames.push(fr);
        if (noise == null && fr.t >= .3) noise = Math.max(.002, V.median(L.frames.map(f => f.rms)));
        const onGate = noise == null ? .02 : Math.max(.012, noise * 3.2);
        const offGate = noise == null ? .015 : Math.max(.008, noise * 1.8, speechLvl * .16);
        const voiced = fr.f0 > 0 && fr.clarity >= .85;
        const loud = talking ? fr.rms > offGate || (voiced && fr.rms > offGate * .7) : fr.rms > onGate;
        if (loud) {
          if (++run >= 3) {
            talking = true; if (speechAt < 0) speechAt = fr.t; lastLoud = fr.t;
            speechLvl = !speechLvl ? fr.rms : fr.rms > speechLvl ? speechLvl * .8 + fr.rms * .2 : speechLvl * .995 + fr.rms * .005;
          }
        } else {
          run = 0;
          if (talking && fr.t - lastLoud > .25) talking = false;
          if (noise != null && !talking && fr.rms < onGate) noise = fr.rms < noise ? noise * .9 + fr.rms * .1 : noise * .995 + fr.rms * .005;
        }
        L.quiet = speechAt >= 0 ? fr.t - lastLoud : 0;
        L.endIn = L.complete ? doneQuiet : silence;
        setState(speechAt < 0 ? "waiting" : L.quiet < .35 ? "hearing" : "pause");
        o.onLive && o.onLive(fr, L);
        const reason = speechAt >= 0 && L.quiet > L.endIn ? (L.complete ? "complete" : "silence")
          : speechAt < 0 && fr.t > (o.waitFor || 7) ? "nothing" : fr.t > (o.max || 12) ? "max" : "";
        if (reason) { L.reason = reason; setState("done"); L.stop(); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    L.stop = () => {
      if (L._stopping) return L._stopping;
      L._stopping = (async () => {
        finish();
        if (rec) { try { rec.stop(); } catch (e) {} await Promise.race([srEnded, wait(2000)]); }
        L._resolve(L); return L;
      })();
      return L._stopping;
    };
    L.abort = () => { finish(); if (rec) try { rec.abort(); } catch (e) {} L._resolve(null); };
    return L;
  }
  const MIC_TXT = { waiting: "I'm listening… 👂", hearing: "Listening… 🎶", pause: "All done? ✋", done: "Got it! 👍" };
  function micUI(mic, label, txt) {           // the label and the "finishing" ring follow the listener
    txt = Object.assign({}, MIC_TXT, txt || {});
    return {
      onState: st => { label.textContent = txt[st] || ""; mic.dataset.state = st; },
      onLive: (fr, L) => { mic.style.setProperty("--hold", L.state === "pause" ? Math.min(1, L.quiet / L.endIn).toFixed(3) : "0"); },
      reset: text => { mic.classList.remove("on"); mic.dataset.state = ""; mic.style.setProperty("--hold", "0"); label.textContent = text; }
    };
  }
  function micError(e) {
    const n = e && e.name;
    if (!CAPS.secure) return "Pip needs a secure (https) page to use the microphone.";
    if (n === "NotAllowedError" || n === "SecurityError") return "Pip can't hear you yet. Ask a grown-up to allow the microphone. 🎤";
    if (n === "NotFoundError" || n === "OverconstrainedError") return "No microphone found. Ask a grown-up to plug one in. 🎤";
    return "The microphone didn't start. Try again, or ask a grown-up. 🎤";
  }
  function stopAll() { stopSpeaking(); if (ACTIVE) { ACTIVE.abort(); ACTIVE = null; } }

  /* ---------- drawing ---------- */
  function fit(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const g = canvas.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w, h };
  }
  function strokeLine(g, pts, w) {
    const grad = g.createLinearGradient(0, 0, w, 0); grad.addColorStop(0, "#FF7A6B"); grad.addColorStop(.5, "#FFB547"); grad.addColorStop(1, "#8E72FF");
    g.strokeStyle = grad; g.lineWidth = 5; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
    pts.forEach((p, i) => { if (i && p.gap) { g.stroke(); g.beginPath(); g.moveTo(p.x, p.y); } else if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    g.stroke();
  }
  function drawLive(canvas, frames) {
    const { g, w, h } = fit(canvas); g.clearRect(0, 0, w, h);
    const now = frames.length ? frames[frames.length - 1].t : 0, span = 5, x = t => w - (now - t) / span * w;
    const recent = frames.filter(f => now - f.t <= span);
    recent.forEach(f => { const bh = Math.min(h * .9, f.rms * h * 6); g.fillStyle = "rgba(79,168,255,.16)"; g.fillRect(x(f.t) - 1.5, h - bh, 3, bh); });
    const voiced = frames.filter(f => f.f0 > 0 && f.clarity >= .75);
    if (voiced.length < 3) return;
    const ref = V.median(voiced.slice(-120).map(f => f.f0));
    const y = st => h / 2 - Math.max(-10, Math.min(10, st)) / 10 * (h * .42);
    let prevT = null;
    const pts = recent.filter(f => f.f0 > 0 && f.clarity >= .75).map(f => { const p = { x: x(f.t), y: y(12 * Math.log2(f.f0 / ref)), gap: prevT != null && f.t - prevT > .15 }; prevT = f.t; return p; });
    strokeLine(g, pts, w);
  }
  function drawContour(canvas, m, pauses) {
    const { g, w, h } = fit(canvas); g.clearRect(0, 0, w, h);
    g.setLineDash([4, 8]); g.strokeStyle = "rgba(31,35,64,.12)"; g.lineWidth = 2; g.beginPath(); g.moveTo(10, h / 2); g.lineTo(w - 10, h / 2); g.stroke(); g.setLineDash([]);
    const c = m.contour || []; if (c.length < 2) return;
    const t0 = c[0].t, t1 = c[c.length - 1].t, span = Math.max(t1 - t0, .3);
    const x = t => 16 + (t - t0) / span * (w - 32), y = st => h / 2 - Math.max(-9, Math.min(9, st)) / 9 * (h * .4);
    (pauses || []).forEach(p => {
      const a = Math.max(16, x(p.t)), b = Math.min(w - 16, x(p.t + p.dur)); if (b <= a) return;
      g.fillStyle = p.dur >= 1.5 ? "rgba(255,122,107,.16)" : "rgba(79,168,255,.13)"; g.fillRect(a, 6, Math.max(2, b - a), h - 12);
    });
    const pts = c.map((p, i) => ({ x: x(p.t), y: y(p.st), gap: i > 0 && p.t - c[i - 1].t > .2 }));
    strokeLine(g, pts, w);
    const last = pts[pts.length - 1];
    g.fillStyle = "#8E72FF"; g.beginPath(); g.arc(last.x, last.y, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#FF7A6B"; g.beginPath(); g.arc(pts[0].x, pts[0].y, 5, 0, Math.PI * 2); g.fill();
  }

  /* ---------- feedback without AI ---------- */
  const FEEL_TIP = {
    excited: "More bounce! Jump your voice up high like a kangaroo! 🦘", robot: "Keep every word on the same note. Beep. Boop. 🤖",
    sleepy: "Softer and slower… like you are almost asleep. 😴", surprised: "Make your voice jump UP at the end. Ooh?! 😲",
    mouse: "Higher and smaller, like a tiny squeak! 🐭", giant: "Lower and slower. BOOM, BOOM! 🦶"
  };
  function localFeedback(sc, w, item) {
    const feel = item.feel && C.feelings[item.feel], cheers = [], tips = [];
    if (w && w.heardCount && w.score >= .85) cheers.push("Wow, I caught every word! Super clear! 🌟");
    if (feel && sc.feelScore >= .7) cheers.push("That sounded just " + feel.label + "! Squawk-tastic! 🎭");
    if (!feel && sc.sparkle >= .7) cheers.push("Your voice went up and down like a rollercoaster! 🎢");
    if (sc.wantEnd === "up" && sc.ending >= 1) cheers.push("Your question went UP at the end. Perfect! 🚀");
    if (sc.volume >= .7) cheers.push("Loud and proud. I heard you from my tree! 🌳");
    if (!cheers.length) cheers.push("Great try! I love hearing your voice! 🦜");
    if (w && w.heardCount && w.score < .75 && w.missed.length) tips.push([w.score, "Say “" + w.missed.slice(0, 2).join(" ") + "” again, nice and slow, like a snail. 🐌"]);
    if (feel) { if (sc.feelScore < .6) tips.push([sc.feelScore, FEEL_TIP[item.feel]]); }
    else {
      if (sc.wantEnd === "up" && sc.ending < .9) tips.push([sc.ending * .9, "Questions like this go UP at the end. Slide your voice up like a rocket! 🚀"]);
      if (sc.wantEnd === "down" && sc.ending < .6) tips.push([sc.ending, "Let your voice float down at the end, like a leaf. 🍂"]);
      if (sc.sparkle < .55) tips.push([sc.sparkle, "Make your voice bounce! Go up high on the big words. 🎈"]);
    }
    if (sc.volume < .45) tips.push([sc.volume, "A bit louder! Pretend I'm at the other end of the playground. 📣"]);
    tips.sort((a, b) => a[0] - b[0]);
    const others = Object.keys(C.feelings).filter(k => k !== item.feel);
    return {
      cheer: cheers[0],
      tip: tips.length ? tips[0][1] : feel ? "Now try it even MORE " + feel.label + "! 🎭" : "Now say it a little faster, with a big smile! 😁",
      challenge: feel ? "Now say it " + C.feelings[choose(others)].label + "! " + C.feelings[choose(others)].emoji
        : choose(["Say it again with a giant smile! 😁", "Say it like you are telling a big secret! 🤫", "Say it to your teddy like a TV star! 📺", "Clap on the most important word! 👏"])
    };
  }

  /* ---------- router ---------- */
  const VIEWS = {};
  function go(h) { if (location.hash === "#" + h) route(); else location.hash = h; }
  function route() {
    stopAll();
    const [name, a, b] = (location.hash.replace(/^#/, "") || "home").split("/");
    if (!S.age && name !== "grownups") { VIEWS.onboard(); return; }
    (VIEWS[name] || VIEWS.home)(a, b);
    updateTop(); window.scrollTo(0, 0);
    try { app.focus({ preventScroll: true }); } catch (e) {}
  }
  window.addEventListener("hashchange", route);
  const levelItems = m => m.items.filter(it => it.lv === level());
  const doneCount = m => levelItems(m).filter(it => S.best[it.id] > 0).length;

  /* ---------- onboarding ---------- */
  VIEWS.onboard = () => {
    let age = S.age || "";
    app.innerHTML = `<section class="view onboard">
      ${pipHTML("main")}
      <div class="bubble up" style="text-align:left">Hi! I'm Pip, a talking parrot! 🦜<small>I help you speak English with a happy, bouncy voice. What's your name?</small></div>
      <div class="card" style="margin-top:18px">
        <input class="field" id="kidName" maxlength="20" autocomplete="off" placeholder="Your first name (you can skip this)" value="${esc(S.name)}" aria-label="Your first name">
        <h3 style="margin-top:20px">How old are you?</h3>
        <div class="ages">${[["4-6", "🐣"], ["7-9", "🦊"], ["10-12", "🦁"]].map(([k, e]) => `<button class="age" data-age="${k}" aria-pressed="${age === k}"><span>${e}</span><b>${k}</b></button>`).join("")}</div>
        <button class="btn primary" id="goBtn" style="width:100%;margin-top:14px" ${age ? "" : "disabled"}>Let's go! 🚀</button>
        <p class="small muted" style="margin-top:14px">Grown-ups: Pip uses the microphone to listen. Pip Talk does not record or save voices. <a href="#grownups" style="text-decoration:underline">Read more</a></p>
      </div></section>`;
    $$(".age").forEach(b => b.onclick = () => { age = b.dataset.age; $$(".age").forEach(x => x.setAttribute("aria-pressed", x === b)); $("#goBtn").disabled = false; });
    $("#goBtn").onclick = () => {
      S.name = $("#kidName").value.replace(/[^\p{L}\p{M} '-]/gu, "").trim().slice(0, 20); S.age = age; save();
      say("Yay! Let's have fun" + (S.name ? ", " + S.name : "") + "!");
      go("home");
    };
  };

  /* ---------- home ---------- */
  VIEWS.home = () => {
    const hi = S.name ? "Hi " + esc(S.name) + "!" : "Hi friend!";
    const next = C.missions.slice().sort((a, b) => doneCount(a) / levelItems(a).length - doneCount(b) / levelItems(b).length)[0];
    const sticker = Math.min(Math.floor(S.stars / C.STARS_PER_STICKER), C.stickers.length), toNext = C.STARS_PER_STICKER - (S.stars % C.STARS_PER_STICKER);
    app.innerHTML = `<section class="view">
      <div class="card hero">
        ${pipHTML("main")}
        <div>
          <div class="bubble" id="homeBubble">${hi} Ready to make your voice sparkle? ✨<small>${esc(choose(["Tip: questions like “Is it big?” go UP at the end! ↗", "Tip: say your words like a happy rollercoaster! 🎢", "Tip: a big smile makes a bright voice! 😁", "Tip: try Voice Actor and talk like a robot, then a giant! 🎭", "Tip: in Read Aloud, take a little breath at every full stop! 📖"]))}</small></div>
          <div class="row"><a class="btn primary" href="#m/${next.id}">▶ Start talking</a><a class="btn sky" href="#chat">💬 Chat with Pip</a></div>
        </div>
      </div>
      <div class="section-title"><h2>Pick a mission</h2><span class="muted small">Ages ${esc(S.age)} · <a href="#grownups" style="text-decoration:underline">change</a></span></div>
      <div class="mission-grid">${C.missions.map(m => {
        const n = levelItems(m).length, d = doneCount(m);
        return `<a class="mission tint-${m.tint}" href="#m/${m.id}"><div><div class="m-emoji">${m.emoji}</div><h3>${esc(m.title)}</h3><p>${esc(m.blurb)}</p></div>
          <div><div class="m-progress"><i style="width:${n ? Math.round(d / n * 100) : 0}%"></i></div><div class="small" style="margin-top:6px;color:var(--ink-2)">${d} / ${n} done</div></div></a>`;
      }).join("")}</div>
      <div class="wide-cards" style="margin-top:16px">
        <a class="feature tint-grape" href="#read"><span class="f-emoji">📖</span><div><h3>Read Aloud</h3><p class="small" style="color:var(--ink-2)">Read a story. Pip checks your words and your storyteller voice</p></div></a>
        <a class="feature tint-sky" href="#chat"><span class="f-emoji">💬</span><div><h3>Chat with Pip</h3><p class="small" style="color:var(--ink-2)">Answer Pip's silly questions out loud</p></div></a>
        <a class="feature tint-sun" href="#stickers"><span class="f-emoji">${sticker ? C.stickers[sticker - 1] : "🏅"}</span><div><h3>Sticker book</h3><p class="small" style="color:var(--ink-2)">${sticker >= C.stickers.length ? "You have them all! 🎉" : toNext + " more ⭐ for the next sticker"}</p></div></a>
      </div></section>`;
    $("#homeBubble").onclick = () => say($("#homeBubble").textContent);
  };

  /* ---------- mission practice ---------- */
  let MS = null;
  function sentenceHTML(text, wordsInfo) {
    let k = 0;
    return text.split(/\s+/).map(tok => {
      const n = V.words(tok).length; let cls = "";
      if (wordsInfo && n) { const ok = wordsInfo.matched.slice(k, k + n).every(Boolean); cls = ok ? " hit" : " miss"; }
      k += n; return `<span class="w${cls}">${esc(tok)}</span>`;
    }).join(" ");
  }
  function hintHTML(item) {
    if (item.feel) { const f = C.feelings[item.feel]; return `<span class="arrow">${f.emoji}</span> ${esc(f.how)}`; }
    return { yn: `<span class="arrow">↗</span> A yes/no question: your voice goes <b>UP</b> at the end`, wh: `<span class="arrow">↘</span> A “wh” question: your voice goes <b>down</b> at the end`,
      st: `<span class="arrow">↘</span> Let your voice float <b>down</b> at the end`, ex: `<span class="arrow">🎉</span> Say it with big feeling!` }[item.kind] || "";
  }
  VIEWS.m = (id, idx) => {
    const m = C.missions.find(x => x.id === id); if (!m) return go("home");
    const items = levelItems(m);
    let i = parseInt(idx, 10); if (!(i >= 0 && i < items.length)) { i = items.findIndex(it => !(S.best[it.id] > 0)); if (i < 0) i = 0; }
    MS = { m, items, i, earned: MS && MS.m === m ? MS.earned : 0 };
    renderItem();
  };
  function renderItem() {
    const { m, items, i } = MS, item = items[i], feel = item.feel && C.feelings[item.feel];
    app.innerHTML = `<section class="view">
      <div class="practice-head"><a class="back" href="#home">‹ Missions</a><div style="text-align:right"><b>${m.emoji} ${esc(m.title)}</b>
        <div class="dots" aria-label="Sentence ${i + 1} of ${items.length}">${items.map((it, k) => `<i class="${k === i ? "now" : S.best[it.id] > 0 ? "done" : ""}"></i>`).join("")}</div></div></div>
      <div class="stage">
        ${pipHTML("main")}
        <div class="card say-card">
          <div class="say-emoji" aria-hidden="true">${item.emoji}</div>
          ${feel ? `<div class="feel-badge">${feel.emoji} Say it ${esc(feel.label)}</div>` : ""}
          <p class="sentence" id="sentence">${sentenceHTML(item.text)}</p>
          <p class="hint">${hintHTML(item)}</p>
          <div class="controls">
            <div><button class="round" id="hearBtn" aria-label="Hear Pip say it">🔊</button><span class="round-label">Hear Pip</span></div>
            <div><button class="mic" id="micBtn" aria-label="Tap and talk"><span class="hold"></span><span class="ring"></span><span class="ring"></span>
              <svg class="mic-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 14.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v5a3.5 3.5 0 0 0 3.5 3.5Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.09A6 6 0 0 0 18 11Z"/></svg>
              <span class="stop-sq"></span></button><div class="mic-label" id="micLabel">Tap &amp; talk</div></div>
            <div><button class="round" id="nextBtn" aria-label="Next sentence">⏭</button><span class="round-label">${i + 1 < items.length ? "Next" : "Finish"}</span></div>
          </div>
          <div class="live" id="live" hidden><canvas id="liveCanvas" aria-hidden="true"></canvas><div class="heard" id="heard" aria-live="polite"></div></div>
        </div>
      </div>
      <div id="results"></div></section>`;
    $("#hearBtn").onclick = () => { if (ACTIVE) return; say(item.text, { feel: item.feel }); };
    $("#nextBtn").onclick = () => { stopAll(); if (MS.i + 1 < MS.items.length) { MS.i++; renderItem(); window.scrollTo({ top: 0, behavior: "smooth" }); } else missionDone(); };
    $("#micBtn").onclick = () => listenForItem(item);
  }
  async function listenForItem(item) {
    if (ACTIVE) { ACTIVE.stop(); return; }
    if (!CAPS.mic || !CAPS.secure) { toast(micError()); return; }
    stopSpeaking();
    const mic = $("#micBtn"), label = $("#micLabel"), live = $("#live"), canvas = $("#liveCanvas"), heard = $("#heard");
    $("#results").innerHTML = ""; $("#sentence").innerHTML = sentenceHTML(item.text);
    mic.classList.add("on"); live.hidden = false; heard.textContent = ""; setPip("listening");
    const ui = micUI(mic, label);
    const L = createListener({ max: 12, waitFor: 7,
      isComplete: l => { const c = l.candidates(); if (!c.length) return false; const a = V.bestAlign(item.text, c); return a.score >= .85 && a.matched[a.matched.length - 1]; },
      onState: ui.onState, onLive: (f, l) => { ui.onLive(f, l); drawLive(canvas, l.frames); }, onWords: t => { heard.textContent = "“" + t + "”"; } });
    ACTIVE = L;
    try { await L.start(); }
    catch (e) { ACTIVE = null; ui.reset("Tap & talk"); live.hidden = true; setPip("idle"); toast(micError(e)); return; }
    const res = await L.done;
    if (ACTIVE === L) ACTIVE = null;
    if (!res || !document.body.contains(mic)) return;
    ui.reset("Tap & talk again");
    evaluate(item, res);
  }
  async function evaluate(item, res) {
    const m = V.analyse(res.frames), cands = res.candidates();
    const w = cands.length ? V.bestAlign(item.text, cands) : null;
    if (!m.ok && !(w && w.heardCount)) {
      setPip("idle"); $("#live").hidden = true;
      const msg = choose(["Squawk? I didn't hear you! Come closer and speak up! 🦜", "Hmm, my feathers got in my ears! Try again, nice and loud! 🪶"]);
      $("#results").innerHTML = `<div class="card" style="margin-top:16px;text-align:center"><p class="bubble up" style="display:inline-block">${esc(msg)}</p></div>`;
      say(msg); return;
    }
    if (!item.feel && m.ok && m.medianF0) { S.baseF0 = (S.baseF0 * S.baseN + m.medianF0) / (S.baseN + 1); S.baseN = Math.min(S.baseN + 1, 20); }
    const sc = V.score(m, item, { wordsInfo: w, baseF0: S.baseF0 });
    if (w && w.heardCount) $("#sentence").innerHTML = sentenceHTML(item.text, w);
    S.tries++; const prev = S.best[item.id] || 0; S.best[item.id] = Math.max(prev, sc.stars);
    MS.earned += sc.stars; addStars(sc.stars);
    renderResults(item, m, sc, w);
    if (sc.stars === 3) { confetti(); setPip("happy"); await wait(1200); }
    let fb = localFeedback(sc, w, item), fromAI = false;
    if (CAPS.ai) {
      setPip("thinking");
      try {
        const d = await coach({ task: "feedback", item: { text: item.text, kind: item.kind, feel: item.feel }, heard: w ? w.heard : "",
          wordsPct: w && w.heardCount ? Math.round(w.score * 100) : null, missed: w ? w.missed : [], voiceOk: m.ok, rangeSt: m.rangeSt, rangeLabel: sc.rangeLabel,
          sparklePct: Math.round(sc.sparkle * 100), feelPct: sc.feelScore == null ? null : Math.round(sc.feelScore * 100), endMove: m.endMove, endWanted: sc.wantEnd,
          loud: sc.loudLabel, pace: sc.pace, stars: sc.stars });
        if (d && d.cheer) { fb = { cheer: d.cheer, tip: d.tip || fb.tip, challenge: d.challenge || fb.challenge }; fromAI = true; }
      } catch (e) { /* keep the local feedback */ }
    }
    const box = $("#fbList"); if (!box || !document.body.contains(box)) return;
    box.innerHTML = fbItems(fb);
    $("#fbSource").textContent = fromAI ? "Pip's AI coach" : "Pip's quick check";
    say(fb.cheer + " " + fb.tip);
  }
  const fbItems = fb => `<div class="fb-item fb-cheer"><span class="ico">🌟</span><span>${esc(fb.cheer)}</span></div>
      <div class="fb-item fb-tip"><span class="ico">💡</span><span>${esc(fb.tip)}</span></div>
      <div class="fb-item fb-try"><span class="ico">🎯</span><span>${esc(fb.challenge)}</span></div>`;
  function ringsSVG(vals) {   // vals: [[value 0-1 or null, color]]
    const R = [80, 62, 44];
    return `<svg class="rings" viewBox="0 0 190 190" aria-hidden="true">${vals.map(([v, col], k) => {
      const r = R[k], c = 2 * Math.PI * r;
      return `<circle class="track" cx="95" cy="95" r="${r}" stroke-width="15"/><circle class="val" cx="95" cy="95" r="${r}" stroke-width="15" stroke="${col}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${c * (1 - (v || 0))}"/>`;
    }).join("")}</svg>`;
  }
  function renderResults(item, m, sc, w) {
    const pct = v => v == null ? "–" : Math.round(v * 100) + "%";
    const sparkName = item.feel ? "Acting" : "Sparkle";
    const end = m.endMove === "up" ? "went UP ↗ at the end" : m.endMove === "down" ? "went down ↘ at the end" : m.endMove === "flat" ? "stayed flat → at the end" : "";
    const endGood = sc.wantEnd && m.endMove !== "unknown" ? (sc.ending >= .99 ? "good" : sc.ending >= .6 ? "" : "try") : "";
    const shape = !m.ok ? "Pip couldn't see your voice shape" : item.feel === "robot" ? (m.rangeSt < 3 ? "Flat like a robot 🤖" : "Too bouncy for a robot!") : m.rangeSt >= 5.5 ? "Rollercoaster voice! 🎢" : m.rangeSt >= 3 ? "Gentle hills 🌄" : "Flat road. Add some hills! 🛣️";
    $("#results").innerHTML = `<div class="results">
      <div class="card rings-card">
        <div class="stars-row" aria-label="${sc.stars} stars">${[1, 2, 3].map(k => `<span class="${k <= sc.stars ? "" : "off"}">⭐</span>`).join("")}</div>
        ${ringsSVG([[sc.words, "#33C99A"], [sc.sparkle, "#FFB547"], [sc.volume, "#4FA8FF"]])}
        <div class="legend">
          <div><span><i style="background:#33C99A"></i>Clear words</span><b>${w && w.heardCount ? pct(sc.words) : "not caught"}</b></div>
          <div><span><i style="background:#FFB547"></i>${sparkName}</span><b>${m.ok ? pct(sc.sparkle) : "–"}</b></div>
          <div><span><i style="background:#4FA8FF"></i>Loud &amp; proud</span><b>${pct(sc.volume)}</b></div>
        </div>
      </div>
      <div style="display:grid;gap:16px">
        <div class="card feedback-card">
          <div class="fb-pip">${pipHTML("mini-fb")}<div><h3>Pip says</h3><span class="small muted" id="fbSource">${CAPS.ai ? "thinking…" : "Pip's quick check"}</span></div></div>
          <div class="fb-list" id="fbList" aria-live="polite">${CAPS.ai ? '<div class="skeleton"></div><div class="skeleton" style="width:80%"></div><div class="skeleton" style="width:60%"></div>' : ""}</div>
        </div>
        <div class="card contour">
          <div class="contour-label"><span>Your voice shape</span><span class="tag ${m.ok && m.rangeSt >= 3 !== (item.feel === "robot") ? "good" : ""}">${esc(shape)}</span></div>
          <canvas id="contourCanvas" aria-label="Line showing how your voice went up and down"></canvas>
          ${end ? `<p class="small" style="margin-top:8px">Your voice ${end}. ${sc.wantEnd ? `<span class="tag ${endGood}">${sc.wantEnd === "up" ? "This one goes UP ↗" : "This one goes down ↘"}</span>` : ""}</p>` : ""}
        </div>
        <div class="row"><button class="btn primary" id="againBtn">🎤 Try again</button><button class="btn ghost" id="next2Btn">${MS.i + 1 < MS.items.length ? "Next ➜" : "Finish 🏁"}</button></div>
      </div></div>`;
    if (!CAPS.ai) $("#fbList").innerHTML = "";
    requestAnimationFrame(() => requestAnimationFrame(() => $$(".rings .val").forEach(c => { c.style.strokeDashoffset = c.dataset.off; })));
    drawContour($("#contourCanvas"), m);
    $("#againBtn").onclick = () => { window.scrollTo({ top: 0, behavior: "smooth" }); listenForItem(item); };
    $("#next2Btn").onclick = () => $("#nextBtn").click();
    $("#live").hidden = true;
    const top = $("#results").getBoundingClientRect().top + window.scrollY - 90;
    if (window.innerWidth < 820) window.scrollTo({ top, behavior: "smooth" });
  }
  function missionDone() {
    const { m, items, earned } = MS, done = items.filter(it => S.best[it.id] > 0).length;
    app.innerHTML = `<section class="view onboard">
      ${pipHTML("main", "happy")}
      <h1 style="margin-top:6px">Mission complete! 🎉</h1>
      <p class="muted" style="margin-top:8px;font-size:18px">${m.emoji} ${esc(m.title)} · ${done} of ${items.length} sentences · <b>+${earned} ⭐</b> this round</p>
      <div class="row center" style="margin-top:22px"><a class="btn primary" href="#home">More missions</a><button class="btn ghost" id="replay">Play again</button></div></section>`;
    confetti(); MS.earned = 0;
    say(choose(["Squawk! You did it! You are a superstar!", "Amazing! High five with my wing!", "Wow! Your voice is getting so sparkly!"]), { after: "happy" });
    $("#replay").onclick = () => go("m/" + m.id + "/0");
  }

  /* ---------- chat with Pip ---------- */
  let CH = null;
  VIEWS.chat = topicId => {
    const topic = C.chatTopics.find(t => t.id === topicId);
    if (!topic) {
      app.innerHTML = `<section class="view chat-shell">
        <div class="practice-head"><a class="back" href="#home">‹ Home</a></div>
        <div class="card hero" style="grid-template-columns:140px 1fr">${pipHTML("main")}<div><h2>Chat with Pip</h2><p style="margin-top:6px;color:var(--ink-2)">Pick a topic. Pip asks, you answer out loud!</p>
          ${CAPS.ai === false ? '<p class="small muted" style="margin-top:8px">Pip\'s chat brain is resting right now, so Pip will ask questions and cheer you on.</p>' : ""}</div></div>
        <div class="topics">${C.chatTopics.map(t => `<a class="topic" href="#chat/${t.id}"><span>${t.emoji}</span>${esc(t.title)}</a>`).join("")}</div></section>`;
      return;
    }
    CH = { topic, turns: [], kidTurns: 0, qi: 0, busy: false, rewarded: false };
    app.innerHTML = `<section class="view chat-shell">
      <div class="practice-head"><a class="back" href="#chat">‹ Topics</a><b>${topic.emoji} ${esc(topic.title)}</b></div>
      <div class="thread" id="thread" aria-live="polite"></div>
      <div class="card chat-bar">
        <div><button class="round" id="typeBtn" aria-label="Type instead">⌨️</button><span class="round-label">Type</span></div>
        <div><button class="mic" id="micBtn" aria-label="Tap and answer"><span class="hold"></span><span class="ring"></span><span class="ring"></span>
          <svg class="mic-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 14.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v5a3.5 3.5 0 0 0 3.5 3.5Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.09A6 6 0 0 0 18 11Z"/></svg>
          <span class="stop-sq"></span></button><div class="mic-label" id="micLabel">Tap &amp; answer</div></div>
        <div><button class="round" id="replayBtn" aria-label="Hear Pip again">🔁</button><span class="round-label">Again</span></div>
      </div>
      <form class="type-row" id="typeRow" hidden><input class="field" id="typeIn" maxlength="200" autocomplete="off" placeholder="Type your answer…" aria-label="Type your answer"><button class="btn sky small" type="submit">Send</button></form>
      </section>`;
    $("#micBtn").onclick = chatListen;
    $("#typeBtn").onclick = () => { const r = $("#typeRow"); r.hidden = !r.hidden; if (!r.hidden) $("#typeIn").focus(); };
    $("#typeRow").onsubmit = e => { e.preventDefault(); const v = $("#typeIn").value.trim(); if (!v || CH.busy) return; $("#typeIn").value = ""; kidSaid(v, null); };
    $("#replayBtn").onclick = () => { const last = CH.turns.filter(t => t.who === "pip").pop(); if (last) say(last.text); };
    pipTurn("");
  };
  function addMsg(t) {
    const th = $("#thread"); if (!th) return;
    const el = document.createElement("div");
    if (t.who === "pip") {
      el.className = "msg pip";
      el.innerHTML = `<div class="mini">${pipSVG("Pip")}</div><div>${esc(t.text)}${t.better ? `<div class="better">✨ You can say: <b>${esc(t.better)}</b><button aria-label="Hear it">🔊</button></div>` : ""}</div>`;
      const b = el.querySelector(".better button"); if (b) b.onclick = () => say(t.better, { pitch: 1.2 });
    } else {
      el.className = "msg kid";
      el.innerHTML = esc(t.text) + (t.spark ? `<div class="meta">${esc(t.spark)}</div>` : "");
    }
    th.appendChild(el); el.scrollIntoView({ behavior: "smooth", block: "end" });
  }
  function localQuestion() { const qs = CH.topic.q[level()] || CH.topic.q[2]; return qs[CH.qi++ % qs.length]; }
  async function pipTurn(said) {
    CH.busy = true; setPip("thinking");
    const th = $("#thread"), wait1 = document.createElement("div");
    wait1.className = "msg pip"; wait1.innerHTML = `<div class="mini">${pipSVG("Pip")}</div><div class="think-dots" style="display:flex;position:static"><i></i><i></i><i></i></div>`;
    th && th.appendChild(wait1);
    let reply = "", better = "", question = "";
    if (CAPS.ai) {
      try {
        const d = await coach({ task: "chat", topic: CH.topic.title, said, history: CH.turns.map(t => ({ who: t.who, text: t.text })), hint: CH.topic.q[level()][CH.qi % 3] });
        reply = d.reply || ""; better = d.better || ""; question = d.question || "";
        if (question) CH.qi++;
      } catch (e) {}
    }
    if (!reply && !question) {
      reply = said ? choose(["Wow, cool! 😮", "I love that! 💛", "Squawk! That's awesome!", "Ooh, how fun! 🎈", "Great answer! 🌟"]) : "Squawk! Let's talk about " + CH.topic.title.toLowerCase() + "! " + CH.topic.emoji;
      question = localQuestion();
    }
    wait1.remove();
    if (!$("#thread")) return;
    const text = (reply + " " + question).trim();
    const t = { who: "pip", text, better: better && better.toLowerCase() !== String(said).toLowerCase() ? better : "" };
    CH.turns.push(t); addMsg(t); CH.busy = false;
    if (CH.kidTurns >= 5 && !CH.rewarded) {
      CH.rewarded = true; S.chats++; addStars(3); confetti();
      const done = document.createElement("div"); done.className = "card"; done.style.textAlign = "center";
      done.innerHTML = `<h3>🎉 Super chat! +3 ⭐</h3><p class="muted small" style="margin-top:4px">You can keep talking, or pick a new topic.</p><div class="row center" style="margin-top:10px"><a class="btn sky small" href="#chat">New topic</a></div>`;
      $("#thread").appendChild(done);
    }
    await say(reply + (t.better ? " You can say: " + t.better + "." : "") + " " + question);
  }
  async function chatListen() {
    if (ACTIVE) { ACTIVE.stop(); return; }
    if (CH.busy) return;
    if (!CAPS.mic || !CAPS.secure) { toast(micError()); return; }
    if (!CAPS.sr) { toast("This browser can't turn speech into words. Tap ⌨️ to type instead."); return; }
    stopSpeaking();
    const mic = $("#micBtn"), label = $("#micLabel");
    mic.classList.add("on"); setPip("listening");
    const ui = micUI(mic, label);
    let words = "";
    const L = createListener({ silence: silenceFor() + .4, max: 20, waitFor: 8, onLive: ui.onLive,
      onState: st => { if (st === "waiting" || st === "done" || !words) ui.onState(st); else mic.dataset.state = st; },
      onWords: t => { words = t; label.textContent = t.length > 28 ? "…" + t.slice(-28) : t; } });
    ACTIVE = L;
    try { await L.start(); } catch (e) { ACTIVE = null; ui.reset("Tap & answer"); setPip("idle"); toast(micError(e)); return; }
    const res = await L.done; if (ACTIVE === L) ACTIVE = null;
    if (!res || !document.body.contains(mic)) return;
    ui.reset("Tap & answer");
    const text = res.text();
    if (!text) { setPip("idle"); const msg = "Oops, my feathers got in my ears! Can you say that again? 🪶"; toast(msg); say(msg); return; }
    const m = V.analyse(res.frames);
    const spark = m.ok ? (m.rangeSt >= 5.5 ? "✨ Bouncy voice!" : m.rangeSt >= 3 ? "🙂 Nice voice" : "🤖 A bit flat. Add some bounce!") : "";
    kidSaid(text, spark);
  }
  function kidSaid(text, spark) {
    const t = { who: "kid", text, spark }; CH.turns.push(t); CH.kidTurns++; markPractice(); save(); updateTop(); addMsg(t);
    pipTurn(text);
  }

  /* ---------- Read Aloud: a paragraph or a story ---------- */
  const TINTS = ["peach", "mint", "sky", "grape", "sun", "pink", "lilac"];
  const allPassages = () => C.passages.concat(S.custom.map(c => ({ id: c.id, title: c.title, text: c.text, emoji: "📝", lv: level(), custom: true })));
  const starsTxt = n => n > 0 ? "⭐".repeat(n) + "☆".repeat(3 - n) : "New";
  function readCard(P, k) {
    const st = S.read[P.id] || {}, n = V.words(P.text).length;
    return `<a class="read-card tint-${TINTS[k % TINTS.length]}" href="#read/${P.id}"><span class="r-emoji">${P.emoji}</span>
      <div><h3>${esc(P.title)}</h3><p class="small">${n} words · <span class="${st.best ? "" : "new"}">${starsTxt(st.best || 0)}</span></p>
      ${st.wcpm ? `<p class="small muted">${st.wcpm} words a minute last time</p>` : ""}</div></a>`;
  }
  VIEWS.read = id => {
    if (id) return reader(id);
    const mine = C.passages.filter(p => p.lv === level()), more = C.passages.filter(p => p.lv !== level()).sort((a, b) => a.lv - b.lv);
    app.innerHTML = `<section class="view">
      <div class="practice-head"><a class="back" href="#home">‹ Home</a></div>
      <div class="card hero">${pipHTML("main")}<div><h2>Read Aloud 📖</h2>
        <p style="margin-top:6px;color:var(--ink-2)">Pick a story and read it out loud. Pip follows every word and listens to your storyteller voice: clear words, smooth reading, and a voice that goes up and down.</p></div></div>
      <div class="section-title"><h2>Just right for you</h2><span class="muted small">Ages ${esc(S.age)}</span></div>
      <div class="read-grid">${mine.map(readCard).join("")}</div>
      ${S.custom.length ? `<div class="section-title"><h2>Your own texts</h2></div>
        <div class="read-grid">${S.custom.map((c, k) => `<div class="custom-wrap">${readCard({ id: c.id, title: c.title, text: c.text, emoji: "📝" }, k + 3)}<button class="del" data-id="${esc(c.id)}" aria-label="Delete ${esc(c.title)}">✕</button></div>`).join("")}</div>` : ""}
      <div class="section-title"><h2>More stories</h2><span class="muted small">Other levels</span></div>
      <div class="read-grid">${more.map((p, k) => readCard(p, k + 1)).join("")}</div>
      <details class="card custom-add"><summary>Grown-ups: add your own text</summary>
        <p class="small muted" style="margin:8px 0 10px">Paste a short paragraph, for example from a school reader (up to 800 characters). It stays in this browser.</p>
        <input class="field" id="cTitle" maxlength="40" placeholder="Title" aria-label="Title" style="text-align:left">
        <textarea class="field" id="cText" maxlength="800" rows="5" placeholder="Paste or type the text here…" aria-label="Text to read"></textarea>
        <button class="btn small" id="cSave" style="margin-top:10px">Add text</button></details></section>`;
    $("#cSave").onclick = () => {
      const text = $("#cText").value.replace(/\s+/g, " ").trim().slice(0, 800), title = $("#cTitle").value.replace(/\s+/g, " ").trim().slice(0, 40) || "My text";
      if (V.words(text).length < 5) { toast("Please add at least a sentence or two. 🙂"); return; }
      S.custom.unshift({ id: "c" + Date.now().toString(36), title, text }); S.custom = S.custom.slice(0, 5); save(); VIEWS.read();
    };
    $$(".custom-wrap .del").forEach(b => b.onclick = () => { if (confirm("Delete this text?")) { S.custom = S.custom.filter(c => c.id !== b.dataset.id); delete S.read[b.dataset.id]; save(); VIEWS.read(); } });
  };

  function passageHTML(text) {
    let k = 0;
    return sentencesOf(text).map((sent, si) => `<span class="sent" data-s="${si}">` + sent.split(/\s+/).map(tok => {
      const n = V.words(tok).length, h = `<span class="w" data-k="${k}" data-n="${n}">${esc(tok)}</span>`; k += n; return h;
    }).join(" ") + "</span>").join(" ");
  }
  let markedNow = -1;
  function markPassage(box, al, final) {
    const last = al ? al.matched.lastIndexOf(true) : -1;
    let nowEl = null;
    $$(".w", box).forEach(el => {
      const k = +el.dataset.k, n = +el.dataset.n;
      const hit = !!al && n > 0 && al.matched.slice(k, k + n).every(Boolean);
      el.classList.toggle("done", !final && !!al && k + n - 1 <= last);
      const now = !final && n > 0 && k <= last + 1 && last + 1 < k + n;
      el.classList.toggle("now", now); if (now) nowEl = el;
      el.classList.toggle("miss", !!final && n > 0 && !hit && k <= last);
      el.classList.toggle("unread", !!final && k > last);
    });
    if (nowEl && +nowEl.dataset.k !== markedNow) {
      markedNow = +nowEl.dataset.k;
      const r = nowEl.getBoundingClientRect(), bar = $(".read-bar"), bottom = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      if (r.bottom > bottom - 20 || r.top < 80) window.scrollBy({ top: r.top - 140, behavior: "smooth" });
    }
  }

  let RD = null;
  function reader(id) {
    const P = allPassages().find(p => p.id === id); if (!P) return go("read");
    RD = { P }; markedNow = -1;
    const st = S.read[P.id] || {}, n = V.words(P.text).length;
    app.innerHTML = `<section class="view reader">
      <div class="practice-head"><a class="back" href="#read">‹ Stories</a><b>📖 Read Aloud</b></div>
      <div class="card read-head">${pipHTML("main")}
        <div><h2>${P.emoji} ${esc(P.title)}</h2><p class="small muted" style="margin-top:2px">${n} words${st.best ? " · best " + starsTxt(st.best) : ""}${st.wcpm ? " · " + st.wcpm + " words a minute last time" : ""}</p>
        <p class="hint" style="margin-top:8px">Read in your storyteller voice. Take a little breath at each full stop. Questions go <b>UP</b> ↗</p></div></div>
      <div class="card passage lv${P.lv}" id="passage">${passageHTML(P.text)}</div>
      <div class="card read-bar">
        <div><button class="round" id="hearBtn" aria-label="Listen to Pip read it">🔊</button><span class="round-label" id="hearLabel">Listen first</span></div>
        <div><button class="mic" id="micBtn" aria-label="Tap and read aloud"><span class="hold"></span><span class="ring"></span><span class="ring"></span>
          <svg class="mic-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 14.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v5a3.5 3.5 0 0 0 3.5 3.5Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.09A6 6 0 0 0 18 11Z"/></svg>
          <span class="stop-sq"></span></button><div class="mic-label" id="micLabel">Tap &amp; read</div></div>
        <div class="read-live"><canvas id="liveCanvas" aria-hidden="true"></canvas></div>
      </div>
      <div id="results"></div></section>`;
    $("#hearBtn").onclick = () => listenFirst(P);
    $("#micBtn").onclick = () => readAloud(P);
  }
  function hearReset() {
    const btn = $("#hearBtn"); if (!btn) return;
    btn.classList.remove("on"); btn.textContent = "🔊"; $("#hearLabel").textContent = "Listen first";
    $$("#passage .sent").forEach(s => s.classList.remove("speaking"));
  }
  function listenFirst(P) {
    if (ACTIVE) return;
    const btn = $("#hearBtn");
    if (btn.classList.contains("on")) { stopSpeaking(); hearReset(); setPip("idle"); return; }
    btn.classList.add("on"); btn.textContent = "⏹"; $("#hearLabel").textContent = "Stop";
    const sents = $$("#passage .sent");
    sayParts(sentencesOf(P.text), { rate: P.lv === 1 ? .9 : 1, onPart: i => sents.forEach((s, k) => s.classList.toggle("speaking", k === i)) })
      .then(() => { if (document.body.contains(btn)) hearReset(); });
  }
  async function readAloud(P) {
    if (ACTIVE) { ACTIVE.stop(); return; }
    if (!CAPS.mic || !CAPS.secure) { toast(micError()); return; }
    stopSpeaking(); hearReset();
    const mic = $("#micBtn"), label = $("#micLabel"), box = $("#passage"), canvas = $("#liveCanvas");
    $("#results").innerHTML = ""; markPassage(box, null, false); markedNow = -1;
    mic.classList.add("on"); setPip("listening");
    const ui = micUI(mic, label, { waiting: "Start reading! 👀", hearing: "Reading… 🎶", pause: "Finished? ✋" });
    const n = V.words(P.text).length;
    let lastMark = 0;
    const L = createListener({
      silence: 3, doneQuiet: .9, waitFor: 10, max: Math.min(180, Math.round(n * 1.2 + 20)),
      isComplete: l => { const a = V.alignWords(P.text, l.text()); return a.matched.lastIndexOf(true) >= n - 2 && a.score >= .5; },
      onState: ui.onState, onLive: (f, l) => { ui.onLive(f, l); drawLive(canvas, l.frames); },
      onWords: t => { const now = performance.now(); if (now - lastMark < 200) return; lastMark = now; markPassage(box, V.alignWords(P.text, t), false); }
    });
    ACTIVE = L;
    try { await L.start(); }
    catch (e) { ACTIVE = null; ui.reset("Tap & read"); setPip("idle"); toast(micError(e)); return; }
    const res = await L.done;
    if (ACTIVE === L) ACTIVE = null;
    if (!res || !document.body.contains(mic)) return;
    ui.reset("Tap & read again");
    evaluateReading(P, res);
  }
  function localReadingFeedback(sc, r, hasWords) {
    const cheer = hasWords && sc.coverage >= .95 && sc.accuracy >= .85 ? "You read the whole story, so clearly! 📚"
      : hasWords && sc.accuracy >= .9 ? "So many clear words! 🌟" : sc.sparkle >= .6 ? "What a storyteller voice! 🎭" : "Brave reading! I love listening to you! 🦜";
    const words = !hasWords ? "Pip can't check words in this browser, but your voice sounded great to me! 🦜"
      : sc.missed.length ? "Let's practise “" + sc.missed.slice(0, 3).join("”, “") + "”. Tap 🔊 to hear " + (sc.missed.length > 1 ? "them" : "it") + ", then 🎤 to try. 🐌"
      : sc.coverage < .6 ? "Try to read right to the end next time. You can do it! 🏁" : "I caught every word you read. Wow! 🌟";
    const tips = [];
    if (r.ok && r.flatShare > .5) tips.push([1 - r.flatShare, "Make your voice go up and down, like telling a story to a friend. 🎢"]);
    if (sc.phrasing === "choppy") tips.push([.3, "Read a few words together, then take a little breath at the full stop. 🌬️"]);
    if (sc.phrasing === "rushing") tips.push([.35, "Take a tiny breath at each full stop. A full stop means stop! 🛑"]);
    if (!sc.strongEnd) tips.push([.4, "Keep your voice strong right to the very end! 💪"]);
    if (sc.pace === "fast") tips.push([.5, "Slow down a little so every word can shine. 🐢"]);
    if (sc.pace === "slow" && sc.phrasing !== "choppy") tips.push([.55, "Try reading a bit smoother, like a gentle river. 🌊"]);
    if (r.ok && sc.sparkle < .55) tips.push([sc.sparkle, "Use a different voice for each person in the story! 🎭"]);
    tips.sort((a, b) => a[0] - b[0]);
    return { cheer, words, voice: tips.length ? tips[0][1] : "Make the questions go UP at the end, like a rocket! 🚀",
      challenge: choose(["Read it again like a TV news reporter! 📺", "Read it to your teddy like a bedtime story! 🧸", "Read it with a giant smile on your face! 😁", "Read it once more and beat your speed! ⏱️"]) };
  }
  const readFbItems = fb => `<div class="fb-item fb-cheer"><span class="ico">🌟</span><span>${esc(fb.cheer)}</span></div>
      <div class="fb-item fb-tip"><span class="ico">🗣️</span><span>${esc(fb.words)}</span></div>
      <div class="fb-item fb-voice"><span class="ico">🎵</span><span>${esc(fb.voice)}</span></div>
      <div class="fb-item fb-try"><span class="ico">🎯</span><span>${esc(fb.challenge)}</span></div>`;
  async function evaluateReading(P, res) {
    const r = V.analyseReading(res.frames, P.text), cands = res.candidates();
    const al = V.bestAlign(P.text, cands), hasWords = al.heardCount > 0;
    if (!r.ok && !hasWords) {
      setPip("idle");
      const msg = choose(["Squawk? I didn't hear any reading! Come closer and read nice and loud! 🦜", "Hmm, my feathers got in my ears! Try again, a bit louder! 🪶"]);
      $("#results").innerHTML = `<div class="card" style="margin-top:16px;text-align:center"><p class="bubble up" style="display:inline-block">${esc(msg)}</p></div>`;
      say(msg); return;
    }
    const sc = V.scoreReading(r, al, { level: P.lv });
    if (!hasWords) {                                         // no speech recognition: score the voice only
      sc.overall = .5 * sc.sparkle + .35 * sc.smooth + .15 * (sc.strongEnd ? 1 : .4);
      sc.stars = r.ok ? (sc.overall >= .78 ? 3 : sc.overall >= .5 ? 2 : 1) : 0;
    }
    markPassage($("#passage"), hasWords ? al : null, true);
    const prev = Object.assign({}, S.read[P.id] || {});
    S.read[P.id] = { best: Math.max(prev.best || 0, sc.stars), wcpm: sc.wcpm || prev.wcpm || 0, acc: hasWords ? Math.round(sc.accuracy * 100) : prev.acc, at: today(), n: (prev.n || 0) + 1 };
    S.tries++; addStars(sc.stars);
    renderReadingResults(P, r, sc, prev, hasWords);
    if (sc.stars === 3) { confetti(); setPip("happy"); await wait(1200); }
    let fb = localReadingFeedback(sc, r, hasWords), fromAI = false;
    if (CAPS.ai) {
      setPip("thinking");
      try {
        const d = await coach({ task: "reading", title: P.title, words: sc.total, coveragePct: hasWords ? Math.round(sc.coverage * 100) : null, accuracyPct: hasWords ? Math.round(sc.accuracy * 100) : null,
          missed: hasWords ? sc.missed.slice(0, 8) : [], wcpm: sc.wcpm, pace: sc.pace, pauses: r.pauses.length, longPauses: r.longPauses, sentences: r.sentences, phrasing: sc.phrasing,
          rangeSt: Math.round(r.rangeSt * 10) / 10, flatPct: Math.round(r.flatShare * 100), sparklePct: Math.round(sc.sparkle * 100), strongEnd: sc.strongEnd, stars: sc.stars }, 20000);
        if (d && d.cheer) { fb = { cheer: d.cheer, words: d.words || fb.words, voice: d.voice || fb.voice, challenge: d.challenge || fb.challenge }; fromAI = true; }
      } catch (e) { /* keep the local feedback */ }
    }
    const box = $("#fbList"); if (!box || !document.body.contains(box)) return;
    box.innerHTML = readFbItems(fb);
    $("#fbSource").textContent = fromAI ? "Pip's AI coach" : "Pip's quick check";
    say(fb.cheer + " " + fb.voice);
  }
  function renderReadingResults(P, r, sc, prev, hasWords) {
    const pct = v => Math.round(v * 100) + "%";
    const paceTxt = { slow: ["Take your time 🐢", ""], steady: ["Just right 👍", "good"], fast: ["Super speedy 🚀", "try"], unknown: ["", ""] }[sc.pace];
    const phr = { smooth: ["Nice breaths at the full stops", "good"], choppy: ["Lots of little stops. Join words together", "try"], rushing: ["Take a breath at each full stop", "try"], unknown: ["", ""] }[sc.phrasing];
    const shape = !r.ok ? "Pip couldn't see your voice shape" : r.flatShare > .5 ? "Some flat parts 🛣️" : r.rangeSt >= 5.5 ? "Storyteller voice! 🎭" : "Gentle hills 🌄";
    let vs = "First read! 🎉";
    if (prev.n) {
      const parts = [];
      if (hasWords && prev.acc != null) { const d = Math.round(sc.accuracy * 100) - prev.acc; parts.push((d >= 0 ? "+" : "") + d + "% clear words"); }
      if (sc.wcpm && prev.wcpm) { const d = sc.wcpm - prev.wcpm; parts.push((d >= 0 ? "+" : "") + d + " words a minute"); }
      vs = parts.length ? parts.join(" · ") : "Read again! 🔁";
    }
    const tile = (ico, name, val, sub, cls = "") => `<div class="tile"><span class="t-ico">${ico}</span><div><div class="t-name">${name}</div><div class="t-val">${val}</div>${sub ? `<div class="tag ${cls}">${esc(sub)}</div>` : ""}</div></div>`;
    $("#results").innerHTML = `<div class="results">
      <div class="card rings-card">
        <div class="stars-row" aria-label="${sc.stars} stars">${[1, 2, 3].map(k => `<span class="${k <= sc.stars ? "" : "off"}">⭐</span>`).join("")}</div>
        ${ringsSVG([[hasWords ? sc.accuracy : 0, "#33C99A"], [sc.sparkle, "#FFB547"], [sc.smooth, "#4FA8FF"]])}
        <div class="legend">
          <div><span><i style="background:#33C99A"></i>Clear words</span><b>${hasWords ? pct(sc.accuracy) : "not checked"}</b></div>
          <div><span><i style="background:#FFB547"></i>Story voice</span><b>${r.ok ? pct(sc.sparkle) : "–"}</b></div>
          <div><span><i style="background:#4FA8FF"></i>Smooth reading</span><b>${pct(sc.smooth)}</b></div>
        </div>
      </div>
      <div style="display:grid;gap:16px">
        <div class="card feedback-card">
          <div class="fb-pip">${pipHTML("mini-fb")}<div><h3>Pip says</h3><span class="small muted" id="fbSource">${CAPS.ai ? "thinking…" : "Pip's quick check"}</span></div></div>
          <div class="fb-list" id="fbList" aria-live="polite">${CAPS.ai ? '<div class="skeleton"></div><div class="skeleton" style="width:80%"></div><div class="skeleton" style="width:60%"></div>' : ""}</div>
        </div>
        <div class="tiles">
          ${tile("📚", "Words read", hasWords ? sc.correct + " / " + sc.total : "–", hasWords ? (sc.coverage >= .95 ? "The whole story!" : "You read " + pct(sc.coverage) + " of it") : "Word checking isn't available here", hasWords && sc.coverage >= .95 ? "good" : "")}
          ${tile("⏱️", "Speed", sc.wcpm ? sc.wcpm + " <small>words/min</small>" : Math.round(r.readSec) + " <small>seconds</small>", paceTxt[0], paceTxt[1])}
          ${tile("🌬️", "Pauses", r.pauses.length + (r.longPauses ? ` <small>(${r.longPauses} long)</small>` : ""), phr[0], phr[1])}
          ${tile("💪", "Strong to the end", sc.strongEnd ? "Yes!" : "Got quieter", sc.strongEnd ? "Loud and clear" : "Keep your voice up", sc.strongEnd ? "good" : "try")}
          ${tile("📈", "Since last time", "", vs)}
        </div>
        <div class="card contour">
          <div class="contour-label"><span>Your story voice</span><span class="tag ${r.ok && r.flatShare <= .5 ? "good" : ""}">${esc(shape)}</span></div>
          <canvas id="contourCanvas" class="tall" aria-label="Line showing how your voice went up and down while reading"></canvas>
          <p class="small muted" style="margin-top:8px">The line is your voice going up and down. Blue bands are your pauses, orange bands are long pauses.</p>
        </div>
        ${hasWords ? `<div class="card"><h3>${sc.missed.length ? "Tricky words" : "Tricky words: none! 🎉"}</h3>
          ${sc.missed.length ? `<p class="small muted" style="margin:4px 0 10px">Pip didn't catch these. Tap 🔊 to hear one, then 🎤 to say it.</p>
          <div class="chips">${sc.missed.slice(0, 8).map(w => `<div class="chip-word" data-w="${esc(w)}"><b>${esc(w)}</b><button class="say" aria-label="Hear ${esc(w)}">🔊</button><button class="try" aria-label="Say ${esc(w)}">🎤</button><span class="res" aria-live="polite"></span></div>`).join("")}</div>`
            : `<p class="small muted" style="margin-top:4px">Pip caught every word you read.</p>`}</div>` : ""}
        <div class="row"><button class="btn primary" id="againBtn">🎤 Read again</button><a class="btn ghost" href="#read">Another story</a></div>
      </div></div>`;
    if (!CAPS.ai) $("#fbList").innerHTML = "";
    requestAnimationFrame(() => requestAnimationFrame(() => $$(".rings .val").forEach(c => { c.style.strokeDashoffset = c.dataset.off; })));
    drawContour($("#contourCanvas"), r, r.pauses);
    $$(".chip-word").forEach(ch => {
      const w = ch.dataset.w;
      ch.querySelector(".say").onclick = () => { if (!ACTIVE) say(w, { rate: .8 }); };
      ch.querySelector(".try").onclick = e => tryWord(w, e.currentTarget, ch);
    });
    $("#againBtn").onclick = () => { window.scrollTo({ top: 0, behavior: "smooth" }); readAloud(P); };
    const top = $("#results").getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top, behavior: "smooth" });
  }
  async function tryWord(word, btn, chip) {
    if (ACTIVE) { ACTIVE.stop(); return; }
    if (!CAPS.mic || !CAPS.secure) { toast(micError()); return; }
    if (!CAPS.sr) { toast("This browser can't check words. Try Chrome, Edge or Safari."); return; }
    stopSpeaking();
    const out = chip.querySelector(".res"); btn.classList.add("on"); out.textContent = "👂"; chip.classList.remove("ok");
    const L = createListener({ max: 5, waitFor: 5, silence: 1.2, isComplete: l => V.bestAlign(word, l.candidates()).score >= 1 });
    ACTIVE = L;
    try { await L.start(); } catch (e) { ACTIVE = null; btn.classList.remove("on"); out.textContent = ""; toast(micError(e)); return; }
    const res = await L.done; if (ACTIVE === L) ACTIVE = null;
    btn.classList.remove("on"); if (!res || !document.body.contains(chip)) return;
    if (V.bestAlign(word, res.candidates()).score >= 1) { out.textContent = "✅"; chip.classList.add("ok"); say(choose(["Perfect!", "Yes! Super clear!", "Squawk! You got it!"])); }
    else { out.textContent = "🔁"; say("Almost! Listen: " + word + ". Now you try!"); }
  }

  /* ---------- stickers ---------- */
  VIEWS.stickers = () => {
    const have = Math.min(Math.floor(S.stars / C.STARS_PER_STICKER), C.stickers.length), into = S.stars % C.STARS_PER_STICKER;
    app.innerHTML = `<section class="view">
      <div class="practice-head"><a class="back" href="#home">‹ Home</a></div>
      <div class="card" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
        <div style="font-size:54px">⭐</div><div style="flex:1;min-width:200px"><h2>${S.stars} stars</h2>
        <p class="muted" style="margin:4px 0 10px">${have >= C.stickers.length ? "You collected every sticker! 🎉" : "Every " + C.STARS_PER_STICKER + " stars unlocks a sticker. " + (C.STARS_PER_STICKER - into) + " to go!"}</p>
        <div class="meter"><i style="width:${have >= C.stickers.length ? 100 : into / C.STARS_PER_STICKER * 100}%"></i></div></div></div>
      <div class="section-title"><h2>My stickers</h2><span class="muted small">${have} / ${C.stickers.length}</span></div>
      <div class="sticker-grid">${C.stickers.map((s, k) => k < have ? `<div class="sticker" title="Sticker ${k + 1}">${s}</div>` : `<div class="sticker locked" aria-label="Locked sticker">🔒</div>`).join("")}</div></section>`;
  };

  /* ---------- grown-ups corner ---------- */
  let GU_OK = false;
  VIEWS.grownups = () => {
    if (!GU_OK) {
      const a = 3 + Math.floor(Math.random() * 7), b = 4 + Math.floor(Math.random() * 6);
      app.innerHTML = `<section class="view gate card"><div style="font-size:44px">🔐</div><h2>Grown-ups only</h2><p class="muted" style="margin:6px 0 16px">What is ${a} × ${b}?</p>
        <form id="gateF"><input class="field" id="gateIn" inputmode="numeric" autocomplete="off" aria-label="Answer"><button class="btn primary" style="width:100%;margin-top:12px">Open</button></form>
        <p class="small" style="margin-top:14px"><a href="#home" style="text-decoration:underline">Back to Pip</a></p></section>`;
      $("#gateF").onsubmit = e => { e.preventDefault(); if (parseInt($("#gateIn").value, 10) === a * b) { GU_OK = true; VIEWS.grownups(); } else { toast("Not quite. Ask a grown-up! 🙂"); $("#gateIn").value = ""; } };
      return;
    }
    const st = (ok, wait) => ok == null || wait ? '<span class="status wait">Checking</span>' : ok ? '<span class="status ok">Ready</span>' : '<span class="status off">Not available</span>';
    const nv = englishVoices().length;
    app.innerHTML = `<section class="view gu">
      <div class="practice-head"><a class="back" href="#home">‹ Back to Pip</a><b>Grown-ups corner</b></div>
      <div class="card"><h3>Setup check</h3><ul class="check">
        <li><span>🎤</span><span><b>Microphone</b><br><span class="small muted">${CAPS.secure ? "Your browser will ask for permission the first time your child taps the microphone." : "The page must be opened over https for the microphone to work."}</span></span>${st(CAPS.mic && CAPS.secure)}</li>
        <li><span>🗣️</span><span><b>Word checking</b> (speech recognition)<br><span class="small muted">${CAPS.sr ? "Uses the browser's built-in speech recognition." : "This browser has none. Pip still scores voice sparkle and loudness. Chrome, Edge or Safari add word checking."}</span></span>${st(CAPS.sr)}</li>
        <li><span>🦜</span><span><b>Pip's voice</b><br><span class="small muted">${CAPS.neural ? (S.voice === "device" ? "A natural voice is available but switched off below. Using the device voice." : "Natural voice, made online by Cloudflare Workers AI. The device voice is the backup.")
          : (CAPS.neural === false ? "The natural voice is not set up on the server, so Pip uses the device voice. " : "") + (nv ? nv + " English voices on this device." : "No English voice found on this device. Install one in the device settings.")}</span></span>${st(CAPS.neural || (CAPS.tts && nv > 0), CAPS.neural == null)}</li>
        <li><span>✨</span><span><b>AI coach</b> (feedback and chat)<br><span class="small muted">${CAPS.ai ? "Connected." : CAPS.ai === false ? "Not available right now. Pip uses built-in tips instead, and chat uses ready-made questions." : ""}</span></span>${st(CAPS.ai, CAPS.ai == null)}</li>
        <li><span>💾</span><span><b>Progress saving</b><br><span class="small muted">${storageWorks() ? "Saved in this browser on this device." : "This browser cannot save progress (private mode or blocked storage)."}</span></span>${st(storageWorks())}</li>
      </ul>
      <div class="row" style="margin-top:16px"><button class="btn small sky" id="micTest">🎤 Test the microphone (4 s)</button><button class="btn small ghost" id="voiceTest">🔊 Test Pip's voice</button><span class="small" id="micTestOut" aria-live="polite"></span></div></div>

      <div class="card"><h3>Child settings</h3>
        <div class="row"><input class="field" id="setName" maxlength="20" style="max-width:260px;text-align:left" value="${esc(S.name)}" placeholder="First name (optional)" aria-label="Child's first name"></div>
        <p class="small muted" style="margin:10px 0 6px">Age band (sets the sentences and how Pip talks)</p>
        <div class="seg" id="setAge">${["4-6", "7-9", "10-12"].map(k => `<button data-v="${k}" aria-pressed="${S.age === k}">${k}</button>`).join("")}</div>
        <p class="small muted" style="margin:14px 0 6px">Pip's talking speed</p>
        <div class="seg" id="setRate">${[[.8, "Slow"], [1, "Normal"], [1.15, "Fast"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${S.rate === v}">${l}</button>`).join("")}</div>
        <p class="small muted" style="margin:14px 0 6px">Pip's voice</p>
        <div class="seg" id="setVoice">${[["natural", "Natural (online)"], ["device", "This device"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${(S.voice || "natural") === v}">${l}</button>`).join("")}</div>
        <div class="row" style="margin-top:18px"><button class="btn small" id="saveSet">Save</button><button class="btn small ghost" id="resetAll">Reset all progress</button></div></div>

      <div class="card"><h3>How Pip listens and scores</h3>
        <p><b>Clear words</b> compares what the browser's speech recognition heard with the sentence. Recognition often mishears children and non-native accents, so a missed word is shown as “not caught”, never as wrong.</p>
        <p><b>Sparkle</b> measures how much your child's voice moves up and down (pitch range, in semitones) and whether it rises or falls at the end, as English questions and statements usually do. In <b>Voice Actor</b> it measures how well they act the feeling, for example flat on purpose for the robot.</p>
        <p><b>Loud &amp; proud</b> is an approximate loudness level. Microphones differ, so treat it as a rough guide.</p>
        <p><b>When Pip stops listening:</b> Pip stops by itself when your child has finished, after a short silence (longer for younger children) or sooner once every word of the sentence has been heard. The red button stops it at any time.</p>
        <p><b>Read Aloud</b> follows the text while your child reads and then shows: which words were caught, words read correctly per minute, pauses compared with the full stops and commas in the text, flat stretches where the voice hardly moves, and whether the voice fades towards the end. Unread parts are not counted as mistakes. These are practice indicators, not reading-age norms.</p>
        <p class="small muted">The measurements are taken on this device and turned into scores with simple teaching rules, not clinical norms. Pip is a practice buddy, not a speech or language assessment. If you are worried about your child's speech or language development, talk to a speech and language professional.</p></div>

      <div class="card"><h3>Privacy</h3><ul class="plain">
        <li>Pip Talk does not record, save or upload your child's voice. Pitch and loudness are measured live in this browser.</li>
        <li>To turn speech into words, the browser's own speech recognition is used. In Chrome and Edge this sends the audio to the browser maker's online service (Google or Microsoft). Safari may use Apple's service or the device.</li>
        <li>For AI feedback and chat, only text is sent through our server to an external AI service (DeepRelay): the sentence, the words that were heard, the voice measurements as numbers, and the age band. Your child's name is never sent.</li>
        <li>Pip's natural voice: the text Pip is about to say (never your child's voice) is sent to our server, which turns it into speech with Cloudflare Workers AI. Choose "This device" above to keep Pip's speech on the device.</li>
        <li>Progress, stars, the name and any texts you add to Read Aloud stay in this browser on this device. Clearing browser data erases them.</li></ul></div>

      <div class="card"><h3>Getting the most out of Pip</h3><ul class="plain">
        <li>Use Chrome or Edge on a computer or Android, or Safari on an iPhone or iPad. Allow the microphone when asked.</li>
        <li>A quiet room helps. Sit nearby, about an arm's length from the device.</li>
        <li>Ten minutes a day works better than one long session a week. Celebrate the effort, not the score.</li>
        <li>Try <b>Voice Actor</b> together: talking like a robot, then like an excited child, makes the difference in intonation easy to hear.</li>
        <li>The AI chat has child-safety rules, but no AI is perfect. Stay close while your child chats.</li></ul></div>
      </section>`;
    let age = S.age, rate = S.rate, voice = S.voice || "natural";
    $$("#setAge button").forEach(b => b.onclick = () => { age = b.dataset.v; $$("#setAge button").forEach(x => x.setAttribute("aria-pressed", x === b)); });
    $$("#setRate button").forEach(b => b.onclick = () => { rate = +b.dataset.v; $$("#setRate button").forEach(x => x.setAttribute("aria-pressed", x === b)); S.rate = rate; say("Hello! I'm Pip!"); });
    $$("#setVoice button").forEach(b => b.onclick = () => { voice = b.dataset.v; S.voice = voice; $$("#setVoice button").forEach(x => x.setAttribute("aria-pressed", x === b)); say("Hi! I'm Pip! Let's read a story together!"); });
    $("#voiceTest").onclick = () => say("Hi! I'm Pip! Is this question going up? Yes, it is!");
    $("#saveSet").onclick = () => { S.name = $("#setName").value.replace(/[^\p{L}\p{M} '-]/gu, "").trim().slice(0, 20); S.age = age; S.rate = rate; S.voice = voice; save(); toast("Saved! ✅"); };
    $("#resetAll").onclick = () => { if (confirm("Erase all stars, stickers and progress on this device?")) { S = fresh(); save(); GU_OK = false; go("home"); } };
    $("#micTest").onclick = async () => {
      const out = $("#micTestOut"); if (ACTIVE) return;
      if (!CAPS.mic || !CAPS.secure) { out.textContent = micError(); return; }
      out.textContent = "Listening… say “Hello Pip, how are you?”";
      const L = createListener({ silence: 99, max: 4, waitFor: 99 }); ACTIVE = L;
      try { await L.start(); } catch (e) { ACTIVE = null; out.textContent = micError(e); return; }
      const r = await L.done; ACTIVE = null; if (!r) return;
      const m = V.analyse(r.frames), level = m.levelDb > -99 ? Math.round(m.levelDb) + " dB" : "silent";
      out.innerHTML = `Voice level: <b>${level}</b> · Pitch: <b>${m.ok ? Math.round(m.medianF0) + " Hz" : "not detected"}</b> · Words: <b>${esc(r.text() || (CAPS.sr ? "none caught" + (r.srError ? " (" + r.srError + ")" : "") : "not supported"))}</b>`;
    };
  };

  /* ---------- boot ---------- */
  document.body.insertAdjacentHTML("afterbegin", PIP_DEFS);
  $("#brandMark").innerHTML = pipSVG("Pip");
  try { if (CAPS.tts) { speechSynthesis.getVoices(); speechSynthesis.addEventListener && speechSynthesis.addEventListener("voiceschanged", () => {}); } } catch (e) {}
  checkAI().then(() => { if (/^#?(grownups|chat)$/.test(location.hash.replace("#", "")) && (location.hash !== "#grownups" || GU_OK)) route(); });
  route();
})();
