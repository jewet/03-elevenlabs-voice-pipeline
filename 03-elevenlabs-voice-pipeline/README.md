# Text-to-Voice Content Pipeline (ElevenLabs)

An automation that takes written content (a blog post, script, or announcement) and turns
it into a polished voiceover automatically — built as both an n8n workflow and a
standalone Node.js script, so it can run inside n8n or as a CLI tool.

## Why this exists

Voice content is expensive to produce manually. This pipeline removes the recording step
entirely: drop in text, get back a studio-quality MP3, with voice settings tuned for
natural delivery rather than the flat "robotic TTS" sound.

## Architecture (n8n version)

```
Webhook / Schedule Trigger (new content ready)
   -> Function: chunk text if it exceeds ElevenLabs' per-request limit
   -> HTTP Request: POST to ElevenLabs Text-to-Speech API
   -> Function: handle returned binary audio
   -> Write Binary File / Upload to Drive
   -> Slack: notify with the file link
```

## Files

- `workflow.json` — importable n8n workflow
- `elevenlabs-tts.js` — standalone Node.js script doing the same thing outside n8n,
  useful for local testing or for embedding in another backend service
- `.env.example` — required environment variables

## Voice settings explained

ElevenLabs exposes three tuning parameters this pipeline sets explicitly rather than
leaving at default, because the default often sounds flat for long-form content:

| Parameter         | What it controls                                   | Value used here |
|--------------------|-----------------------------------------------------|------------------|
| `stability`        | Lower = more expressive/varied, higher = more monotone but consistent | `0.45` (some expressiveness, still reliable) |
| `similarity_boost`  | How closely it sticks to the original voice's timbre | `0.8` (high fidelity to the cloned/chosen voice) |
| `style`            | Exaggeration of the voice's natural style/emotion    | `0.3` (subtle, avoids overacting) |

These are exposed as constants at the top of `elevenlabs-tts.js` and as parameters in the
n8n HTTP Request node body, so they're easy to A/B test per use case (e.g. a podcast intro
wants more `style`, an IVR phone prompt wants near-zero).

## Running the standalone script

```bash
npm install dotenv   # Node 18+ has fetch built in, no other deps needed
cp .env.example .env   # add your ELEVENLABS_API_KEY and VOICE_ID
node elevenlabs-tts.js "Welcome to this week's automation roundup."
```

Output: an `output.mp3` file in the same folder.

## Running the n8n version

1. Import `workflow.json`.
2. Add an HTTP Header Auth credential with header `xi-api-key: <your ElevenLabs key>`.
3. Set your `voice_id` in the HTTP Request node URL.
4. Trigger via webhook with `{ "text": "..." }`, or swap the trigger for a Schedule node
   to pull unvoiced content from a CMS/Airtable on a timer.

## Extending it

- Add a Speech-to-Speech step upstream (ElevenLabs STS) to re-voice an existing rough
  recording instead of starting from text.
- Use the ElevenLabs Projects API to batch an entire multi-chapter script into one job
  instead of looping single requests.
- Add Whisper (STT) as a QA step: transcribe the generated audio back to text and diff
  it against the source to catch mispronunciations before publishing.
