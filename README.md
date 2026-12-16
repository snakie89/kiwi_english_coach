# Pip Talk

An English speaking coach for children aged 4 to 12. Pip, a cartoon parrot, says a sentence, listens to the child say it, and gives friendly feedback on three things:

- **Clear words**: what the browser's speech recognition heard, compared leniently with the sentence.
- **Sparkle (intonation)**: how much the voice moves up and down, and whether it rises at the end of yes/no questions and falls at the end of statements. A flat, robot-like voice scores low; a lively voice scores high.
- **Loud & proud**: an approximate loudness level.

An AI coach (DeepRelay) turns those measurements into one praise, one concrete tip and one playful challenge, and runs a short spoken chat ("Chat with Pip") with gentle sentence corrections. Without the AI, the app still works with built-in tips and questions.

Same architecture as ExecEnglish: a static site in `public/` served by a Cloudflare Worker (`src/worker.js`) that keeps the DeepRelay key on the server.

## How intonation is measured

DeepRelay reads text only; it cannot hear audio. So the browser measures the voice itself (`public/voice.js`):

1. The microphone stream goes to a Web Audio `AnalyserNode`. Each frame (~43 ms) gets a loudness value and a pitch estimate from a McLeod-style pitch tracker (80–800 Hz, which covers children's voices).
2. After the child stops (it stops automatically after a short silence), the frames become measurements: pitch range in semitones, loudness and loudness variation, and the pitch movement in the final syllable.
3. `score()` turns these into 0–100 scores with simple teaching rules (for example, under ~3 semitones of range counts as flat, ~8 or more as very lively). **These thresholds are heuristics for practice, not clinical norms.**
4. Only the numbers, the target sentence and the recognised words go to the AI coach.

In **Voice Actor** the target changes: the robot should be flat, the giant deep and slow, the mouse high, and "surprised" should rise at the end. Contrasting these makes intonation easy for children to hear.

## Known limits (verify on real devices)

- Speech recognition is less accurate for children and non-native accents. Pip therefore shows missed words as "not caught", never as wrong.
- Word checking needs a browser with speech recognition: Chrome or Edge (computer or Android) or Safari (iPhone, iPad, Mac). Firefox has none; the voice measurements still work there.
- The app runs the pitch analysis and speech recognition at the same time. This works in desktop Chrome. On some phones the two may compete for the microphone; if so, the app still scores the voice and says it could not catch the words. Test on the phones your learners use.
- Loudness depends on the microphone and the device, so it is a rough guide.
- Testing so far used Chromium with a synthetic voice and a stubbed recogniser and AI, not real children.

## Privacy

- Pip Talk does not record, store or upload audio. Pitch and loudness are measured live in the browser.
- The browser's speech recognition may send audio to the browser maker's service (Google in Chrome, Microsoft in Edge, Apple or on-device in Safari).
- For AI feedback and chat, the Worker sends text only to DeepRelay: the sentence, the recognised words, voice measurements as numbers, and the age band. The child's name is never sent.
- Progress (stars, stickers, name, age band) stays in the browser's localStorage.

## Child safety in the AI

The page cannot send its own prompts. `POST /api/coach` accepts only two tasks (`feedback`, `chat`) with validated, length-capped fields, and the Worker writes the system prompt itself. The prompt keeps Pip gentle and age-appropriate, forbids asking for personal details, and tells a child who says they are hurt or unsafe to talk to a trusted grown-up. Links are stripped from replies. Same-origin requests only; 20 requests per minute per visitor.

## Deploy (Cloudflare Workers)

1. Workers & Pages → Create → Import a repository → this repo. Worker name: `kiwi-english-coach` (must match `wrangler.jsonc`). Build command: none. Deploy command: `npx wrangler deploy`.
2. Worker → Settings → Variables and Secrets (runtime, **not** Build): add secret `DEEPRELAY_API_KEY`. Optional: `DEEPRELAY_MODEL` (default `deepseek-v4.1-flash`), `DEEPRELAY_BASE`.
3. Check: `https://kiwi-english-coach.<your-subdomain>.workers.dev/api/coach` should return `{"ok":true}`.

## Develop and test

```bash
node test/voice.test.js
```

```bash
node test/worker.test.mjs
```

Both use Node only, with no dependencies. To try the page locally without the Worker, serve `public/` with any static server: AI features switch off and the built-in tips are used.

## Files

| File | What it does |
|---|---|
| `public/index.html`, `styles.css` | Page shell and the light, Apple-style design |
| `public/app.js` | Views (home, missions, chat, stickers, grown-ups), Pip, text-to-speech, listening, AI calls |
| `public/voice.js` | Pitch tracking, measurements, scores, word matching (also used by the tests) |
| `public/content.js` | 7 missions × 3 age levels, Voice Actor feelings, chat topics, stickers |
| `src/worker.js` | `/api/coach`: prompts, validation, safety rules, rate limit, DeepRelay call |
