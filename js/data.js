/* State of Hockey — game content.
   Teams, players, arenas, ads, power-ups, achievements and the commentary database.
   Edit this file to change content; no gameplay code lives here.
   NOTE: team colors are original designs "inspired by" each association's traditional
   colors. No official logos are used. Ratings are fictional. */
(function (root) {
  'use strict';

  // ---------- Associations ----------
  // [id, name, abbr, mascot, rating, primary, secondary, accent, style, pattern]
  const RAW_TEAMS = [
    ['omgha', 'Osseo-Maple Grove', 'OMG', 'OMGHA Youth', 99, '#b0122b', '#111111', '#ffffff', 'skill', 'stripes'],
    ['tonka', 'Minnetonka', 'MTK', 'Skippers', 94, '#0f2a6b', '#ffffff', '#7fb2e5', 'speed', 'stripes'],
    ['edina', 'Edina', 'EDN', 'Hornets', 94, '#0b5a3a', '#ffffff', '#f2c230', 'skill', 'hoops'],
    ['moorhead', 'Moorhead', 'MHD', 'Spuds', 93, '#e3661b', '#161616', '#ffffff', 'physical', 'stripes'],
    ['wayzata', 'Wayzata', 'WAY', 'Trojans', 92, '#173f8a', '#f0b323', '#ffffff', 'balanced', 'chevron'],
    ['hermantown', 'Hermantown', 'HTN', 'Hawks', 92, '#6d1426', '#e1b33a', '#ffffff', 'physical', 'hoops'],
    ['rogers', 'Rogers', 'ROG', 'Royals', 91, '#4b2a8a', '#e8c547', '#ffffff', 'speed', 'stripes'],
    ['edenprairie', 'Eden Prairie', 'EP', 'Eagles', 91, '#c8102e', '#14213d', '#ffffff', 'balanced', 'chevron'],
    ['andover', 'Andover', 'AND', 'Huskies', 90, '#12284c', '#c41e3a', '#ffffff', 'defensive', 'stripes'],
    ['rosemount', 'Rosemount', 'RSM', 'Irish', 90, '#0f6b3a', '#ffffff', '#f28c28', 'physical', 'hoops'],
    ['wbl', 'White Bear Lake', 'WBL', 'Bears', 90, '#f47920', '#1b1b1b', '#ffffff', 'balanced', 'chevron'],
    ['warroad', 'Warroad', 'WAR', 'Warriors', 90, '#141414', '#d7a52b', '#ffffff', 'skill', 'stripes'],
    ['roseau', 'Roseau', 'ROS', 'Rams', 89, '#1f5a2e', '#e3b51e', '#ffffff', 'physical', 'hoops'],
    ['grandrapids', 'Grand Rapids', 'GR', 'Thunderhawks', 89, '#1a2f63', '#d1222f', '#ffffff', 'balanced', 'stripes'],
    ['elkriver', 'Elk River', 'ELK', 'Elks', 89, '#0d3b66', '#f4c430', '#ffffff', 'defensive', 'chevron'],
    ['stillwater', 'Stillwater', 'STW', 'Ponies', 88, '#b5121b', '#ffffff', '#222222', 'balanced', 'hoops'],
    ['lvsouth', 'Lakeville South', 'LVS', 'Cougars', 88, '#4a2574', '#111111', '#d9d9d9', 'speed', 'stripes'],
    ['chaskachan', 'Chaska/Chanhassen', 'C/C', 'Storm Hawks', 88, '#6b1e2b', '#173a6b', '#e8c26a', 'balanced', 'chevron'],
    ['centennial', 'Centennial', 'CEN', 'Cougars', 87, '#1d4fa3', '#f1c40f', '#ffffff', 'balanced', 'stripes'],
    ['woodbury', 'Woodbury', 'WDB', 'Royals', 87, '#1c2d5a', '#b8c2cc', '#ffffff', 'defensive', 'hoops'],
    ['dulutheast', 'Duluth East', 'DE', 'Greyhounds', 87, '#7a7f87', '#b3122e', '#111111', 'skill', 'stripes'],
    ['priorlake', 'Prior Lake', 'PL', 'Lakers', 86, '#0e5e85', '#f3c13a', '#ffffff', 'speed', 'chevron'],
    ['lvnorth', 'Lakeville North', 'LVN', 'Panthers', 86, '#151515', '#ef7d1a', '#ffffff', 'physical', 'hoops'],
    ['blaine', 'Blaine', 'BLA', 'Bengals', 86, '#f26b1d', '#ffffff', '#141414', 'speed', 'tiger'],
    ['stcloud', 'St. Cloud', 'STC', 'Huskies', 85, '#00205b', '#d4a017', '#ffffff', 'balanced', 'stripes'],
    ['egf', 'East Grand Forks', 'EGF', 'Green Wave', 85, '#0c7a3b', '#ffffff', '#111111', 'physical', 'chevron'],
    ['rochester', 'Rochester', 'ROC', 'Rockets', 84, '#7a1f3d', '#e2b13c', '#ffffff', 'balanced', 'stripes'],
    ['alexandria', 'Alexandria', 'ALX', 'Cardinals', 84, '#b71c1c', '#ffd54f', '#ffffff', 'balanced', 'hoops'],
    ['bemidji', 'Bemidji', 'BEM', 'Lumberjacks', 83, '#1e5631', '#c62828', '#f5f5f5', 'physical', 'plaid'],
    ['sartell', 'Sartell', 'SAR', 'Sabres', 83, '#a3132a', '#9aa3ad', '#111111', 'skill', 'chevron'],
    ['buffalo', 'Buffalo', 'BUF', 'Bison', 82, '#5b3a1e', '#e2a72e', '#ffffff', 'physical', 'stripes'],
    ['brainerd', 'Brainerd', 'BRD', 'Warriors', 82, '#c0392b', '#1a1a1a', '#ffffff', 'balanced', 'hoops']
  ];

  const FIRST = ['Gus', 'Nils', 'Brody', 'Cade', 'Jack', 'Owen', 'Sully', 'Tate', 'Beau', 'Finn', 'Luke', 'Max', 'Ty', 'Rhett', 'Hank', 'Leo', 'Wes', 'Cole', 'Axel', 'Mack', 'Lars', 'Sven', 'Rory', 'Cal', 'Ike', 'Duke', 'Ollie', 'Theo', 'Reid', 'Bo', 'Knox', 'Zeke'];
  const LAST = ['Johnson', 'Anderson', 'Olson', 'Peterson', 'Larson', 'Nelson', 'Lindgren', 'Hagen', 'Bjorklund', 'Sorensen', 'Lundquist', 'Halverson', 'Swanson', 'Thorson', 'Engstrom', 'Gunderson', 'Erickson', 'Nyberg', 'Dahl', 'Berglund', 'Strand', 'Kowalski', 'Mattson', 'Wiklund', 'Holm', 'Rasmussen', 'Kittleson', 'Pederson', 'Vang', 'Moua', 'Ostlund', 'Brekke'];
  const HAIR = ['#2b1a0e', '#6b3e1e', '#c9a25a', '#e8d08a', '#a0522d', '#111111', '#d97b2b'];
  const SKIN = ['#f6d3b3', '#eec19b', '#d9a47a', '#b97f55', '#8d5a3b', '#5e3b26'];
  const STYLES = { skill: { hands: 4, wrist: 3, check: -3 }, speed: { speed: 4, accel: 4, check: -2 }, physical: { check: 6, slap: 3, hands: -2 }, defensive: { iq: 3, check: 3, speed: -1 }, balanced: {} };

  function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  function makeAttrs(base, style, seed) {
    const rnd = (k) => ((hash(seed + k) % 7) - 3);
    const a = {};
    for (const k of ['speed', 'accel', 'hands', 'wrist', 'slap', 'pass', 'accuracy', 'iq', 'check', 'agility']) {
      a[k] = Math.max(55, Math.min(97, base + rnd(k) + ((STYLES[style] || {})[k] || 0)));
    }
    return a;
  }

  function makeRoster(teamId, rating, style) {
    const h = hash(teamId);
    const pos = ['C', 'LW', 'D', 'RW', 'D'];
    const skaters = [];
    for (let i = 0; i < 5; i++) {
      const f = FIRST[(h + i * 7) % FIRST.length], l = LAST[((h >>> 3) + i * 11) % LAST.length];
      const seed = teamId + i;
      const base = rating - 4 + (i < 3 ? 2 : -1);
      skaters.push({
        id: teamId + '_s' + i, first: f, last: l, num: ((h >>> (i + 2)) % 89) + 2 + i, pos: pos[i],
        hand: (hash(seed) & 1) ? 'L' : 'R', hair: HAIR[hash(seed + 'h') % HAIR.length], skin: SKIN[hash(seed + 'k') % SKIN.length],
        hairStyle: ['flow', 'mullet', 'buzz', 'curly', 'flow'][hash(seed + 's') % 5],
        attrs: makeAttrs(base, style, seed)
      });
    }
    const goalies = [0, 1].map(g => ({
      id: teamId + '_g' + g, first: FIRST[(h + 13 + g * 5) % FIRST.length], last: LAST[((h >>> 5) + 3 + g) % LAST.length], num: g ? 35 : 30, pos: 'G',
      hand: 'L', hair: HAIR[(h + g) % HAIR.length], skin: SKIN[(h >>> 2) % SKIN.length], hairStyle: 'flow',
      attrs: Object.assign(makeAttrs(rating - 3 - g * 2, 'balanced', teamId + 'g' + g), { reflex: Math.min(97, rating - 2 - g * 3), position: Math.min(97, rating - 3 - g * 2) })
    }));
    return { skaters, goalies };
  }

  const TEAMS = RAW_TEAMS.map(r => {
    const [id, name, abbr, mascot, rating, primary, secondary, accent, style, pattern] = r;
    return { id, name, abbr, mascot, rating, colors: { primary, secondary, accent }, style, pattern, roster: makeRoster(id, rating, style), arena: id === 'omgha' ? 'maplegrove' : (rating >= 92 ? 'suburban' : (['warroad', 'roseau', 'egf', 'bemidji', 'grandrapids', 'hermantown', 'dulutheast'].includes(id) ? 'barn' : 'community')) };
  });

  // ---------- The superstar ----------
  const KOBE = {
    id: 'kobe', first: 'Kobe', last: 'Roeder', num: 19, pos: 'C', hand: 'L', hair: '#6b3e1e', skin: '#f2c9a5', hairStyle: 'flow', superstar: true,
    attrs: { overall: 99, speed: 99, accel: 99, hands: 99, wrist: 99, slap: 99, pass: 98, accuracy: 99, iq: 99, check: 95, agility: 99, clutch: 100 },
    abilities: [
      { id: 'rocket', name: 'The Roeder Rocket', desc: 'Fully charged slap shot with a crimson energy trail and extra scoring juice.' },
      { id: 'magic', name: 'Maple Grove Magic', desc: 'His deke leaves nearby defenders spinning the wrong way.' },
      { id: 'clutch', name: 'Clutch Gene', desc: 'Faster and deadlier in the last 15 seconds of a close game.' },
      { id: 'favorite', name: "Dad's Favorite", desc: 'The announcer loses all objectivity.' }
    ]
  };

  // ---------- The Dream Team: Kobe, Korbin and Rocco (all 99) ----------
  // Last names and numbers can be changed in Locker Room > Roster Editor > The Dream Team.
  const KORBIN = {
    id: 'korbin', first: 'Korbin', last: '', num: 16, pos: 'LW', hand: 'R', hair: '#3b2a1a', skin: '#f2c9a5', hairStyle: 'flow', superstar: true,
    attrs: { overall: 99, speed: 97, accel: 98, hands: 97, wrist: 97, slap: 99, pass: 98, accuracy: 98, iq: 99, check: 99, agility: 97, clutch: 99 },
    abilities: [{ id: 'bulldozer', name: 'The Bulldozer', desc: 'His checks hit harder, and he almost never gets knocked off the puck.' }]
  };
  const ROCCO = {
    id: 'rocco', first: 'Rocco', last: '', num: 18, pos: 'D', hand: 'L', hair: '#1a1a1a', skin: '#eec19b', hairStyle: 'buzz', superstar: true,
    attrs: { overall: 99, speed: 98, accel: 99, hands: 99, wrist: 99, slap: 97, pass: 99, accuracy: 99, iq: 99, check: 93, agility: 99, clutch: 99 },
    abilities: [{ id: 'snipe', name: 'Sniper Mode', desc: 'His wrist shots and one-timers are extra hard for goalies to stop.' }]
  };
  const DREAM_IDS = ['kobe', 'korbin', 'rocco'];

  // ---------- OMGHA youth roster (first names + numbers only, everyone 99) ----------
  // Korbin and Rocco are the same players as on the Dream Team (same abilities).
  function star(id, first, num, pos) {
    const seed = 'omg_' + id;
    const r = k => 97 + (hash(seed + k) % 3);
    const attrs = { overall: 99, clutch: 99 };
    for (const k of ['speed', 'accel', 'hands', 'wrist', 'slap', 'pass', 'accuracy', 'iq', 'check', 'agility']) attrs[k] = r(k);
    if (pos === 'G') { attrs.reflex = 99; attrs.position = 99; }
    return { id: seed, first, last: '', num, pos, hand: (num % 2) ? 'L' : 'R', hair: HAIR[hash(seed + 'h') % HAIR.length], skin: SKIN[hash(seed + 'k') % SKIN.length],
      hairStyle: ['flow', 'mullet', 'buzz', 'curly', 'flow'][hash(seed + 's') % 5], attrs, omgha: true };
  }
  const OMGHA_ROSTER = {
    skaters: [
      star('chase', 'Chase', 3, 'D'), star('naz', 'Naz', 5, 'D'), star('jack', 'Jack', 6, 'C'), star('carter', 'Carter', 7, 'LW'),
      star('jacob', 'Jacob', 8, 'RW'), star('connor', 'Connor', 9, 'C'), star('forrest', 'Forrest', 10, 'LW'), star('beckett', 'Beckett', 11, 'RW'),
      star('ben', 'Ben', 12, 'D'), star('graham', 'Graham', 13, 'C'), star('emmitt', 'Emmitt', 14, 'LW'), star('hudson', 'Hudson', 15, 'RW'),
      KORBIN, star('charlie', 'Charlie', 17, 'D'), ROCCO
    ],
    goalies: [star('andy', 'Andy', 1, 'G')]
  };
  const OMGHA = TEAMS.find(t => t.id === 'omgha');
  OMGHA.roster = OMGHA_ROSTER; OMGHA.rating = 99;

  // ---------- Special teams ----------
  function special(id, name, abbr, mascot, rating, colors, style, pattern, skaters, goalie, extra) {
    return Object.assign({ id, name, abbr, mascot, rating, colors, style, pattern, special: true,
      roster: { skaters, goalies: [goalie] } }, extra || {});
  }
  function p(id, first, last, num, pos, attrsBase, look, style, extra) {
    return Object.assign({ id, first, last, num, pos, hand: (num % 2) ? 'L' : 'R', hair: look[0], skin: look[1], hairStyle: look[2] || 'flow', attrs: makeAttrs(attrsBase, style || 'balanced', id) }, extra || {});
  }

  // Maple Grove Crimson = the HIGH SCHOOL varsity (separate from OMGHA youth).
  // Real roster NOT bundled. Placeholders are clearly marked
  // and can be replaced in Locker Room > Roster Import (stored only on this device).
  const CRIMSON_PLACEHOLDERS = [
    p('mgc_1', 'Crimson', 'Skater A', 7, 'LW', 97, ['#2b1a0e', '#f2c9a5'], 'skill', { placeholder: true }),
    p('mgc_2', 'Crimson', 'Skater B', 4, 'D', 97, ['#c9a25a', '#eec19b'], 'defensive', { placeholder: true }),
    p('mgc_3', 'Crimson', 'Skater C', 12, 'RW', 97, ['#111111', '#d9a47a'], 'speed', { placeholder: true }),
    p('mgc_4', 'Crimson', 'Skater D', 22, 'D', 96, ['#6b3e1e', '#f6d3b3'], 'physical', { placeholder: true })
  ];
  const CRIMSON_GOALIE = Object.assign(p('mgc_g', 'Crimson', 'Goalie', 31, 'G', 97, ['#2b1a0e', '#eec19b']), { placeholder: true });
  CRIMSON_GOALIE.attrs.reflex = 97; CRIMSON_GOALIE.attrs.position = 96;

  const SPECIAL_TEAMS = [
    special('dream', 'The Dream Team', 'DRM', 'Kobe · Korbin · Rocco', 99, { primary: '#13204f', secondary: '#f2c230', accent: '#ffffff' }, 'skill', 'chevron',
      [KOBE, KORBIN, ROCCO], p('dt_g', 'Lou', '"The Fridge" Fridley', 35, 'G', 96, ['#5a4632', '#f2c9a5', 'buzz']),
      { arena: 'maplegrove', dream: true }),
    special('crimson', 'Maple Grove Crimson', 'MGC', 'High School Varsity', 98, { primary: '#9e1b32', secondary: '#0d0d0d', accent: '#f5f5f5' }, 'skill', 'stripes',
      CRIMSON_PLACEHOLDERS, CRIMSON_GOALIE, { arena: 'maplegrove', boss: true, unlock: 'beatCrimson',
        rosterNote: 'Official 2026–27 roster not bundled. Real names can be imported privately on this device (Locker Room).' }),
    special('leafbirds', 'OMGHA Leafbirds Legends', 'LBL', 'OMGHA Youth · 52-3-1', 97, { primary: '#b0122b', secondary: '#f2c230', accent: '#111111' }, 'skill', 'stripes',
      [p('lb_1', 'Legend', 'One', 1, 'C', 94, ['#6b3e1e', '#f2c9a5']), p('lb_2', 'Legend', 'Two', 2, 'LW', 94, ['#c9a25a', '#eec19b']), p('lb_3', 'Legend', 'Three', 3, 'D', 93, ['#2b1a0e', '#d9a47a']), p('lb_4', 'Legend', 'Four', 4, 'RW', 93, ['#111111', '#f6d3b3'])],
      p('lb_g', 'Legend', 'Goalie', 30, 'G', 94, ['#a0522d', '#eec19b']),
      { arena: 'maplegrove', goldBlades: true, unlock: 'win5', record: '52-3-1', facts: ['52-3-1 season', '450 goals', 'State Champions', '31% power play', '83% penalty kill', 'Nickname: The Wagon'] }),
    special('dads', 'Minnesota Hockey Dads', 'DAD', 'Dads', 86, { primary: '#2f4f4f', secondary: '#d4af37', accent: '#8b0000' }, 'physical', 'hoops',
      [p('dad_1', 'Big', 'Gary', 88, 'D', 84, ['#5a4632', '#f2c9a5', 'mullet'], 'physical', { belly: true, mustache: true }),
       p('dad_2', 'Dale', 'Lindquist', 72, 'C', 83, ['#888888', '#eec19b', 'buzz'], 'physical', { belly: true, mustache: true }),
       p('dad_3', 'Rick', '"Slapper" Olson', 44, 'RW', 84, ['#3b2a1a', '#d9a47a', 'mullet'], 'physical', { belly: true, mustache: true }),
       p('dad_4', 'Doug', 'Swenson', 19, 'LW', 82, ['#999999', '#f6d3b3', 'buzz'], 'physical', { belly: true, mustache: true })],
      p('dad_g', 'Coach', 'Terry', 1, 'G', 82, ['#777777', '#eec19b', 'buzz'], 'balanced', { belly: true, mustache: true }),
      { arena: 'community', dads: true, unlock: 'win1', retro: true }),
    special('farm', 'North Dakota Farm Boys', 'NDF', 'Farm Boys', 92, { primary: '#2e5c8a', secondary: '#c8a165', accent: '#c0392b' }, 'physical', 'overalls',
      [p('nd_1', 'Wade', 'Hendrickson', 33, 'D', 92, ['#c9a25a', '#eec19b', 'buzz'], 'physical'), p('nd_2', 'Clint', 'Haugen', 14, 'C', 91, ['#6b3e1e', '#f2c9a5'], 'physical'),
       p('nd_3', 'Bucky', 'Solberg', 8, 'RW', 91, ['#a0522d', '#d9a47a'], 'physical'), p('nd_4', 'Arlo', 'Kvamme', 5, 'LW', 90, ['#e8d08a', '#f6d3b3'], 'physical')],
      p('nd_g', 'Merle', 'Bakken', 1, 'G', 91, ['#2b1a0e', '#eec19b']), { arena: 'farm', farm: true, unlock: 'win3', horn: 'tractor' }),
    special('allstars', 'Minnesota All-Stars', 'MNA', 'Stars', 98, { primary: '#7a003c', secondary: '#ffcc33', accent: '#ffffff' }, 'skill', 'chevron',
      [p('as_1', 'North', 'Starr', 91, 'C', 97, ['#2b1a0e', '#f2c9a5'], 'skill'), p('as_2', 'Lake', 'Superior', 10, 'D', 97, ['#c9a25a', '#d9a47a'], 'defensive'),
       p('as_3', 'Polar', 'Express', 17, 'RW', 97, ['#111111', '#b97f55'], 'speed'), p('as_4', 'Wild', 'Rice', 27, 'LW', 96, ['#6b3e1e', '#eec19b'], 'skill')],
      p('as_g', 'Brick', 'Wall', 29, 'G', 97, ['#a0522d', '#f6d3b3']), { arena: 'stpaul', unlock: 'state' })
  ];

  // ---------- Arenas ----------
  const ARENAS = {
    maplegrove: { name: 'Maple Grove Community Ice', kind: 'indoor', wall: '#2a0d12', seats: '#7a1022', light: 1.15, banners: ['STATE CHAMPS', 'THE WAGON 52-3-1', 'OMGHA', '450 GOALS'], crowd: 1 },
    community: { name: 'Classic Community Rink', kind: 'indoor', wall: '#2d3238', seats: '#3d5a80', light: 0.95, banners: ['DISTRICT CHAMPS 2019', 'NO CHEWING GUM'], crowd: 0.6 },
    barn: { name: 'Northern Hockey Barn', kind: 'barn', wall: '#4a2f1b', seats: '#6b4a2b', light: 0.85, banners: ['WARMING HOUSE OPEN', 'GO NORTH'], crowd: 0.8 },
    suburban: { name: 'Luxury Suburban Arena', kind: 'indoor', wall: '#1c2733', seats: '#5c6f82', light: 1.2, banners: ['ESPRESSO BAR LEVEL 2', 'CHAMPIONS'], crowd: 0.9 },
    stpaul: { name: 'State Championship Arena, St. Paul', kind: 'indoor', wall: '#0e1620', seats: '#0d4f2f', light: 1.3, banners: ['STATE TOURNAMENT', 'MINNESOTA HOCKEY'], crowd: 1 },
    pond: { name: 'Frozen Lake Pond Rink', kind: 'outdoor', wall: '#0a1424', seats: '#0a1424', light: 0.9, banners: [], crowd: 0.4 },
    farm: { name: 'North Dakota Farm Rink', kind: 'farm', wall: '#3a2414', seats: '#5c3a1e', light: 0.9, banners: ['NO TRACTORS ON ICE', 'BARN RULES'], crowd: 0.5 },
    backyard: { name: 'Secret Backyard Rink', kind: 'outdoor', wall: '#0a1424', seats: '#0a1424', light: 0.8, banners: [], crowd: 0.2, small: true }
  };

  // Fictional board ads. Replace/add real authorized sponsors here.
  const ADS = [
    { text: 'ROBOT FORGED', bg: '#1d1d1d', fg: '#ff4d4d' },
    { text: 'MN SPORTZ NUTZ', bg: '#ffcc00', fg: '#1a1a1a' },
    { text: '5,000 DECOY RANCH', bg: '#3b5323', fg: '#f4e7c5' },
    { text: "JOEY'S DISCOUNT SKATE SHARPENING", bg: '#ffffff', fg: '#b0122b' },
    { text: 'HOCKEY DAD FINANCIAL RECOVERY CENTER', bg: '#0f3057', fg: '#ffffff' },
    { text: 'N.D. SCHOOL OF ADVANCED STICKHANDLING', bg: '#2e5c8a', fg: '#ffd166' },
    { text: 'HOTEL POOL CLOSED DUE TO HOCKEY TOURNAMENT', bg: '#00a6a6', fg: '#ffffff' },
    { text: 'LUTEFISK: IT BUILDS CHARACTER', bg: '#f4f1de', fg: '#3d405b' },
    { text: 'UFFDA AUTO GLASS', bg: '#e63946', fg: '#ffffff' },
    { text: 'HOTDISH HQ', bg: '#ff8c42', fg: '#2b2d42' }
  ];

  // ---------- Power-ups ----------
  const POWERUPS = [
    { id: 'frozen', name: 'Frozen Puck', color: '#8fd3ff', desc: 'Opposing goalie reacts slower' },
    { id: 'rocket', name: 'Rocket Shot', color: '#ff5a36', desc: 'Shots go way faster' },
    { id: 'freight', name: 'Freight Train', color: '#8d6e63', desc: 'Massive checks' },
    { id: 'golden', name: 'Golden Stick', color: '#ffd700', desc: 'Pinpoint accuracy' },
    { id: 'turbo', name: 'Turbo Skates', color: '#00e676', desc: 'Extreme speed' },
    { id: 'brick', name: 'Brick Wall', color: '#b5651d', desc: 'Your goalie is a wall' },
    { id: 'bighead', name: 'Big Head', color: '#ff80ab', desc: 'Opponents get enormous heads' },
    { id: 'nice', name: 'Minnesota Nice', color: '#90caf9', desc: 'Opponents stop checking' },
    { id: 'vortex', name: 'Polar Vortex', color: '#e0f7fa', desc: 'Snowstorm on the ice' },
    { id: 'wagon', name: 'The Wagon', color: '#f2c230', desc: 'Whole team boost' }
  ];

  const ACHIEVEMENTS = [
    { id: 'welcome', name: 'Welcome to Minnesota', desc: 'Win your first game.' },
    { id: 'cake', name: 'Cake Eater Crusher', desc: 'Defeat Edina.' },
    { id: 'longdrive', name: 'The Long Drive Home', desc: 'Defeat Moorhead.' },
    { id: 'wagon', name: 'The Wagon', desc: 'Win ten consecutive games.' },
    { id: 'dadsfav', name: "Dad's Favorite", desc: 'Score a hat trick with Kobe.' },
    { id: 'president', name: 'Association President', desc: 'Win a state championship.' },
    { id: 'pool', name: 'Hotel Pool Menace', desc: 'Win three tournament games.' },
    { id: 'equipment', name: 'The Equipment Manager', desc: 'Create an entire custom team.' },
    { id: 'farm', name: 'Back to the Farm', desc: 'Defeat the North Dakota Farm Boys.' },
    { id: 'unbelievable', name: 'Unbelievable', desc: 'Beat the Maple Grove Crimson high school varsity.' }
  ];

  // Unlockable cosmetics bought with pucks (in-game currency, no real money).
  const SHOP = [
    { id: 'stick_gold', name: 'Golden Stick', type: 'stick', color: '#ffd700', cost: 150 },
    { id: 'stick_neon', name: 'Neon Twig', type: 'stick', color: '#39ff14', cost: 80 },
    { id: 'stick_camo', name: 'Duck Camo Stick', type: 'stick', color: '#6b8e23', cost: 100 },
    { id: 'helmet_gold', name: 'Golden Bucket', type: 'helmet', color: '#ffd700', cost: 250 },
    { id: 'helmet_chrome', name: 'Chrome Dome', type: 'helmet', color: '#d9e3ea', cost: 180 },
    { id: 'blade_gold', name: 'Gold Skate Blades', type: 'blade', color: '#ffd700', cost: 200 },
    { id: 'arena_backyard', name: 'Secret Backyard Rink', type: 'arena', cost: 300 }
  ];

  // ---------- Commentary ----------
  // Lines are grouped by situation. Ids are generated as `${group}_${n}` so voice
  // recordings can be named e.g. "goal_3.mp3". Placeholders: {team} {opp} {player} {num}.
  const C = {
    opening: [
      "Welcome to another beautiful day of Minnesota hockey, where the parents are nervous, the kids are ready, and somebody's already complained about the referees.",
      "Good evening hockey fans! I'm Joey Roeder, and nobody gave me permission to be up here.",
      "{team} and {opp}. The coffee is hot, the bleachers are cold, and the Zamboni driver is my hero.",
      "We are LIVE from the rink, where the hot chocolate costs three dollars and the parking lot is a skating rink too.",
      "Welcome in! Grab a seat, grab a blanket, and grab your cowbell. It's {team} versus {opp}.",
      "Folks, I drove four hours for this. I'd drive forty. Let's drop the puck.",
      "Tonight's game is brought to you by lukewarm concession stand nachos. Let's go!",
      "Big crowd tonight. I count at least six grandmas with homemade signs. That's a playoff atmosphere.",
      "Hello from the press box, which is a folding table next to the trophy case.",
      "If you're just joining us, sit down, someone's mom has been saving that seat since noon.",
      "A reminder to all parents: the referee can hear you. He just chooses not to.",
      "Somebody's little brother just asked if hockey has a halftime. Bless his heart."
    ],
    faceoff: [
      "Puck drops!", "Here we go!", "And we're underway!", "Puck is dropped, let's go!",
      "Faceoff at center ice.", "Linesman drops it, and we're off.", "Here comes the drop.", "Off we go again!",
      "Back to center ice, everybody take a deep breath.", "Let's settle in here."
    ],
    goal: [
      "GOAL! {player} buries it!", "HE SHOOTS, HE SCORES! {player}!", "TOP SHELF! Where Mom keeps the cookies!",
      "{player} lights the lamp! Somebody turn on the goal light, oh wait, they did.",
      "That's in the back of the net! {team} scores!", "OH YOU BETTER BELIEVE IT! {player}!",
      "SNIPE CITY, population: {player}!", "GOAL! I spilled my coffee and I do not care!",
      "Five hole! Right between the pads like a church key through a can lid!",
      "That puck had a reservation and it was right on time!", "GOAL! The goalie never had a chance!",
      "Bar down! You could hear that one in Fargo!", "{player} with the finish! Uff da, what a shot!",
      "Somebody call the Zamboni driver, that net needs cleaning!", "SCORES! {team} faithful are on their feet!",
      "Ping! Off the iron and in! {player}!", "Picked the corner like picking a ripe tomato. Beautiful.",
      "GOAL! Somewhere, a grandma just knocked over her hotdish.", "He found the twine! {team} scores!",
      "THAT'S A GOAL! Somebody check the goalie's pulse, he's fine, just embarrassed."
    ],
    save: [
      "HIGHWAY ROBBERY! Somebody call the authorities!", "What a save! That goalie is a brick wall with pads.",
      "Stopped! The goalie said, not today, sir.", "Big glove save! Snatched it like the last bar at a funeral lunch.",
      "Kick save and a beauty!", "Denied! That goalie's got a force field.", "Robbed! I want that save framed.",
      "Pad save! Those pads are older than me, and they still work.", "Stretched across and stoned him!",
      "The goalie just put that puck in his pocket and kept it.", "Blocker save! Swatted it like a mosquito at the cabin.",
      "SAVE! The crowd is going bonkers in the bleachers.", "Stopped cold. Colder than a February ice house.",
      "What a stop! That goalie's mom is crying happy tears.", "Somebody check his gear for magnets."
    ],
    bigsave: [
      "DIVING SAVE! He went horizontal like he was sliding into home!", "Are you KIDDING ME?! What a dive!",
      "THE GOALIE IS SPAGHETTI AND HE STILL STOPPED IT!", "That save should be illegal in seven states."
    ],
    hit: [
      "OH MY GOODNESS! That kid just got transferred to another school district!",
      "Somebody check the lost and found. I think his equipment's in there.",
      "BOOM! He felt that one in his great-grandkids!", "Hit the brakes! Too late! Freight train coming through!",
      "Oh, he got rocked! He's checking the ice for a forecast.", "That's a bone-rattler! Somebody tighten his bolts.",
      "Somebody get the license plate of that truck!", "Whoa! He went for a ride on the Tilt-A-Whirl!",
      "Clean hit! Loud hit! Lots of hit!", "He's fine! He's waving! He's waving at the wrong team, but he's fine!",
      "Big body check! The glass is still shaking!", "That's a Minnesota welcome right there.",
      "He just got sent to the shadow realm. Clean though!", "Ope! Sorry! Not sorry! What a check!",
      "That hit had extra cheese on it."
    ],
    glass: [
      "THE GLASS! THE GLASS IS CRACKED! Somebody call Uffda Auto Glass!", "He put him THROUGH the glass! Well, almost. Kids, don't try this.",
      "That's coming out of the booster club budget.", "The glass guy is going to be here all night.", "CRACK! That's gonna leave a mark on the boards and the bank account."
    ],
    gear: [
      "There goes the stick! And a glove! And possibly his dignity!", "Equipment everywhere! It looks like my garage.",
      "Yard sale on the ice!", "His glove is going on a little vacation."
    ],
    miss: [
      "Just wide!", "Off the mark.", "That shot was going to Wisconsin.", "Missed the net by a county.",
      "So close! The post said no thank you.", "Hit the glass. Glass 1, shooter 0.", "Wide left! Kicker would be proud.",
      "He's going to see that one in his sleep.", "Shot goes high. That's a souvenir for section B.", "Not quite. Next time, aim at the big net."
    ],
    openmiss: [
      "I've seen better hands at a meat raffle.", "AN OPEN NET! He missed an open net! I need to lie down.",
      "The net was empty! Emptier than a hotel pool at 11 PM!", "How did he miss that?! The goalie was in the concession line!",
      "That's okay, son. Grandma still loves you.", "Folks, the net was RIGHT THERE. It didn't even move!"
    ],
    post: ["DING! Off the post!", "PING! The crossbar is the loudest fan in the building!", "Iron! Off the pipe!", "Post and out! Somebody give that post a cough drop.", "Clang! So close!", "The post saves the day! Somebody give it a star!"],
    badpass: [
      "Beautiful pass. Unfortunately, that kid plays for the other team.",
      "That pass went to the wrong area code.", "He passed it to nobody! Nobody was very grateful.",
      "Turnover! That pass had good intentions.", "Ope! Right on the other guy's tape.",
      "That pass is still looking for its family.", "Intercepted! The other team says thanks for the gift.",
      "Hand that kid a map.", "Pass picked off! He gift-wrapped that one.", "A pass to the bench. The bench was impressed."
    ],
    goodpass: ["Tape to tape!", "Beautiful feed!", "What a dish! Somebody get that kid a fork.", "Saucer pass, landed like a pancake!", "Threading the needle!", "Cross-ice beauty!", "Look at the vision on that pass!", "He sees the ice like a hawk sees a gopher."],
    steal: ["Stripped! Poke check and he's off!", "Pick-pocketed! Lock your cars, folks.", "Stolen! That's grand theft puck-o.", "Nice stick! Takes it right off his blade.", "He poked it away like a toddler with a remote!", "Takeaway! That's a smart defensive play.", "Swiped it! Sneakier than a raccoon at a campground.", "The puck changes hands!"],
    deke: ["Oh, the dangles!", "He's got moves like a polka dancer at a wedding!", "Toe drag! Shake and bake!", "Spin-o-rama! Somebody call the ballet!", "He undressed him! Put your gear back on, son.", "Look at those mitts!", "Filthy! Absolutely filthy!", "Defender left grabbing at air!", "He made him miss like a mosquito in a breeze.", "Deke, deke, deke! He's dizzy just watching!"],
    slap: ["He winds up!", "Big slapper!", "Hammer time!", "Loading up the cannon!", "Slap shot from the point!", "He's leaning into that one!"],
    onetimer: ["ONE-TIMER!", "Right off the pass! One-timer!", "He didn't even stop it! One-timer!", "Catch and shoot, without the catch!", "One-timer from the slot!", "Bang! First touch!"],
    breakaway: ["Breakaway! He's all alone!", "He's got a step! It's a breakaway!", "Nobody's catching him!", "Uh oh, the goalie's on an island!", "Clear path! Here he goes!", "One on one with the goalie!", "Look out, he's loose!", "He's behind everybody! Breakaway!"],
    period: ["That's the end of the period. Go get your hot chocolate.", "Horn sounds! Everybody to the concession stand.", "Period's over. Time to refill the coffee and hide from the cold.", "End of the period. Parents, please don't storm the coach's office.", "Intermission! The Zamboni is coming, everybody wave.", "Horn! Somebody's mom is already in the bathroom line.", "That's the period. I need to sit down. I am sitting down. I need to sit down more.", "End of the frame. Bring on the Zamboni!"],
    overtime: ["OVERTIME! Sudden death! Somebody hold my hand.", "We're going to OT! Next goal wins! Nobody blink!", "Free hockey! Free hockey in Minnesota!", "Overtime! I've chewed through three pens already.", "Sudden death! The parents have stopped breathing.", "It's overtime and I've never been more nervous. Including my wedding."],
    shootout: ["It's a shootout! One on one, under the lights!", "SHOOTOUT! Kids, this is what you practiced in the driveway for.", "Shootout time! Grab your rally caps.", "Here comes the shootout. My heart can't take this.", "It comes down to the skills competition!", "One shooter, one goalie, a whole lot of nerves."],
    soscore: ["He scores in the shootout!", "Shootout goal! Ice in his veins!", "Deke and score! Cool as a cucumber in a cooler!", "He buries the shootout attempt!"],
    sosave: ["Shootout save! What a stop!", "Denied in the shootout!", "The goalie wins that duel!", "Stoned him! Next shooter!"],
    win: ["{team} wins it! Cancel tomorrow's plans and find a pizza place!", "Ballgame! {team} takes it! Somebody tell the hotel to open the pool!", "That's the final horn! {team} gets the W!", "{team} wins! I'll be hoarse tomorrow, and I regret nothing.", "{team} victorious! That one's going on the fridge!", "And that's that! {team} with the win! Group hug at center ice!", "Final! {team} gets it done!", "{team} wins! Somebody get the coach a Gatorade shower!", "{team} takes it! That's a long happy bus ride!", "Victory for {team}! Fire up the minivans!"],
    lose: ["Tough one. {opp} takes it. Hey, there's always the next tournament.", "That's the game. {opp} wins. We'll get 'em next time.", "Final horn. {opp} gets the win. Somebody hug a hockey mom.", "{opp} wins this one. Keep your heads up, kids.", "Not our night. But hey, the hot chocolate was excellent.", "{opp} with the W. I'll be crying in the parking lot, but in a healthy way.", "That one stings. Like stepping on a Lego in skates.", "Tough loss. But you know what? Pizza still tastes good."],
    close: ["One goal game! I can't feel my toes and it's not the cold.", "Tight one! Every shift matters now!", "This is anyone's game!", "Nail-biter! I've got no nails left!", "Close game, folks. Grip your cowbells.", "We've got a hockey game!"],
    blowout: ["This one's getting out of hand.", "Somebody call the mercy rule committee.", "That scoreboard looks like a phone number.", "At this point they're just showing off.", "The other team's parents are starting the cars.", "Gentlemen, there's no running clock in arcade hockey.", "That's a lot of goals. I'm running out of exclamation points.", "The scoreboard operator needs a break."],
    late: ["Final minute! Everybody up!", "Under thirty seconds! Here we go!", "Clock's running down!", "Final seconds! Throw it at the net!", "Time's ticking! Somebody do something heroic!", "Last minute! The cowbells are deafening!"],
    empty: ["They've pulled the goalie! Extra attacker!", "EMPTY NETTER! Thanks for coming!", "Into the empty net! That's insurance!", "Empty net goal! Like taking candy from a baby. A baby with a hockey stick."],
    goalieHit: ["That shot knocked the goalie backward! He's seeing stars!", "The goalie ate that one and asked for seconds!", "He stopped it with his whole body and part of his soul!", "That puck moved the goalie three feet! What a rocket!"],
    bottle: ["The water bottle goes flying! Hydration explosion!", "Bottle's off the net! Somebody grab a towel!", "That shot popped the water bottle! Now that's bar down!"],
    filler: ["Fun fact: I've owned the same hockey bag since 1997. It has its own zip code.", "Shoutout to the concession stand. Your popcorn is consistently okay.", "If you lost a mitten in section C, it's gone forever.", "A reminder that the 50/50 raffle is up to forty-three dollars.", "Somebody's dad just yelled 'SKATE!' Great advice, Dave.", "Back in my day, we played outside and liked it. We hated it, but we liked it.", "My North Dakota cousins say this rink is too warm. It's nine degrees in here.", "This crowd is louder than the State Fair at 2 PM.", "I'm told the hotel pool is already closed. Classic tournament weekend.", "Look at the passion out there. And that's just the parents.", "Every parent in this building thinks their kid is the best. And they're all right. Except one. Mine is.", "Shout out to the hockey moms who drive the minivan, run the bake sale and fix skates with duct tape.", "If you can read this, the scoreboard works.", "The Zamboni is my favorite player and he's not even on a team.", "Minnesota: where it's too cold to do anything but hockey."],
    turbo: ["Look at the jets!", "He's flying!", "Hit the afterburners!", "Speedster!"],
    powerup: ["Power-up grabbed! Things are about to get weird.", "Ooh, a power-up! This is arcade hockey, people!"],
    pu_frozen: ["Frozen Puck! The goalie's reflexes just got put in the deep freeze."],
    pu_rocket: ["Rocket Shot! That puck's going to need a pilot's license."],
    pu_freight: ["Freight Train! Clear the tracks!"],
    pu_golden: ["Golden Stick! Every shot is going to the corner pocket."],
    pu_turbo: ["Turbo Skates! Somebody check those blades for jet fuel."],
    pu_brick: ["Brick Wall! That goalie just turned into a garage door."],
    pu_bighead: ["Big Head mode! Their helmets don't fit anymore!"],
    pu_nice: ["Minnesota Nice! Ope, sorry, go right ahead, nobody's checking anybody."],
    pu_vortex: ["POLAR VORTEX! Somebody find my good mittens!"],
    pu_wagon: ["THE WAGON IS ROLLING! Everybody hop on!"],
    onfire: ["{player} is ON FIRE!", "He's heating up! Somebody get the fire extinguisher!", "{player} can't miss! The ice is melting!", "Too hot to handle!", "He's cooking! Smells like a fish fry in here!", "Somebody hide the net from {player}!"],
    // --- Kobe Roeder ---
    kobe_goal: [
      "ROEDER SCORES! What an unbelievable hockey player. Great kid. Wonderful family. Especially the father.",
      "KOBE ROEDER! Number nineteen! Have I mentioned I'm completely unbiased?",
      "ROEDER! Unstoppable! I'm not saying he's the best player in the state, the computer is.",
      "Kobe Roeder buries it! Folks, I taught him that. I didn't, but I'm taking credit.",
      "ROEDER SCORES! I would like the record to show I'm not crying. It's the cold.",
      "Kobe with a beauty! That's the kind of goal you tell the grandkids about. I'll be telling everybody now.",
      "Roeder! Top shelf! Somebody frame that and send it to me. I'll pay shipping.",
      "KOBE! Whatever we're feeding that kid at home, keep feeding it.",
      "Roeder scores and I'm told my microphone is too loud. Good.",
      "ROEDER! Joey Roeder Broadcasting is officially calling it the goal of the year."
    ],
    kobe_again: [
      "At some point, you've got to wonder if this kid is even human.",
      "Another one for Roeder! Somebody check him for batteries.",
      "Kobe again! The other goalie is going to need therapy. Gentle therapy.",
      "Roeder AGAIN! I've run out of nice things to say. Just kidding, I never run out.",
      "Two-time! Kobe's having a day, and so is his father.",
      "That kid's got more goals than I've got excuses for being late.",
      "Another Roeder goal! Somebody call the newspaper. Do we still have newspapers?",
      "Kobe makes it look easy! It's not easy! I tried once. I'm still sore."
    ],
    kobe_hat: [
      "That's three for Roeder! I've been saying this kid was special since the day he was born. I was actually there.",
      "HAT TRICK! Hats on the ice! Not mine, it's cold, but YOURS!",
      "Kobe Roeder, hat trick! I need a moment. Somebody take the microphone. No, give it back.",
      "Three goals! Roeder! I'm putting this on a T-shirt and selling it in the lobby."
    ],
    kobe_miss: [
      "Obviously a problem with the ice. We'll have maintenance look into that.",
      "Kobe misses?! The net must have moved. I saw it move.",
      "That was a pass to the boards. Strategic. Very strategic.",
      "Clearly the stick has a crack in it. Not the player. The stick.",
      "The goalie got lucky. Very lucky. Lottery-ticket lucky.",
      "That's alright. Even Kobe Roeder lets the other team feel good sometimes.",
      "Kobe testing the glass. Good glass. Solid glass. Moving on.",
      "A rare miss! Mark your calendars, folks, it may never happen again."
    ],
    kobe_hit: [
      "THAT'S A FELONY! I want names, numbers and a meeting with the association president.",
      "Hey! HEY! That's my kid! I mean, that's a player! A player I'm objective about!",
      "Somebody check number nineteen! I want an investigation. A full one. With a binder.",
      "Ref! REF! I've never complained about a ref in my life. Starting now.",
      "That's an outrage! I'm writing a strongly worded email to someone. Anyone.",
      "Is he okay?! He's okay. He's getting up. He's fine. I'm not fine.",
      "That should be a five-minute major. In arcade hockey. Where there are no penalties. Still!",
      "I'm told that was a clean hit. I'm told a lot of things."
    ],
    kobe_deke: ["MAPLE GROVE MAGIC! The defender is spinning like a dryer on high!", "Kobe makes him look silly! In a respectful way!", "He sold that deke like a hotdish at a church basement! Pure magic!", "The defenders are going the wrong way! Roeder is a wizard!", "Maple Grove Magic! Somebody tell that defender the puck went the other way.", "Kobe with the dangles! That defender just lost his GPS signal."],
    kobe_rocket: ["THE ROEDER ROCKET! Houston, we have a goal!", "Here comes the Roeder Rocket! Clear the launch pad!", "The ROEDER ROCKET! That puck left a crimson trail and a sonic boom!", "Rocket launched! Somebody alert air traffic control!", "That shot was clocked at Mach Kobe!", "Roeder Rocket! The goalie's still looking for it."],
    kobe_clutch: ["Clutch Gene activated! Fifteen seconds left and you know who wants the puck.", "Crunch time! Kobe Roeder lives for this.", "Final seconds! Everyone in this building knows who's taking this shot.", "The Clutch Gene is real, folks. Science can't explain it."],
    kobe_intro: ["Ladies and gentlemen, wearing number nineteen, the pride of Maple Grove, the best player in the game, and I'm told I'm not allowed to say this but I'm his dad... KOBE... ROEDER!"],
    // --- The Dream Team ---
    dream_intro: ["Ladies and gentlemen, the moment you've been waiting for. Kobe! Korbin! Rocco! Three ninety-nines on one sheet of ice. THE DREAM TEAM!", "Somebody check the rule book, because I don't think three ninety-nines on one team is legal. THE DREAM TEAM IS HERE!", "Kobe, Korbin and Rocco skating together. The other team just asked if they can go home early."],
    dream_goal: ["DREAM TEAM GOAL! That passing was prettier than a sunset over Lake Minnetonka!", "The Dream Team strikes! Tic, tac, toe, goal!", "That's the Dream Team, folks! Three ninety-nines, zero chill!", "Dream Team scores! The other bench is just shrugging at each other!", "They make it look like a video game! Oh wait. It is one."],
    // OMGHA players by name (first names only)
    goal_chase: ["CHASE SCORES! He chased that one down and buried it!", "Chase lights the lamp! What a finish by Chase!"],
    goal_naz: ["NAZ! Naz rips it home!", "Naz finds the back of the net! Pure money!"],
    goal_jack: ["JACK SCORES! Jack hits the jackpot!", "Jack buries it! What a shot!"],
    goal_carter: ["CARTER! Carter with the finish!", "Carter fires it in! The crowd goes wild!"],
    goal_jacob: ["JACOB SCORES! Jacob snaps it home!", "Jacob lights it up! Beauty of a goal!"],
    goal_connor: ["CONNOR! Connor buries it!", "Connor finds the twine! What a play!"],
    goal_forrest: ["FORREST SCORES! Run, Forrest, run!", "Forrest with the finish! Right through the trees!"],
    goal_beckett: ["BECKETT! Beckett snipes it!", "Beckett puts it in the back of the net!"],
    goal_ben: ["BEN SCORES! Big Ben strikes again!", "Ben buries it! Right on time!"],
    goal_graham: ["GRAHAM! Graham fires it home!", "Graham scores! Listen to this crowd!"],
    goal_emmitt: ["EMMITT SCORES! Emmitt with a beauty!", "Emmitt rips it top shelf!"],
    goal_hudson: ["HUDSON! Hudson lights the lamp!", "Hudson finishes it off! What a goal!"],
    goal_charlie: ["CHARLIE SCORES! That's Charlie hustle!", "Charlie fires it in! Beauty!"],
    save_andy: ["WHAT A SAVE BY ANDY!", "Andy stands on his head!", "Andy says no way! Not tonight!"],
    korbin_goal: ["KORBIN! The Bulldozer scores! He plowed a path right to the net!", "Korbin lights the lamp! He went through the defense like a snowplow on a fresh road!", "KORBIN SCORES! Ope, sorry, coming through!", "The Bulldozer finishes it! Nobody was moving Korbin off that puck!", "Korbin powers it home! That's strength AND skill, folks!"],
    rocco_goal: ["ROCCO! SNIPE CITY! Population: Rocco!", "Rocco picks the corner! You could hang a picture with that shot!", "Sniper Mode activated! Rocco does not miss!", "ROCCO SCORES! That puck had GPS!", "Rocco from the point with a laser! The goalie felt the breeze!", "Ice cold! Rocco with the finish!"],
    korbin_hit: ["KORBIN! The Bulldozer strikes! Clean hit, big hit!", "Korbin just rearranged the furniture!", "That's Korbin! He checks like a snowplow on a fresh road!", "Bulldozer alert! Korbin with the thunder!"],
    // --- Teams & specials ---
    dads_tired: ["We're going to take a quick break while these gentlemen reconsider their life choices.", "The Dads are gassed. Somebody bring an oxygen tank and a lawn chair.", "That's a thirty-second shift for the Dads. Followed by a thirty-minute nap.", "Big Gary is breathing like an old furnace!", "One of the Dads is checking his fitness tracker. It just says 'no.'", "The Dads need a breather. And maybe a chiropractor.", "Somebody's dad just tried to change lines. There are no line changes. He's sitting on the ice.", "Endurance is not a strength for this squad. Confidence, though? Off the charts."],
    dads_goal: ["The Dads score! Somebody call the wives, they're not going to believe this!", "DAD GOAL! He's celebrating like it's 1994!", "The Hockey Dads light it up! That slap shot was powered by pure garage-league confidence!", "Dad scores and immediately needs to sit down.", "That's a beer-league beauty! Root beer. Family show.", "The Dads did it! Old man strength, folks!"],
    farm_goal: ["The Farm Boys score! Fire up the tractor horn!", "That shot had a full harvest behind it!", "North Dakota strength! Up here we call that a Tuesday!", "Farm Boy goal! He shot that like he was throwing hay bales!", "Score! Somewhere in Grand Forks, a combine is honking in celebration."],
    farm_hit: ["Farm Boy hit! He tossed him like a feed sack!", "That's what bucking bales all summer does for you!", "He got hit by a North Dakota farm boy. He'll feel that until spring planting.", "Man strength! Farm strength! Same thing!", "Oof. That check came with a side of manure. Metaphorically."],
    crimson_goal: ["The Crimson strike! The final boss means business!", "Maple Grove Crimson scores! Of course they do!", "The varsity boys making it look easy!", "Crimson goal! That's high school hockey, folks, welcome to the big leagues!", "The Crimson light it up! Resistance is futile!"],
    leafbirds_goal: ["THE WAGON ROLLS ON! Leafbirds score!", "Leafbirds goal! That's number four hundred fifty-one!", "The Legends do it again! Fifty-two wins didn't happen by accident!", "Gold blades, golden goal! Leafbirds!", "Leafbirds score! I called every one of those 450 goals, and I'm calling this one too!"],
    allstars_goal: ["The All-Stars score! That's what happens when the whole state's best skate together!", "All-Star goal! Pure Minnesota talent!", "The All-Stars put on a clinic!"],
    team_goal: {
      omgha: ["OH BABY! The pride of Osseo and Maple Grove strikes again!", "OMGHA scores! That's our youth program, baby! Hometown hero!", "Osseo-Maple Grove lights it up! Future Crimson right there!"],
      tonka: ["Well, that's going to be the talk of the yacht club tomorrow.", "Minnetonka scores! Somebody call the boat house!"],
      edina: ["Well, apparently money can buy happiness.", "Edina scores. I'm sure the private coach is thrilled."],
      moorhead: ["That's a five-hour drive home with a smile on your face.", "Moorhead scores! The Spuds are mashing!"],
      wayzata: ["Wayzata scores! Somebody honk the lake-house horn.", "The Trojans find the back of the net!"],
      hermantown: ["They've been practicing that play since preschool.", "Hermantown scores! The Hawks are circling!"],
      rogers: ["Rogers scores! Royalty on ice!", "The Royals with a regal finish!"],
      edenprairie: ["Eden Prairie scores! The Eagles have landed!", "That's an Eagle-eyed finish from EP!"],
      andover: ["Andover scores! Who let the Huskies out?", "The Huskies bark back!"],
      rosemount: ["Rosemount scores! The luck of the Irish!", "Rosemount buries it! Somebody find a four-leaf clover!"],
      wbl: ["White Bear Lake scores! The Bears are out of hibernation!", "WBL lights the lamp!"],
      warroad: ["Warroad scores! Hockeytown USA says hello!", "Warroad! They make hockey players up there like Minnesota makes mosquitoes."],
      roseau: ["Roseau scores! The Rams are ramming!", "Roseau! That's a goal you can hear all the way to the Canadian border!"],
      grandrapids: ["Grand Rapids scores! Thunder on the ice!", "The Thunderhawks strike!"],
      elkriver: ["Elk River scores! That's a big bull Elk of a goal!", "Elk River finds the twine!"],
      stillwater: ["Stillwater scores! Giddy-up, Ponies!", "The Ponies gallop in and score!"],
      lvsouth: ["Lakeville South scores! The Cougars pounce!"],
      chaskachan: ["Chaska Chanhassen scores! The perfect storm!"],
      centennial: ["Centennial scores! A hundred years in the making!"],
      woodbury: ["Woodbury scores! Royals rising!"],
      dulutheast: ["Duluth East scores! Greyhounds on the run, lake breeze and all!", "Duluth East! Somewhere a lighthouse is blinking in celebration."],
      priorlake: ["Prior Lake scores! The Lakers make waves!"],
      lvnorth: ["Lakeville North scores! The Panthers pounce!"],
      blaine: ["Blaine scores! The Bengals are roaring!"],
      stcloud: ["St. Cloud scores! Head in the clouds and the puck in the net!"],
      egf: ["East Grand Forks scores! The Green Wave rolls in!", "That's a goal from just across the river from North Dakota! I approve!"],
      rochester: ["Rochester scores! That goal was medically perfect!"],
      alexandria: ["Alexandria scores! The Cardinals are flying!"],
      bemidji: ["Bemidji scores! Paul Bunyan would be proud!", "Timber! The Lumberjacks score!"],
      sartell: ["Sartell scores! Sabres slashing through!"],
      buffalo: ["Buffalo scores! Stampede!"],
      brainerd: ["Brainerd scores! Big win at the lake, maybe!"]
    },
    team_beaten: {
      edina: ["Somewhere in Edina, a private skating instructor just lost his job."],
      moorhead: ["That's a long, quiet drive back to Moorhead."],
      tonka: ["No yacht club party tonight."],
      farm: ["Back to the farm, boys! Those cows aren't going to milk themselves."],
      crimson: ["UNBELIEVABLE! They beat the Crimson! I didn't think that was mathematically possible!"]
    },
    championship: ["THEY'VE DONE IT! Cancel tomorrow's plans, find the nearest pizza place and somebody tell the hotel to open the pool!", "STATE CHAMPIONS! Somebody order the banners! And the rings! And a nap!", "They've won the whole thing! I can't see the scoreboard through my tears!", "Champions of Minnesota! Every frozen 6 AM practice was worth it!", "STATE CHAMPS! I'm buying everybody a hot chocolate! Within reason!"],
    intro: ["Joey Roeder here, the voice of Minnesota youth hockey, self-appointed.", "I've been calling games since before they gave me a microphone. Now they gave me one. They want it back. They can't have it."]
  };

  // Turn into an id'd database. Team groups become team_goal_<id>_<n>.
  function buildCommentary(src) {
    const db = {};
    let count = 0;
    for (const [group, val] of Object.entries(src)) {
      if (Array.isArray(val)) {
        db[group] = val.map((text, i) => ({ id: group + '_' + (i + 1), text }));
        count += val.length;
      } else {
        for (const [sub, arr] of Object.entries(val)) {
          db[group + '_' + sub] = arr.map((text, i) => ({ id: group + '_' + sub + '_' + (i + 1), text }));
          count += arr.length;
        }
      }
    }
    db.__count = count;
    return db;
  }
  const COMMENTARY = buildCommentary(C);

  // How names are SAID (voice only; captions keep the real spelling). Roeder is pronounced "Raider".
  const SAY = [[/Roeder/g, 'Raider'], [/ROEDER/g, 'RAIDER']];
  function sayable(text) { for (const [re, to] of SAY) text = text.replace(re, to); return text; }

  const Data = { sayable, TEAMS, SPECIAL_TEAMS, KOBE, KORBIN, ROCCO, DREAM_IDS, ARENAS, ADS, POWERUPS, ACHIEVEMENTS, SHOP, COMMENTARY, COMMENTARY_SRC: C, HAIR, SKIN, makeAttrs, hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
  else (root.SOH = root.SOH || {}).Data = Data;
})(typeof window !== 'undefined' ? window : globalThis);
