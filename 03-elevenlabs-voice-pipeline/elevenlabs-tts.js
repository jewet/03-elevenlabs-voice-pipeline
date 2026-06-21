/**
 * elevenlabs-tts.js
 *
 * Converts text into a voiced MP3 using the ElevenLabs Text-to-Speech API.
 * Voice settings (stability, similarity_boost, style) are tuned for natural,
 * non-robotic delivery on long-form content rather than left at defaults.
 *
 * Usage:
 *   node elevenlabs-tts.js "Text to convert to speech"
 *
 * Requires (in .env):
 *   ELEVENLABS_API_KEY=your-api-key
 *   VOICE_ID=your-chosen-voice-id
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');

// --- Tunable voice settings -------------------------------------------------
// See README.md for what each of these controls.
const VOICE_SETTINGS = {
  stability: 0.45,
  similarity_boost: 0.8,
  style: 0.3,
  use_speaker_boost: true
};

const MODEL_ID = 'eleven_multilingual_v2';
const MAX_CHARS_PER_REQUEST = 4500; // safety margin under ElevenLabs' limit

/**
 * Splits long text into chunks that stay under the API's per-request
 * character limit, breaking on sentence boundaries where possible so
 * audio doesn't cut off mid-word.
 */
function chunkText(text, maxChars = MAX_CHARS_PER_REQUEST) {
  if (text.length <= maxChars) return [text];

  const sentences = text.match(/[^.!?]+[.!?]+|\S+$/g) || [text];
  const chunks = [];
  let current = '';

  for (const sentence of sentences) {
    if ((current + sentence).length > maxChars) {
      if (current) chunks.push(current.trim());
      current = sentence;
    } else {
      current += sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());

  return chunks;
}

/**
 * Calls the ElevenLabs API for a single chunk of text and returns the
 * raw audio as a Buffer.
 */
async function synthesizeChunk(text, apiKey, voiceId) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg'
    },
    body: JSON.stringify({
      text,
      model_id: MODEL_ID,
      voice_settings: VOICE_SETTINGS
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `ElevenLabs API error (${response.status}): ${errorBody}`
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Synthesizes full text (chunking if needed) and writes the result to disk.
 * Includes basic retry logic since TTS APIs occasionally hit transient
 * rate limits.
 */
async function synthesizeToFile(text, outputPath, { retries = 2 } = {}) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.VOICE_ID;

  if (!apiKey || !voiceId) {
    throw new Error(
      'Missing ELEVENLABS_API_KEY or VOICE_ID — check your .env file'
    );
  }

  const chunks = chunkText(text);
  const audioBuffers = [];

  for (const [i, chunk] of chunks.entries()) {
    let attempt = 0;
    while (true) {
      try {
        console.log(
          `Synthesizing chunk ${i + 1}/${chunks.length} (${chunk.length} chars)...`
        );
        const buffer = await synthesizeChunk(chunk, apiKey, voiceId);
        audioBuffers.push(buffer);
        break;
      } catch (err) {
        attempt++;
        if (attempt > retries) throw err;
        console.warn(`  Retry ${attempt}/${retries} after error: ${err.message}`);
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  }

  const finalBuffer = Buffer.concat(audioBuffers);
  fs.writeFileSync(outputPath, finalBuffer);
  console.log(`Saved ${chunks.length} chunk(s) -> ${outputPath}`);
  return outputPath;
}

module.exports = { chunkText, synthesizeChunk, synthesizeToFile, VOICE_SETTINGS };

/* ---------------------------------------------------------------------- */
/* CLI entrypoint                                                          */
/* ---------------------------------------------------------------------- */
if (require.main === module) {
  const text = process.argv.slice(2).join(' ');
  if (!text) {
    console.error('Usage: node elevenlabs-tts.js "Text to convert to speech"');
    process.exit(1);
  }

  const outputPath = path.join(__dirname, 'output.mp3');

  synthesizeToFile(text, outputPath).catch((err) => {
    console.error('Failed to synthesize audio:', err.message);
    process.exit(1);
  });
}
