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
let made = 0;
for (const l of lines) {
  if (made >= limit) break;
  const file = path.join(outDir, l.id + '.mp3');
  if (fs.existsSync(file)) continue;
  // placeholders like {player} are spoken generically
  const text = l.text.replace(/\{player\}/g, 'the kid').replace(/\{team\}/g, 'the home team').replace(/\{opp\}/g, 'the visitors').replace(/\{\w+\}/g, '');
  const spoken = D.sayable(text);
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text: spoken, model_id: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2', voice_settings: { stability: 0.35, similarity_boost: 0.8, style: 0.6 } })
  });
  if (!res.ok) { console.error(l.id, res.status, await res.text()); break; }
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  made++; console.log('saved', l.id);
}
// List every clip so the website plays them for everyone (voice/manifest.json).
const all = fs.readdirSync(outDir).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)).sort();
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(all));
console.log(`Done. ${made} new clips in ${outDir} (${all.length} total, manifest updated)`);
