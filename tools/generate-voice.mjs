// Generate announcer clips ahead of time with ElevenLabs (or skip lines you've recorded yourself).
// The API key stays on YOUR computer in an environment variable; it never goes into the game.
//
//   ELEVENLABS_API_KEY=... ELEVENLABS_VOICE_ID=... node tools/generate-voice.mjs [--only kobe_goal,hit] [--limit 20]
//
// Output: voice/<line_id>.mp3  (e.g. voice/kobe_goal_1.mp3)
// It also writes voice/manifest.json; publish the voice/ folder with the site and every visitor hears the clips.
// Only use a voice the owner has authorized (for example, Joey's own cloned voice).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const D = require('../js/data.js');

const key = process.env.ELEVENLABS_API_KEY, voice = process.env.ELEVENLABS_VOICE_ID;
if (!key || !voice) { console.error('Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID first.'); process.exit(1); }
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const limit = args.includes('--limit') ? +args[args.indexOf('--limit') + 1] : Infinity;
const outDir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'voice');
fs.mkdirSync(outDir, { recursive: true });

const lines = [];
for (const [group, arr] of Object.entries(D.COMMENTARY)) {
  if (group === '__count') continue;
  if (only && !only.some(o => group === o || group.startsWith(o + '_'))) continue;
  for (const l of arr) lines.push(l);
}
const todo = lines.filter(l => !fs.existsSync(path.join(outDir, l.id + '.mp3'))).slice(0, limit);
const format = process.env.ELEVENLABS_FORMAT || 'mp3_44100_64';
let made = 0, failed = 0;
async function makeOne(l) {
  // placeholders like {player} are spoken generically
  const text = l.text.replace(/\{player\}/g, 'the kid').replace(/\{team\}/g, 'the home team').replace(/\{opp\}/g, 'the visitors').replace(/\{\w+\}/g, '');
  const spoken = D.sayable(text);
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=${format}`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text: spoken, model_id: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2' })
    });
    if (res.ok) { fs.writeFileSync(path.join(outDir, l.id + '.mp3'), Buffer.from(await res.arrayBuffer())); made++; console.log(`saved ${l.id} (${made}/${todo.length})`); return; }
    const body = await res.text();
    if (res.status === 429 || res.status >= 500) { await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); continue; }
    console.error(l.id, res.status, body.slice(0, 300)); failed++; return;
  }
  failed++; console.error(l.id, 'gave up after retries');
}
// A few at a time (ElevenLabs limits concurrent requests by plan).
const workers = +(process.env.ELEVENLABS_PARALLEL || 3);
let next = 0;
await Promise.all(Array.from({ length: workers }, async () => { while (next < todo.length) await makeOne(todo[next++]); }));
if (failed) console.error(`${failed} lines failed; run again to retry just those.`);
// List every clip so the website plays them for everyone (voice/manifest.json).
const all = fs.readdirSync(outDir).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)).sort();
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(all));
console.log(`Done. ${made} new clips in ${outDir} (${all.length} total, manifest updated)`);
