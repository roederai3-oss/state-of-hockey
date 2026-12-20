# State of Hockey — 3v3
**Minnesota Hockey. Zero Chill.**

A 3D arcade 3-on-3 hockey game for phones (landscape) and desktop browsers. Cartoon big-head players, all 32 associations, the Maple Grove Crimson final boss, Kobe Roeder as the best player in the game, and Joey Roeder on the call.

No build step, no backend, no account, no API keys in the game. Plain HTML/CSS/JavaScript + Three.js (bundled in `vendor/`).

---

## Play it on an iPhone
1. Open the game link in Safari.
2. Turn the phone sideways (landscape).
3. Tap anywhere once to turn on sound (iPhones require a tap before audio).
4. Optional: Share → **Add to Home Screen** for a full-screen app icon (works when the game is hosted on your own website, see "Deploy").

**Controls**
| | With the puck | Without the puck |
|---|---|---|
| Left thumb (drag anywhere on the left) | Skate | Skate |
| **A** (red) | Tap = wrist shot · Hold = slap shot | Body check · Tap as a pass arrives = one-timer |
| **B** (blue) | Pass (aims where you push the stick) | Switch player · "Call" for a pass |
| **C** (yellow) | Deke / spin move | Poke check |
| **Turbo** (green) | Speed burst | Speed burst |

Keyboard: WASD/arrows, J or Space = A, K = B, L = C, Shift = Turbo, Esc = pause, Enter = skip celebration.

## Run it locally
```bash
npm install           # only needed for tests
npm run serve         # then open http://localhost:8765
npm test              # unit tests (core rules)
npm run test:browser  # browser smoke test + 8 simulated full games (needs Playwright + Chromium)
```
Any static web server works (the game is just files).

## Deploy (free)
Upload the folder to any static host (Netlify drop, GitHub Pages, Cloudflare Pages, Vercel). On your own HTTPS site the service worker (`sw.js`) caches the game so it **plays offline** and **Add to Home Screen** gives a full-screen app.

---

## Development checklist

### Phase 1 — Playable hockey game ✅
- [x] Original 3D cartoon players: oversized heads, expressive faces (happy / focused / shocked / sad / dizzy), eyes that follow the puck, flowing hair (flow, mullet, curly, buzz), helmets + cages, big gloves, colored sticks and skates, numbers + names on jerseys
- [x] Distinct goalies: pads, blocker, catcher, painted mask, diving saves, knocked back by hard shots
- [x] Full rink: markings, creases, reflective ice, live skate marks, boards with fictional ads, glass, nets with water bottles, goal lights, animated crowd, parents at the glass, benches with players, 3D scoreboard, banners
- [x] Elevated TV-style camera that follows play; puck halo for visibility
- [x] 3 skaters + goalie per side, CPU opponents and CPU teammates
- [x] Skating with acceleration, momentum, turning, hockey stops with snow spray, turbo + stamina
- [x] Wrist shots, charged slap shots, one-timers, passing with auto-targeting + leading, bank passes off the boards, rebounds, deflections/tip-ins, dekes/spin moves, breakaways
- [x] Body checks (players fly and spin after big hits, sticks/helmets fly and return), poke checks, shot blocking, loose-puck battles, auto defender switching
- [x] Goal detection, posts/crossbar, glass cracking, slow-motion game winners, celebrations against the glass, crowd reactions, goal replays (skippable)
- [x] Three 60-second periods, sudden-death OT, shootout; no offsides/icing/penalties
- [x] Synthesized sound effects (stick, slap shot, boards, glass, post, horn variants, whistle, crowd)
- [x] Announcer with captions, priorities, no overlap, no repeats
- [x] Postgame: final score, three stars, shots/hits/saves, box score, player of the game, rewards, rematch

### Phase 2 — Minnesota expansion ✅
- [x] All 32 associations with original jersey designs inspired by traditional colors (home / away / alternate), styles and ratings
- [x] The Dream Team: Kobe, Korbin and Rocco, all 99 OVR, unlocked from the start (Korbin: The Bulldozer; Rocco: Sniper Mode). Last names/numbers editable in Locker Room
- [x] Maple Grove Crimson = high school varsity final boss (98, placeholders only). OMGHA = youth association, plus the OMGHA Leafbirds Legends (52-3-1) youth special team
- [x] Kobe Roeder: 99 overall (unit-tested that only the Dream Team reaches 99), clutch 100, Roeder Rocket, Maple Grove Magic, Clutch Gene, Dad's Favorite commentary, intro, superstar card, celebration, "add as guest superstar" option
- [x] 8 arenas: Maple Grove, community rink, northern barn, luxury suburban, St. Paul championship, frozen lake pond (snowbanks, pines, warming house, Christmas lights, fire pits), North Dakota farm (barn, hay bales, tractor), secret backyard
- [x] Special teams: Leafbirds Legends (gold blades, banners), Hockey Dads (bellies, mustaches, stamina collapse, big slappers), ND Farm Boys (extra-strong checks, tractor horn), Minnesota All-Stars

### Phase 3 — Customization ✅ (core)
- [x] Create a Team: name, city, abbreviation, mascot, 3 colors, jersey pattern, helmet/gloves/stick/socks colors, arena name + style, goal horn, entrance music choice
- [x] Create players: name, nickname, number, position, hand, hair color/style, skin tone, height, build, celebration, ability, 10 attributes with competitive budget or casual mode (capped at 97 so Kobe stays on top)
- [x] Roster editor for every team (names + numbers), saved on device
- [x] Export / import teams as copy-paste text
- [x] Custom commentary lines (Settings)
- [ ] Per-team face/feature sliders beyond hair, skin, height (planned)

### Phase 4 — Championship experience ✅
- [x] Road to State: 2 regular-season games, District, Regional, State quarterfinal, semifinal, Championship in St. Paul, secret game vs the Crimson; conference standings
- [x] 8- or 16-team State Tournament bracket (other games simulated)
- [x] All 10 achievements, XP, levels, pucks currency, pro shop (sticks, helmets, gold blades, backyard rink), trophy room, career stats, unlockable special teams
- [x] Arcade Madness power-ups: all 10 (Frozen Puck, Rocket Shot, Freight Train, Golden Stick, Turbo Skates, Brick Wall, Big Head, Minnesota Nice, Polar Vortex, The Wagon) + "on fire" streaks
- [x] Pond Hockey, Shootout Challenge, Hockey Dad Challenge (team endurance meter), Practice

### Phase 5 — Production polish (in progress)
- [x] Voice-pack system: drop in recorded or AI clips named by line id; they replace the temporary voice. Stored on device (IndexedDB)
- [x] `tools/generate-voice.mjs` batch-generates clips with ElevenLabs using a key kept on your computer
- [x] "Copy recording script" button exports every line id + text for Joey to record
- [x] 433 commentary lines in `js/data.js`
- [x] PWA manifest + offline service worker, adaptive resolution (aims for 60 fps, drops resolution toward a 30 fps floor)
- [ ] Joey's real recordings / authorized voice clone (needs recordings or an ElevenLabs voice)
- [ ] Online multiplayer (architecture note below)
- [ ] App Store / Play Store wrappers (Capacitor)

---

## Where things live
| File | What it holds |
|---|---|
| `js/core.js` | Pure rules + math (rink, goals, nets, passing, periods, shootout, rating rules). Unit-tested. |
| `js/data.js` | **Content**: teams, rosters, Kobe, arenas, ads, power-ups, achievements, shop, all commentary. Edit this to change content. |
| `js/game.js` | Match engine: physics, AI, goalies, flow, celebrations, replays, power-ups |
| `js/models.js` | Procedural 3D art: players, goalies, rinks, arenas, particles |
| `js/audio.js` | Sound effects, announcer, voice-pack storage |
| `js/showroom.js` | 3D menu backgrounds |
| `js/ui.js` | Menus, controls, HUD, saves, Road to State, tournaments, creator, settings |

**Sponsors:** replace or add entries in `ADS` in `js/data.js` (text + colors). Image logos can be added later the same way.

**Maple Grove Crimson roster:** the real 2026–27 varsity roster is **not** included. The bundled Crimson players besides Kobe are clearly labelled placeholders. Locker Room → "Private roster import" accepts `number, first, last, position` lines and a source/verification-date note; it stays on that device only.

**Multiplayer prep:** the match engine takes all input through one `input` object per team and the game state is plain data (positions, velocities, score), so a future version can send inputs over a WebSocket room (room codes) and run the same engine on both phones, with the host as the authority.

## Testing results (this build)
- Unit tests: 15/15 pass (goals, posts/net mouth, boards, passing, periods/OT/shootout, Dream Team 99 rule, budget rules, 250+ unique lines, placeholders marked).
- Browser: smoke test (title → team select → live game, keyboard + touch joystick + touch buttons) with no script errors; full tour of every menu, 6 arenas, postgame, shootout and practice with no errors.
- Simulation: 8 complete CPU-vs-CPU games per run reach a final (including OT and shootout), typical scores 3–4, 6–2, 7–4.
- Not yet tested on a physical iPhone/Android by me; frame rate on real phones is unmeasured.

## Known limitations
- The temporary announcer uses the phone's built-in voice; it sounds robotic until Joey's clips are loaded.
- Inside the Claude artifact viewer, offline mode, Add to Home Screen and file downloads are blocked by the viewer; host the folder yourself for those.
- Faces are seen mostly in profile from the TV camera; close-ups appear in menus and celebrations.
- No penalties, line changes or offsides by design.
