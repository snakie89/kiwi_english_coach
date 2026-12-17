# Pip Talk

An English speaking coach for children aged 4 to 12. Pip, a cartoon parrot, says a sentence, listens to the child say it, and gives friendly feedback on three things:

- **Clear words**: what the browser's speech recognition heard, compared leniently with the sentence.
- **Sparkle (intonation)**: how much the voice moves up and down, and whether it rises at the end of yes/no questions and falls at the end of statements. A flat, robot-like voice scores low; a lively voice scores high.
- **Loud & proud**: an approximate loudness level.

Three more parts:

- **Read Aloud**: the child reads a whole paragraph or story (9 built-in texts over 3 levels, or up to 5 texts a grown-up pastes in). Pip follows along word by word, then reports clear words, words correct per minute, pauses against the punctuation, flat stretches, whether the voice fades at the end, and the tricky words, each with a 🔊 hear / 🎤 try button.
- **Natural voice**: Pip speaks with a neural voice made by Cloudflare Workers AI (`POST /api/tts`). If that is not set up or fails, the device's own voice takes over, choosing its most natural English voice.
- **Stops by itself**: the microphone stops when the child has finished, after a short silence (1.8 s for ages 4–6, 1.5 s for 7–9, 1.3 s for 10–12) or after 0.6 s once every word of the sentence has been heard. A ring on the button fills while Pip waits to be sure.

An AI coach (DeepRelay) turns those measurements into one praise, one concrete tip and one playful challenge, and runs a short spoken chat ("Chat with Pip") with gentle sentence corrections. Without the AI, the app still works with built-in tips and questions.

Same architecture as ExecEnglish: a static site in `public/` served by a Cloudflare Worker (`src/worker.js`) that keeps the DeepRelay key on the server.

## How intonation is measured

DeepRelay reads text only; it cannot hear audio. So the browser measures the voice itself (`public/voice.js`):

1. The microphone stream goes to a Web Audio `AnalyserNode`. Each frame (~43 ms) gets a loudness value and a pitch estimate from a McLeod-style pitch tracker (80–800 Hz, which covers children's voices).
2. After the child stops (it stops automatically after a short silence), the frames become measurements: pitch range in semitones, loudness and loudness variation, and the pitch movement in the final syllable.
3. `score()` turns these into 0–100 scores with simple teaching rules (for example, under ~3 semitones of range counts as flat, ~8 or more as very lively). **These thresholds are heuristics for practice, not clinical norms.**
4. Only the numbers, the target sentence and the recognised words go to the AI coach.

**Read Aloud** adds (`analyseReading`, `scoreReading`): pauses of 0.35 s or more (1.5 s or more counts as long) compared with the number of sentences and commas, the share of 2.5-second windows where the pitch moves less than 2.5 semitones (flat stretches), and the loudness of the last third against the first third. Words are matched in order from the start of the text, so a child who stops halfway is scored on the part they read; the rest is shown as unread, not wrong. Words per minute counts only words that were caught. Pace bands (20–80, 40–120, 60–150 words a minute by age band) are practice heuristics, not reading norms.

**Finishing detection** (`createListener` in `app.js`): the noise floor keeps adapting, the "still talking" threshold follows the child's own speaking level, and a quiet but still voiced sound counts as talking, so a soft last word does not cut the child off. When the browser's speech recognition ends on its own (it does, every so often), it is restarted, up to 20 times per turn.

In **Voice Actor** the target changes: the robot should be flat, the giant deep and slow, the mouse high, and "surprised" should rise at the end. Contrasting these makes intonation easy for children to hear.

## Known limits (verify on real devices)

- Speech recognition is less accurate for children and non-native accents. Pip therefore shows missed words as "not caught", never as wrong.
- Word checking needs a browser with speech recognition: Chrome or Edge (computer or Android) or Safari (iPhone, iPad, Mac). Firefox has none; the voice measurements still work there.
- The app runs the pitch analysis and speech recognition at the same time. This works in desktop Chrome. On some phones the two may compete for the microphone; if so, the app still scores the voice and says it could not catch the words. Test on the phones your learners use.
- Loudness depends on the microphone and the device, so it is a rough guide.
- The natural voice depends on Cloudflare Workers AI. The model names (`@cf/deepgram/aura-1`, speaker `luna`, fallback `@cf/myshell-ai/melotts`) and their pricing were not checked against a live Cloudflare account; check them in the Workers AI catalogue before launch, and watch usage. Each new sentence is one model call. The Worker caches audio with the Cache API, but that cache may not work on a `workers.dev` address (it does on a custom domain), so plan for one call per sentence spoken.
- Finishing detection is tuned with a synthetic voice. Very hesitant readers may still be stopped early in Read Aloud (3 s of silence); continuing an interrupted reading is not supported yet, so they re-read from the start.
- Testing so far used Chromium with a synthetic voice and a stubbed recogniser and AI, not real children.

## Privacy

- Pip Talk does not record, store or upload audio. Pitch and loudness are measured live in the browser.
- The browser's speech recognition may send audio to the browser maker's service (Google in Chrome, Microsoft in Edge, Apple or on-device in Safari).
- For AI feedback and chat, the Worker sends text only to DeepRelay: the sentence, the recognised words, voice measurements as numbers, and the age band. The child's name is never sent.
- Natural voice: the text Pip is about to say (never the child's voice) goes to the Worker, which turns it into speech with Cloudflare Workers AI. Grown-ups can switch to the device voice in the Grown-ups corner.
- Progress (stars, stickers, name, age band, reading results, added texts) stays in the browser's localStorage.

## Child safety in the AI

The page cannot send its own prompts. `POST /api/coach` accepts only three tasks (`feedback`, `chat`, `reading`) with validated, length-capped fields, and the Worker writes the system prompt itself. The prompt keeps Pip gentle and age-appropriate, forbids asking for personal details, and tells a child who says they are hurt or unsafe to talk to a trusted grown-up. Links are stripped from replies. Same-origin requests only; 20 requests per minute per visitor.

## Deploy (Cloudflare Workers)

1. Workers & Pages → Create → Import a repository → this repo. Worker name: `kiwi-english-coach` (must match `wrangler.jsonc`). Build command: none. Deploy command: `npx wrangler deploy`.
2. Worker → Settings → Variables and Secrets (runtime, **not** Build): add secret `DEEPRELAY_API_KEY`. Optional: `DEEPRELAY_MODEL` (default `deepseek-v4.1-flash`), `DEEPRELAY_BASE`.
3. Natural voice: `wrangler.jsonc` already binds Workers AI as `AI`; no key is needed. Workers AI must be available on the account (it has a free daily allowance, then paid usage).
4. Check: `https://kiwi-english-coach.<your-subdomain>.workers.dev/api/coach` should return `{"ok":true,"tts":true}`. `tts:false` means Pip uses the device voice.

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
| `public/app.js` | Views (home, missions, Read Aloud, chat, stickers, grown-ups), Pip, natural voice with device fallback, listening and finishing detection, AI calls |
| `public/voice.js` | Pitch tracking, measurements, scores, reading analysis, word matching (also used by the tests) |
| `public/content.js` | 7 missions × 3 age levels, Voice Actor feelings, chat topics, Read Aloud passages, stickers |
| `src/worker.js` | `/api/coach`: prompts, validation, safety rules, rate limit, DeepRelay call. `/api/tts`: Workers AI speech with fallback model, cache and rate limit |
