// Threads of Deception - Level 1, "The Alley" (sneak or fight).
// TOD.start(basePath) opens the game full-screen over the page; TOD.stop() closes it.
(function () {
  'use strict';
  const WH = 540, TILE = 1080, TILES = 13, ALLEY_T = 4, DOCK_T = 4, LEVEL_W = TILE * TILES, GROUND = 392, DOCK_X = TILE * ALLEY_T, ROOM_X = TILE * (ALLEY_T + DOCK_T), SEW_X = ROOM_X + TILE; // ROOM = the back room where Mia waits
  const GRAV = 1900, JUMP_V = 760, ZK = 0.0028, LANE = 26;
  // how far down the floor you can walk: a thin strip in the alley, the whole floor in the loading dock
  const RAMP = DOCK_X - 170, ALLEY_Z = 8;
  const zMax = x => x < RAMP ? ALLEY_Z : x < DOCK_X ? ALLEY_Z + (x - RAMP) / 170 * 112 : 120;
  const zMin = x => x < RAMP ? ALLEY_Z : x < DOCK_X ? ALLEY_Z * (1 - (x - RAMP) / 170) : 0;
  // forklifts are solid near the back of the dock floor
  const FORK = []; for (let t = ALLEY_T; t < ALLEY_T + DOCK_T; t++) { if (t > ALLEY_T) FORK.push([t * TILE, t * TILE + 155]); FORK.push([t * TILE + 925, t * TILE + TILE]); }
  const FORK_Z = 34;
  // cover to hide behind: [x, depth, picture]. Get behind one (further up the floor) and tap HIDE.
  const PROPS = [[470, 18, 'p_boxes'], [1180, 18, 'p_barrels'], [1440, 18, 'p_crates'], [2050, 18, 'p_rack'], [2650, 18, 'p_cart'],
    [3560, 85, 'p_wrapped'], [3820, 40, 'p_bin'], [4050, 105, 'p_pallet'], [4380, 55, 'p_boxes'], [4700, 95, 'p_crates'],
    [5050, 45, 'p_rack'], [5300, 110, 'p_barrels'], [5600, 70, 'p_wrapped'], [5950, 105, 'p_cart'], [6150, 55, 'p_bin'],
    [6720, 75, 'p_rack'], [6980, 108, 'p_boxes'], [7330, 35, 'p_wrapped'], [7720, 100, 'p_rack'], [8060, 50, 'p_boxes']];
  const WALK = 210, SNEAK = 95, FINISH_X = LEVEL_W - 200;
  const SPOTS_ALLEY = [[40, 150], [205, 440], [640, 875], [930, 1040]], SPOTS_DOCK = [[10, 160], [920, 1070]];
  const SPOTS = [];
  for (let t = 0; t < TILES; t++) for (const [a, b] of (t < ALLEY_T ? SPOTS_ALLEY : t < ALLEY_T + DOCK_T ? SPOTS_DOCK : [])) {
    const flip = t % 2 === 1;
    SPOTS.push([t * TILE + (flip ? TILE - b : a), t * TILE + (flip ? TILE - a : b)]);
  }
  const GUARDS = [
    { a: 620, b: 1260, x: 1000, dir: -1, z: 8 }, { a: 1500, b: 2150, x: 1880, dir: 1, z: 8 }, { a: 2340, b: 2960, x: 2620, dir: -1, z: 8 }, { a: 2500, b: 3000, x: 2900, dir: 1, z: 8 },
    { a: 3450, b: 3950, x: 3700, dir: -1, z: 50 }, { a: 4100, b: 4750, x: 4300, dir: 1, z: 70 }, { a: 4100, b: 4750, x: 4600, dir: -1, z: 105 },
    { a: 5150, b: 5700, x: 5400, dir: 1, z: 85 }, { a: 5800, b: 6250, x: 6000, dir: -1, z: 45 }, { a: 5800, b: 6250, x: 6200, dir: 1, z: 100 },
    // the sewing floor: Veneer House workers at their machines (they face the way dir says), plus one guard
    { worker: 1, a: 6830, b: 6830, x: 6830, dir: -1, z: 28 }, { worker: 1, a: 7080, b: 7080, x: 7080, dir: 1, z: 85 }, { worker: 1, a: 7420, b: 7420, x: 7420, dir: -1, z: 62 },
    { worker: 1, a: 7620, b: 7620, x: 7620, dir: 1, z: 112 }, { worker: 1, a: 7900, b: 7900, x: 7900, dir: -1, z: 18 }, { worker: 1, a: 8200, b: 8200, x: 8200, dir: -1, z: 90 },
    { a: 7950, b: 8380, x: 8150, dir: -1, z: 50 }];
  const CHECKPOINTS = [140, 1420, 2250, 3300, 4950, 5760, 6560, 7520];
  const ROLLS = [[860, 8], [1300, 8], [1985, 8], [2480, 8], [7900, 40], [3620, 60], [4250, 95], [7230, 100], [5450, 110], [6150, 25]];
  const BOLTS = [[1610, 8], [2700, 8], [4420, 112], [5620, 50], [7480, 105]];
  const BEAM = 300, HP_MAX = 100;
  // the alley's dumpster man: lives in these dumpsters and pops out when you least expect it
  const DUMPS = [760, 1720, 2430], BUM_LINES = ['Hey! Get off my house!', 'Hey, watch yourself!', 'Hey! What are y\'all doing?!', 'This is MY alley!', 'Who\'s out there?!', 'Keep it down, I\'m sleeping!'],
    BUM_FIGHT = ['You want some?!', 'Get outta here!', 'Come on then!'], BUM_QUIT = ['Alright, alright! Keep walking!', 'Fine! Just stay off my stuff!', 'Ow! I\'m going back to bed!'];
  const BUM_S = 1.45; // dumpster + pop-out drawn bigger so he's his full size when he jumps out
  // guard dogs: burst out of the loading-dock doors every so often while you're in the dock
  const DOG_DOORS = [3560, 4040, 4520, 5000, 5480, 5960], DOG_MAX = 3;
  const dogGap = () => 8 + Math.random() * 6; // seconds between dogs
  const WORK_SEE = ['That\'s him! The designer!', 'It\'s the guy whose designs we copied!', 'Don\'t let him reach the boss!', 'He knows! Stop him!', 'Hey! You can\'t be in here!'];
  // ---- longer level (Dec 13): the alley, dock and sewing floor each got one more stretch ----
  // everything above was placed for a 3+3+2 layout; slide the dock and factory parts over, then fill the new stretches
  {
    const OLD_DOCK = 3240, OLD_SEW = 6480, SHX = x => x >= OLD_SEW ? x + 2 * TILE : x >= OLD_DOCK ? x + TILE : x;
    PROPS.forEach(p => { p[0] = SHX(p[0]); }); ROLLS.forEach(r => { r[0] = SHX(r[0]); }); BOLTS.forEach(b => { b[0] = SHX(b[0]); });
    GUARDS.forEach(g => { g.a = SHX(g.a); g.b = SHX(g.b); g.x = SHX(g.x); });
    for (let i = 0; i < CHECKPOINTS.length; i++) CHECKPOINTS[i] = SHX(CHECKPOINTS[i]);
    for (let i = 0; i < DOG_DOORS.length; i++) DOG_DOORS[i] = SHX(DOG_DOORS[i]);
    // new alley stretch (3240-4320)
    PROPS.push([3420, 18, 'p_barrels'], [3880, 18, 'p_crates'], [4180, 18, 'p_boxes']);
    GUARDS.push({ a: 3300, b: 3900, x: 3600, dir: -1, z: 8 }, { a: 3700, b: 4250, x: 4050, dir: 1, z: 8 });
    DUMPS.push(3700); BOLTS.push([3560, 8]); CHECKPOINTS.push(3260);
    // new loading dock stretch (7560-8640)
    PROPS.push([7720, 95, 'p_crates'], [8000, 40, 'p_pallet'], [8360, 100, 'p_wrapped']);
    GUARDS.push({ a: 7600, b: 8250, x: 7900, dir: -1, z: 60 }, { a: 7750, b: 8400, x: 8200, dir: 1, z: 105 });
    DOG_DOORS.push(7480, 7960, 8440); CHECKPOINTS.push(7600);
    // new sewing floor stretch (10800-11880)
    PROPS.push([10960, 70, 'p_rack'], [11450, 108, 'p_boxes']);
    GUARDS.push({ worker: 1, a: 11080, b: 11080, x: 11080, dir: -1, z: 40 }, { worker: 1, a: 11300, b: 11300, x: 11300, dir: 1, z: 100 }, { a: 11250, b: 11700, x: 11500, dir: -1, z: 60 });
    CHECKPOINTS.push(10760);
    // mannequins on the sewing floor: most are just dummies... some come alive when you walk by
    for (const [x, z] of [[8920, 12], [9330, 96], [9780, 28], [10230, 112], [10620, 44], [11000, 18], [11560, 88], [11720, 30]]) GUARDS.push({ mq: 1, a: x, b: x, x, dir: -1, z });
    CHECKPOINTS.sort((a, b) => a - b); DUMPS.sort((a, b) => a - b);
  }
  // sponsor billboards on the back walls. Dec 19: every open spot shows the house sponsor, Gear Locker LA (ad1v2).
  // ad3 = red "YOUR AD HERE", ad2 = Nocturnal Winter. A new sponsor: drop in a flat 2:1 picture (e.g. 1260 x 600) and swap names here.
  const BILLBOARDS = [[1100, 'ad1v2'], [2800, 'ad1v2'], [3700, 'ad1v2'], [4500, 'ad1v2'], [6200, 'ad1v2'], [7900, 'ad1v2'], [9550, 'ad1v2'], [10380, 'ad1v2'], [11150, 'ad1v2']];
  const BB_W = 260, BB_TOP = 104, BB_WIN = [45, 50, 596, 281]; // window inside bb_frame.webp (its own pixels)
  // health packs: walk over one when you're hurt to get health back
  const PACKS = [[600, 8], [1700, 8], [2600, 8], [3500, 8], [4800, 80], [5700, 30], [6700, 100], [7700, 50], [8350, 90], [9100, 60], [9900, 100], [10700, 30], [11400, 70]], PACK_HP = 40;
  // steel door from the loading dock into the factory: Ethan has to open it
  const DOOR_X = SEW_X - 100; // sits on the room's right-hand door
  // two doors: dock -> back room (left door of the room), back room -> factory (right door)
  const DOOR_STOP = 112, DOOR_Z = 40; // Ethan stops this far left of a closed door (it blocks the whole floor, no way around); doors stand on this floor lane
  const DOORS = [], // doors taken out (Dec 13): you walk straight from the dock into the back room, then into the factory
    DOORS_OFF = [ROOM_X + 110, DOOR_X], DOOR_SIGN = [['PRIVATE', 'KEEP OUT'], ['VENEER HOUSE', 'STAFF ONLY']];
  { // the back room was added between the dock and the factory: slide everything in the factory over by one stretch
    const SH = x => x >= ROOM_X ? x + TILE : x;
    PROPS.forEach(p => { p[0] = SH(p[0]); }); ROLLS.forEach(r => { r[0] = SH(r[0]); }); BOLTS.forEach(b => { b[0] = SH(b[0]); });
    PACKS.forEach(k => { k[0] = SH(k[0]); }); BILLBOARDS.forEach(b => { b[0] = SH(b[0]); });
    GUARDS.forEach(g => { g.a = SH(g.a); g.b = SH(g.b); g.x = SH(g.x); });
    for (let i = 0; i < CHECKPOINTS.length; i++) CHECKPOINTS[i] = SH(CHECKPOINTS[i]);
    CHECKPOINTS.push(ROOM_X + 140, TILE * 12 + 60); CHECKPOINTS.sort((a, b) => a - b);
    PACKS.push([ROOM_X + 420, 70], [TILE * 12 - 120, 60]); // a breather before the factory, and one before the boss
  }
  const nearDoor = () => fighting() ? -1 : DOORS.findIndex((x, i) => !st.doorOpen[i] && st.doorT[i] == null && Math.abs(st.x - (x - DOOR_STOP)) < 60); // you have to walk right up to it
  // weapons: pick one up, it replaces whatever you held. uses = hits/throws before it breaks or runs out
  const WEAPON = {
    bat: { name: 'FABRIC BAT', uses: 3, reach: 115, dmg: 2, len: 0.36, tip: 'Fabric bat! Your next 3 <b>ATTACKS</b> hit twice as hard' },
    whip: { name: 'TAPE WHIP', uses: 6, reach: 200, dmg: 1.2, len: 0.32, tip: 'Measuring tape whip! Hits from <b>far away</b>' },
    pipe: { name: 'STEEL PIPE', uses: 3, reach: 120, dmg: 3.5, len: 0.55, tip: 'Steel pipe! Slow, but it hits <b>really hard</b>' },
    arm: { name: 'MANNEQUIN ARM', uses: 4, reach: 120, dmg: 2.5, len: 0.38, tip: 'A mannequin arm! Swing it like a club' },
    spool: { name: 'SPOOLS', uses: 5, reach: 0, dmg: 1.6, len: 0.26, tip: 'Thread spools! <b>ATTACK</b> throws one' },
    mtape: { name: 'MEASURING TAPE', uses: 4, reach: 0, dmg: 0.5, len: 0.26, tip: 'Measuring tape! <b>THROW</b> it to trip an enemy. Hit him while he\'s down' },
    cloth: { name: 'FABRIC', uses: 3, reach: 0, dmg: 0, len: 0.26, tip: 'Fabric! <b>THROW</b> it over an enemy\'s head. He can\'t see you, so grab him and throw him' },
    tag: { name: 'TAG GUN', uses: 8, reach: 0, dmg: 0.5, len: 0.2, tip: 'Price tag gun! <b>SHOOT</b> to stun enemies for a few seconds' },
  };
  const WPICKS = [[1250, 8, 'whip'], [2950, 8, 'spool'], [4850, 95, 'pipe'], [6650, 30, 'spool'], [8100, 70, 'whip'], [9900, 80, 'spool'], [10750, 40, 'pipe'], [11500, 100, 'whip'], [5100, 60, 'tag'], [9550, 70, 'tag'], [12700, 60, 'tag'], [2300, 8, 'cloth'], [6100, 40, 'mtape'], [8900, 60, 'cloth'], [10300, 60, 'mtape'], [11800, 80, 'cloth']];
  // Ethan's stolen design sketches, hidden in hard-to-reach spots. Found ones stay found on this device (across runs).
  // ---- side mission (Dec 16): 3 interns tied up in hidden corners. Free them for a reward ----
  const INTERNS = [
    { x: 2350, z: 8, line: 'Thank you! They tied me up\nfor seeing too much.', reward: 'FULL HEALTH' },
    { x: 7150, z: 120, line: 'You saved me! The manager\nhas your sketches upstairs.', reward: 'EXTRA LIFE' },
    { x: 12420, z: 40, line: 'Tip: when the boss yells,\nget out of his way!', reward: 'SUPER READY' }];
  const SKETCHES = [[1880, 8], [3480, 8], [5320, 0], [7350, 120], [9480, 0], [11320, 120]];
  // security cameras on the wall: a sweeping light; stand in it too long and every guard nearby comes running
  const CAMS = [5300, 7000, 9300, 10500];
  // ---- the boss (Dec 15): the Veneer House manager has the designs. He hands them to a mannequin that runs off, then fights Ethan ----
  const BOSS_X = TILE * 12 + 460, BOSS_TRIG = BOSS_X - 300, ARENA_L = TILE * 12 + 40, ARENA_R = TILE * 13 - 160, BOSS_HP = 30, BOSS_S = 1.28;
  const BOSS_HIT = ['Is that all you got?!', 'You\'re not getting them back!', 'Get him!', 'Those designs are OURS now!'];
  // spool throwers: these workers stay back and throw thread spools at you
  const THROWERS = 2;
  // a different challenge each day
  const CHALLENGES = [
    { id: 'ghostalley', text: 'Get through the alley without being spotted', test: s => s.ghostAlley },
    { id: 'speed', text: 'Beat Level 1 in under 7 minutes', test: s => s.time < 420 },
    { id: 'kos', text: 'Knock out 12 enemies in one run', test: s => s.kos >= 12 },
    { id: 'ties', text: 'Tie up 5 guards or workers', test: s => s.ties >= 5 },
    { id: 'rolls', text: 'Grab every fabric roll', test: s => s.got >= ROLLS.length },
    { id: 'nodeath', text: 'Beat Level 1 without dying', test: s => !s.deathsAll },
    { id: 'mq', text: 'Break 3 mannequins', test: s => (s.mqBroken || 0) >= 3 },
  ];
  // ---- coins (Dec 16): goals pay coins once each; the daily challenge pays every day; a 7-day streak pays a bonus.
  // Coins save on this phone (preview). In the app, api.coins / api.addCoins hook them to the player's account and the Viewer Store.
  const COIN_GOALS = [
    ['fast6', 'Beat Level 1 in under 6 minutes', 300, s => s.time < 360],
    ['fast4', 'Beat Level 1 in under 4 minutes', 500, s => s.time < 240],
    ['bossclean', 'Beat the boss without getting hit', 400, s => !s.bossHurt],
    ['ghost', 'Never get spotted in the alley', 200, s => s.ghostAlley],
    ['sketches', 'Find all 6 sketches', 250, s => s.sketchesFound.length === SKETCHES.length],
    ['interns', 'Free all 3 interns', 200, s => s.interns.every(v => v.s !== 'tied')],
    ['full', '100%: every roll, sketch and intern', 1000, s => s.got === ROLLS.length && s.sketchesFound.length === SKETCHES.length && s.interns.every(v => v.s !== 'tied')]];
  const DAILY_COINS = 100, STREAK_DAYS = 7, STREAK_COINS = 500, CONTINUE_COINS = 500; // 500 coins = 5 tokens
  const SERVER = () => !!api.claimCoins; // inside the app, signed in: coins are paid by the server and turn into store tokens
  const goalsDone = () => SERVER() ? ((api.wallet && api.wallet.goals) || []) : store.get('goals', []);
  const coins = () => SERVER() ? ((api.wallet && api.wallet.coins) || 0) : (api.coins ? api.coins() : store.get('coins', 0));
  const addCoins = n => { if (api.addCoins) api.addCoins(n); else store.set('coins', coins() + n); };
  const dayNum = () => Math.floor((Date.now() - 8 * 3600e3) / 86400e3);
  const todayChallenge = () => CHALLENGES[dayNum() % CHALLENGES.length];
  const store = { get(k, d) { try { const v = localStorage.getItem('tod_' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('tod_' + k, JSON.stringify(v)); } catch (_) {} } };
  // hoodie colors for Ethan (Expensive Paradise). The game swaps his red hoodie for the color picked.
  const OUTFITS = { classic: null, nocturnal: [26, 26, 30], midnight: [36, 64, 150], paradise: [176, 230, 40], blush: [232, 120, 170] };
  function dressEthan(name) {
    const col = OUTFITS[name]; if (!col) return;
    Object.keys(img).forEach(k => {
      if (!/^(e_|f_)/.test(k)) return;
      const im = img[k], c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      let d; try { d = x.getImageData(0, 0, c.width, c.height); } catch (_) { return; }
      const a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const r = a[i], g = a[i + 1], b = a[i + 2]; if (a[i + 3] < 10) continue;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
        if (r === mx && sat > 0.45 && mx > 60 && g < r * 0.55 && b < r * 0.6) { // the red of the hoodie
          const l = mx / 255, k2 = col[0] + col[1] + col[2] < 120 ? 0.6 + l * 1.6 : l * 1.25;
          a[i] = Math.min(255, col[0] * k2); a[i + 1] = Math.min(255, col[1] * k2); a[i + 2] = Math.min(255, col[2] * k2);
        }
      }
      x.putImageData(d, 0, 0); img[k] = c;
    });
  }
  const LAYOUT = 3; // saved runs from an older layout start fresh
  const pick = a => a[(Math.random() * a.length) | 0];
  // in the loading dock the flashlight fans out across the floor, so you can't just walk up or down past a guard
  const inDock = g => g.x >= DOCK_X - 170, coneZ = (g, d) => inDock(g) ? 42 + d * 0.32 : 42;
  const IMGS = ['n3_run0.webp', 'n3_run1.webp', 'n3_run2.webp', 'n3_run3.webp', 'n3_run4.webp', 'n3_run5.webp', 'n3_run6.webp', 'n3_run7.webp', 'n2_run0.webp', 'n2_run1.webp', 'n2_run2.webp', 'n2_run3.webp', 'n2_run4.webp', 'n2_run5.webp', 'n2_run6.webp', 'n2_run7.webp', 'n1_run0.webp', 'n1_run1.webp', 'n1_run2.webp', 'n1_run3.webp', 'n1_run4.webp', 'n1_run5.webp', 'n1_run6.webp', 'n1_run7.webp', 'n1_tied.webp', 'n1_free.webp', 'n1_thumb.webp', 'n1_run.webp', 'n2_tied.webp', 'n2_free.webp', 'n2_thumb.webp', 'n2_run.webp', 'n3_tied.webp', 'n3_free.webp', 'n3_thumb.webp', 'n3_run.webp', 'e_upper.webp', 'e_counter.webp', 'e_throw.webp', 'e_roll.webp', 'e_stomp.webp', 'e_toss.webp', 'k_stand.webp', 'k_folder.webp', 'k_point.webp', 'k_swing.webp', 'k_charge.webp', 'k_slam.webp', 'k_hurt.webp', 'k_ko.webp', 'k_fists.webp', 'k_walk0.webp', 'k_walk1.webp', 'k_walk2.webp', 'k_walk3.webp', 'k_walk4.webp', 'k_walk5.webp', 'k_walk6.webp', 'k_walk7.webp', 'alley.jpg', 'dock.jpg', 'room.jpg', 'sew.jpg', 'bb_frame.webp', 'ad1v2.jpg', 'w_sew.webp', 'w_look.webp', 'w_point.webp', 'w_stance.webp', 'w_swing.webp', 'w_whip.webp', 'w_walk0.webp', 'w_walk1.webp', 'w_walk2.webp', 'w_walk3.webp', 'w_walk4.webp', 'w_walk5.webp', 'w_walk6.webp', 'w_walk7.webp', 'q_still.webp', 'q_twitch.webp', 'q_brace.webp', 'q_stance.webp', 'q_aggro.webp', 'q_punch.webp', 'q_walk0.webp', 'q_walk1.webp', 'q_walk2.webp', 'q_walk3.webp', 'q_walk4.webp', 'q_walk5.webp', 'q_walk6.webp', 'q_walk7.webp', 'roll.webp', 'b_pop.webp', 'b_stance.webp', 'b_stance2.webp', 'b_punch.webp', 'b_dump.webp', 'd_bark.webp', 'd_ready.webp', 'd_pounce.webp', 'p_boxes.webp', 'p_crates.webp', 'p_pallet.webp', 'p_rack.webp', 'p_cart.webp', 'p_barrels.webp', 'p_wrapped.webp', 'p_bin.webp', 'intro1.jpg', 'intro2.jpg', 'intro3.jpg', 'intro4.jpg', 'intro5.jpg', 'intro6.jpg',
    'e_stand.webp', 'e_walk.webp', 'e_walkcycle.webp', 'e_sneak.webp', 'e_hide.webp',
    'f_stance.webp', 'f_punch.webp', 'f_kick.webp', 'f_duck.webp', 'f_grab.webp', 'f_swing.webp', 'f_hurt.webp', 'f_down.webp',
    'g_walk.webp', 'g_sus.webp', 'gf_stance.webp', 'gf_punch.webp', 'gf_swing.webp', 'gf_hurt.webp', 'gf_ko.webp', 'gf_tied.webp',
    'm_talk.webp', 'mf_wave.webp', 'mf_punch.webp'];
  const WORDS = ['POW!', 'WHAM!', 'BAM!', 'THWACK!'];

  let root, cv, cx, img = {}, raf = 0, last = 0, W = 0, H = 0, dpr = 1, base = 'game/';
  let rot = false; // game turned sideways on an upright phone
  let st, held, btn = {}, paused = false, api = {}, easy = false, dmgK = 1, seeK = 1, cdK = 1, windK = 1, blockP = 0.36, heroK = 1; // modes: easy = practice (much less damage, slow to spot you, no starting over), medium = in between, hard = full

  const css = `
.tod{position:fixed;inset:0;z-index:60;background:#050505;color:#f4f4f4;font-family:Inter,system-ui,sans-serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none;overflow:hidden}
.tod canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.tod-top{position:absolute;left:0;right:0;top:0;padding:calc(10px + env(safe-area-inset-top)) 12px 8px;display:flex;align-items:center;gap:10px;z-index:2}
.tod-x,.tod-b{min-height:0;margin:0;padding:0;box-sizing:border-box} /* the host page's button styles must not stretch the game buttons */
.tod-menu{position:absolute;inset:0;z-index:6;background:#000b;display:flex;align-items:center;justify-content:center}
.tod-menu .card{background:#161616;border:1px solid #2a2a2a;border-radius:16px;padding:16px 18px;width:min(300px,86%);color:#fff;font:600 14px Inter,sans-serif}
.tod-menu h3{margin:0 0 10px;font:400 26px Anton,Impact,sans-serif;text-align:center}
.tod-menu .row{display:flex;justify-content:space-between;padding:5px 0;color:#d0d0d0}.tod-menu .row b{color:#c8f031}
.tod-menu .xp{height:8px;background:#2a2a2a;border-radius:4px;overflow:hidden;margin:2px 0 12px}.tod-menu .xp i{display:block;height:100%;background:#9fd0ff}
.tod-menu button{width:100%;min-height:46px;border:0;border-radius:12px;background:#c8f031;color:#0b0b0b;font:800 15px Inter,sans-serif;margin-top:6px;cursor:pointer}.tod-menu button.q{background:#2a2a2a;color:#fff}
.tod-x{width:40px;height:40px;border-radius:50%;border:1px solid #fff3;background:#0008;color:#fff;font:700 18px Inter,sans-serif;cursor:pointer;flex:none}
.tod-title{flex:1;text-align:center;font:400 18px Anton,Impact,sans-serif;letter-spacing:.06em;margin-right:50px}
.tod-mus{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(22px + env(safe-area-inset-bottom));z-index:3;width:38px;height:38px;font-size:18px}
.tod-tip{position:absolute;left:50%;transform:translateX(-50%);top:calc(56px + env(safe-area-inset-top));z-index:2;background:#0b0b0bdd;border:1px solid #c8f03166;color:#fff;border-radius:999px;padding:8px 16px;font:600 14px Inter,sans-serif;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis;transition:opacity .3s;opacity:0;pointer-events:none}
.tod-tip b{color:#c8f031}
.tod-pad{position:absolute;left:0;right:0;bottom:0;padding:0 14px calc(16px + env(safe-area-inset-bottom));display:flex;justify-content:space-between;align-items:flex-end;z-index:2;pointer-events:none}
.tod-pad>div{display:flex;gap:10px;pointer-events:auto;align-items:flex-end}
.tod-col{display:flex;flex-direction:column;gap:10px;align-items:center}
.tod-b{width:64px;height:64px;border-radius:50%;border:2px solid #fff4;background:#15151599;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font:400 12px Anton,Impact,sans-serif;letter-spacing:.05em;gap:1px;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent;padding:0;line-height:1.1;text-align:center}
.tod-b svg{width:22px;height:22px}
.tod-b.sm{width:52px;height:52px;font-size:10px}.tod-pad .tod-col{gap:6px}.tod-b.sm svg{width:20px;height:20px}
.tod-b.big{width:84px;height:84px;font-size:13px;background:#2a0f0f99;border-color:#e0201b99}.tod-b.big svg{width:28px;height:28px}
.tod-b.dir{width:54px;height:54px;font-size:22px;font-family:Inter,sans-serif;font-weight:800}
.tod-stick{width:128px;height:128px;border-radius:50%;background:radial-gradient(#ffffff10,#ffffff22);border:2px solid #ffffff40;position:relative;touch-action:none;flex:none}
.tod-knob{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#ffffff,#9fb7d6);box-shadow:0 3px 10px #000a;pointer-events:none}
.tod-pad>.tod-dpad{display:grid;grid-template-columns:repeat(3,54px);grid-template-rows:repeat(3,54px);gap:2px}
.tod-dpad [data-k=u]{grid-area:1/2}.tod-dpad [data-k=l]{grid-area:2/1}.tod-dpad [data-k=r]{grid-area:2/3}.tod-dpad [data-k=d]{grid-area:3/2}
.tod-b.down{filter:brightness(1.5)}
.tod-b.on{background:#c8f031;color:#0b0b0b;border-color:#c8f031}
.tod-b.ready{border-color:#c8f031;animation:todpulse 1.2s infinite}
.tod-b.off{opacity:.4}.tod-b.dir.gone{display:none}.tod-pad>.tod-dpad.flat{grid-template-rows:auto}.tod-dpad.flat [data-k=l],.tod-dpad.flat [data-k=r]{grid-row:1}.tod-b.gone{display:none}
.tod-b.super{width:84px;height:56px;border-radius:16px;background:linear-gradient(#f4f4f4,#9aa3ad);color:#0b0b0b;border-color:#fff;font-size:14px;animation:todpulse 0.9s infinite;display:none}
.tod-b.super.show{display:flex}
.tod-b.spin{width:64px;height:52px;border-radius:14px;font-size:20px;flex-direction:column;gap:0;display:none;border-color:#9fd0ff}.tod-b.spin span{font-size:11px}.tod-b.spin.show{display:flex}
@keyframes todpulse{0%{box-shadow:0 0 0 0 #c8f03199}100%{box-shadow:0 0 0 14px #c8f03100}}
.tod-comic{position:absolute;inset:0;z-index:5;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:20px}
.tod-comic img{max-width:100%;max-height:70vh;border:3px solid #fff;border-radius:6px;box-shadow:0 10px 40px #000;animation:todin .45s ease-out}
.tod-comic p{margin:0;color:#b5b5b5;font:600 14px Inter,sans-serif}
.tod-mc{position:absolute;inset:0;z-index:5;background:#000;overflow:hidden;cursor:pointer}
.tod-mc .stg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
.tod-mc .lyr{position:absolute;inset:0;will-change:transform,opacity}
.tod-mc .lyr img{width:100%;height:100%;display:block}
.tod-mc .bub,.tod-mc .cap{position:absolute;opacity:0;transform:scale(.6);transition:opacity .25s,transform .35s cubic-bezier(.2,1.6,.4,1)}
.tod-mc .bub.on,.tod-mc .cap.on{opacity:1;transform:none}
.tod-mc .bub{background:#fff;color:#111;border:3px solid #111;border-radius:22px;padding:.55em .9em;font:800 var(--fs) Inter,system-ui,sans-serif;line-height:1.25;max-width:34%;box-shadow:4px 5px 0 #0006}
.tod-mc .bub::after{content:'';position:absolute;bottom:-16px;left:var(--tx,30%);border:9px solid transparent;border-top:16px solid #111}
.tod-mc .bub.think{border-radius:40px;font-style:italic}.tod-mc .bub.think::after{border:none;width:12px;height:12px;border-radius:50%;background:#fff;border:3px solid #111;bottom:-20px}
.tod-mc .cap{background:#ffd21f;color:#111;border:3px solid #111;padding:.4em .8em;font:400 calc(var(--fs) * 1.1) Anton,Impact,sans-serif;letter-spacing:.03em;text-transform:uppercase;box-shadow:4px 5px 0 #0006;max-width:46%}
.tod-mc .ui{position:absolute;left:0;right:0;bottom:calc(10px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.tod-mc .ui p{margin:0;color:#ffffffaa;font:600 12px Inter,sans-serif;text-shadow:0 1px 3px #000}
.tod-mc .ov{position:absolute;inset:0;pointer-events:none}
.tod-mc .tod-skip{left:auto;right:14px;width:auto;height:auto;bottom:auto;z-index:2}
.tod-mc .fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .6s}
.tod-skip{position:absolute;top:calc(14px + env(safe-area-inset-top));right:14px;background:#0008;border:1px solid #fff4;color:#fff;border-radius:999px;padding:8px 14px;font:700 14px Inter,sans-serif;cursor:pointer}
.tod-dots{display:flex;gap:8px}.tod-dots i{width:8px;height:8px;border-radius:50%;background:#fff3}.tod-dots i.on{background:#c8f031}
@keyframes todin{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
.tod-end{position:absolute;inset:0;z-index:6;background:#000c;display:flex;align-items:center;justify-content:center;padding:20px}
.tod-end{overflow-y:auto;align-items:safe center}.tod-stats .wide{grid-column:1/-1}
.tod-card{background:#161616;border:1px solid #2a2a2a;border-radius:18px;padding:22px;max-width:360px;width:100%;text-align:center}
.tod-card h2{font:400 34px Anton,Impact,sans-serif;margin:0 0 6px;color:#c8f031}
.tod-card p{margin:0 0 14px;color:#b5b5b5;font-size:15px;line-height:1.5}
.tod-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 14px}
.tod-stats div{background:#0b0b0b;border:1px solid #2a2a2a;border-radius:12px;padding:8px}
.tod-stats b{display:block;font:400 24px Anton,Impact,sans-serif;color:#fff}
.tod-stats span{font-size:12px;color:#b5b5b5}
.tod-stars{font-size:40px;letter-spacing:6px;margin:0 0 6px;color:#3a3a3a}.tod-stars i{font-style:normal}.tod-stars i.on{color:#ffd21f;text-shadow:0 0 14px #ffd21f88}
.tod-tok{background:#c8f03114;border:1px solid #c8f03155;border-radius:12px;padding:10px;margin:0 0 6px;color:#fff;font-size:14px}.tod-tok b{color:#c8f031;font:400 22px Anton,Impact,sans-serif}
.tod-card button{display:block;width:100%;min-height:48px;border-radius:999px;border:0;font:800 15px Inter,sans-serif;margin-top:10px;cursor:pointer}
.tod-card .p{background:#c8f031;color:#0b0b0b}.tod-card .s{background:#2a2a2a;color:#fff}
.tod-rotate{position:absolute;inset:0;z-index:9;background:#050505;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:24px}
.tod.portrait .tod-rotate{display:flex}
.tod-rotate svg{width:84px;height:84px;color:#c8f031;animation:todrot 2.2s ease-in-out infinite}
.tod-rotate b{font:400 26px Anton,Impact,sans-serif;letter-spacing:.04em}
.tod-rotate p{margin:0;color:#b5b5b5;font:600 15px Inter,sans-serif;max-width:260px}
@keyframes todrot{0%,20%{transform:rotate(0)}50%,80%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
@media (orientation:landscape) and (max-height:520px){
.tod-top{padding:calc(4px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) 4px calc(12px + env(safe-area-inset-left))}
.tod-x{width:34px;height:34px;font-size:15px}.tod-title{font-size:15px}
.tod-tip{top:42px;font-size:12px;padding:6px 12px}
.tod-pad{padding:0 calc(14px + env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) calc(14px + env(safe-area-inset-left))}
.tod-stick{width:116px;height:116px}.tod-knob{width:50px;height:50px;margin:-25px 0 0 -25px}
.tod-end{padding:10px}.tod-card{max-width:600px;padding:12px 18px}.tod-card h2{font-size:26px;margin:0}.tod-card p{margin:0 0 8px;font-size:13px}.tod-stars{font-size:28px;margin:0}.tod-tok{padding:6px;font-size:13px}.tod-tok b{font-size:18px}
.tod-stats{grid-template-columns:repeat(5,1fr);gap:6px;margin:0 0 8px}.tod-stats .wide{grid-column:auto}.tod-stats div{padding:5px}.tod-stats b{font-size:19px}.tod-stats span{font-size:11px}.tod-card button{min-height:40px;margin-top:6px;display:inline-block;width:calc(50% - 6px);margin-left:3px;margin-right:3px}
.tod-b.dir{width:48px;height:48px;font-size:19px}.tod-b.sm{width:48px;height:48px}.tod-b.big{width:72px;height:72px}.tod-b.super{width:72px;height:48px;font-size:12px}
}
.tod-load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 15px Inter,sans-serif;color:#b5b5b5;z-index:7;background:#050505}
`;
  const ic = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const IC = {
    sneak: ic('<circle cx="14" cy="5" r="2"/><path d="M6 20l3-5 3 1 1-5-4-1-3 3M13 11l4 2 2 4M9 15l-3 0"/>'),
    hide: ic('<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/><path d="M4 4l16 16"/>'),
    jump: ic('<path d="M12 19V6M6 11l6-6 6 6"/>'),
    fist: ic('<path d="M7 11V7a2 2 0 014 0v3M11 10V6a2 2 0 014 0v4M15 10V8a2 2 0 014 0v5a7 7 0 01-7 7h-1a6 6 0 01-6-6v-2a2 2 0 014 0"/>'),
  };
  const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(src)); i.src = base + src; });

  // ---------- state ----------
  function markThrowers(list) { // every 3rd factory worker, up to THROWERS, throws spools instead of fighting up close
    let n = 0, k = 0; list.forEach(g => { if (g.worker) { if (k % 3 === 1 && n < THROWERS) { g.thrower = true; n++; } k++; } }); return list;
  }
  function newBum() {
    return Object.assign(newGuard({ a: 0, b: 0, x: -9999, dir: -1, z: 8 }), { bum: true, state: 'lurk', at: (Math.random() * DUMPS.length) | 0, wait: -1, pops: 0, pt: 0, hp: 5 });
  }
  function newBoss() { return Object.assign(newGuard({ a: BOSS_X, b: BOSS_X, x: BOSS_X, z: 50, dir: -1 }), { boss: true, state: 'wait', hp: BOSS_HP * (api.modeName === 'hard' ? 1.2 : 1), specT: 4, sp: null, sum: 0 }); }
  function newMinion(x, thrower) { const g = Object.assign(newGuard({ worker: 1, a: x, b: x, x, z: 20 + Math.random() * 90, dir: x < st.x ? 1 : -1 }), { state: 'alert', cd: 1, minion: true }); if (thrower) g.thrower = true; return g; }
  function newGuard(g) { if (g.mq) return Object.assign(newGuard(Object.assign({}, g, { mq: 0 })), { mq: true, state: 'still', hp: 4, pt: 0, alive: Math.random() < 0.45, trig: 80 + Math.random() * 180 }); if (g.worker) return Object.assign(newGuard(Object.assign({}, g, { worker: 0 })), { worker: true, state: 'sew', hp: 4, pt: 0 }); return { a: g.a, b: g.b, x: g.x, z: g.z, home: g.x, dir: g.dir, state: 'patrol', hp: 6, armor: 0, heat: 0, whiff: 0, flurry: 0, lastDist: 999, vx: 0, pause: 0, wind: 0, cd: 0, atk: '', atkT: 0, hurt: 0, wake: 0, turnRoll: 2.5 }; }
  function streakDay() { // counts days played in a row; day 7 pays a bonus once per streak
    const d = dayNum(), k = store.get('streak', { d: -9, n: 0, paid: false });
    if (k.d === d) return null;
    if (k.d === d - 1) k.n++; else { k.n = 1; k.paid = false; }
    k.d = d; let pay = 0; if (k.n >= STREAK_DAYS && !k.paid) { k.paid = true; pay = STREAK_COINS; addCoins(pay); }
    store.set('streak', k); return pay ? k.n : null;
  }
  function reset() {
    st = {
      x: CHECKPOINTS[0], face: 1, mode: 'idle', sneak: false, hidden: false, t: 0, step: 0, cam: 0, done: false,
      hp: HP_MAX, meter: 0, power: 0, grounded: true, hides: 1, rollsToHide: 0, y: 0, vy: 0, ducking: false, duckT: 0, part: 0, act: null, actT: 0, hit: false, combo: 0, comboT: 0, inv: 0, vx: 0, weapon: 0, dodgeCd: 0,
      guards: markThrowers([...GUARDS.map(newGuard), newBum(), newBoss()]), boss: { phase: 'wait', t: 0, mqx: BOSS_X + 95, fold: 0 }, waves: [], rolls: ROLLS.map(([x, z]) => ({ x, z, got: false })), packs: PACKS.map(([x, z]) => ({ x, z, got: false })), bolts: BOLTS.map(([x, z]) => ({ x, z, got: false, w: 'bat' })).concat(WPICKS.map(([x, z, w]) => ({ x, z, got: false, w }))), shots: [], eshots: [], wtype: 'bat', sketchesFound: store.get('sketches', []), interns: INTERNS.map(() => ({ s: 'tied', t: 0, x: 0 })), ghostAlley: true, mqBroken: 0, cams: CAMS.map(() => ({ cd: 0 })), z: 8,
      cp: 0, tries: 1, spotted: 0, kos: 0, ties: 0, got: 0, fx: [], shake: 0, slow: 0, flash: 0, superT: -1, dead: 0,
      miaT: 0, tips: {}, tipT: 0, time: 0, earned: 0, dogT: 4, deaths: 0, doorOpen: [false, false], doorT: [null, null], doorPass: [false, false], doorC: [null, null],
    };
    held = { l: false, r: false, u: false, d: false };
  }
  const LIVES = 3; // die this many times without reaching a new checkpoint and you start the level over
  function respawn() {
    st.deaths = (st.deaths || 0) + 1; st.deathsAll = (st.deathsAll || 0) + 1; track(true);
    if (st.deaths >= LIVES && !easy) return practice() ? startOver() : askContinue();
    if (easy) st.deaths = Math.min(st.deaths, LIVES - 1);
    const cpx = CHECKPOINTS[st.cp];
    const oldBoss = st.guards.find(g => g.boss);
    st.guards = st.guards.filter(g => !g.dog && !g.boss && !g.minion).map((g, i) => g.bum ? (g.state === 'gone' || g.state === 'lurk' ? g : Object.assign(newBum(), { at: g.at, pops: g.pops })) : ((g.state === 'ko' || g.state === 'tied') && GUARDS[i].b < cpx) ? g : newGuard(GUARDS[i]));
    if (oldBoss && oldBoss.state === 'beaten') st.guards.push(oldBoss);
    else { const nb = newBoss(); st.guards.push(nb); if (st.boss.phase === 'fight') { nb.state = 'alert'; nb.cd = 1.5; nb.dir = -1; nb.say = 'Back for more?'; nb.sayT = 2.2; } }
    st.waves = [];
    Object.assign(st, { x: cpx, z: cpx >= DOCK_X ? 60 : 8, y: 0, vy: 0, grounded: true, back: null, ducking: false, face: 1, hp: HP_MAX, meter: 0, act: null, vx: 0, hidden: false, sneak: false, dead: 0, inv: 1.2, fx: [], tries: st.tries + 1, dogT: 5 });
    held.l = held.r = held.u = held.d = false;
    if (st.deaths === LIVES - 1) tip('lastlife', '<b>Last life!</b> Die again before the next checkpoint and you start over');
    saveRun();
  }
  function startOver() {
    const keep = { tries: st.tries + 1, earned: st.earned, tips: st.tips, deathsAll: st.deathsAll, maxPart: st.maxPart, maxX: st.maxX, time: st.time };
    reset(); Object.assign(st, keep, { done: true });
    saveRun();
    const box = document.createElement('div'); box.className = 'tod-end';
    box.innerHTML = `<div class="tod-card"><h2 style="color:#e0201b">3 STRIKES</h2><p>Caught 3 times in a row. Back to the start of the alley.</p><p style="font-size:13px">Fabric rolls you already got today won't pay again until tomorrow.</p><button class="p" data-e="go">Start over</button></div>`;
    box.addEventListener('click', e => { if (!e.target.dataset.e) return; box.remove(); if (st) { st.done = false; st.miaT = 1; saveRun(); } });
    root.appendChild(box);
  }

  // ---------- saving ----------
  // api (from the app): signedIn, load(), save(run|null), roll(i), finish({ghost,secs,tries}), onExit()
  const call = (fn, ...a) => { try { return Promise.resolve(api[fn] ? api[fn](...a) : null).catch(() => null); } catch (_) { return Promise.resolve(null); } };
  // ---------- play stats (the app sends them anonymously; the owner's own plays are skipped there) ----------
  let playId = '', lastTrack = 0;
  function track(force, extra) {
    if (!st || !api.track) return;
    const now = performance.now(); if (!force && now - lastTrack < 15000) return; lastTrack = now;
    call('track', Object.assign({ pid: playId, mode: api.modeName || 'hard', secs: Math.round(st.time), part: st.maxPart || 0, furthest: Math.round(st.maxX || 0), deaths: st.deathsAll || 0, tries: st.tries || 1, finished: false, stars: 0 }, extra || {}));
  }
  const practice = () => easy || !!api.startAt; // practice runs don't save
  function saveRun() {
    if (!st || st.done || practice()) return;
    call('save', { cp: st.cp, rolls: st.rolls.map((r, i) => r.got ? i : -1).filter(i => i >= 0), tries: st.tries, spotted: st.spotted, kos: st.kos, ties: st.ties, time: Math.round(st.time), hides: st.hides, rth: st.rollsToHide, earned: st.earned, deaths: st.deaths, fr: st.interns.map((n, i) => n.s !== 'tied' ? i : -1).filter(i => i >= 0), v: LAYOUT });
  }
  function restore(s) {
    const cp = Math.max(0, Math.min(CHECKPOINTS.length - 1, s.cp | 0)), cpx = CHECKPOINTS[cp];
    (s.rolls || []).forEach(i => { if (st.rolls[i]) st.rolls[i].got = true; });
    st.guards.forEach((g, i) => { if (GUARDS[i] && GUARDS[i].b < cpx) g.state = 'gone'; });
    DOORS.forEach((x, i) => { if (cpx > x) { st.doorOpen[i] = true; st.doorPass[i] = true; st.doorC[i] = 9; } });
    const bm = st.guards.find(g => g.bum); if (bm) { bm.at = DUMPS.findIndex(d => d > cpx + 200); if (bm.at < 0) bm.state = 'gone'; }
    Object.assign(st, { cp, x: cpx, z: cpx >= DOCK_X ? 60 : 8, got: st.rolls.filter(r => r.got).length, tries: Math.max(1, s.tries | 0), spotted: s.spotted | 0, kos: s.kos | 0, ties: s.ties | 0, time: +s.time || 0, hides: s.hides ? 1 : 0, rollsToHide: s.rth | 0, earned: s.earned | 0, deaths: Math.min(LIVES - 1, s.deaths | 0), inv: 1.2 });
    (s.fr || []).forEach(i => { if (st.interns[i]) st.interns[i].s = 'gone'; });
    st.miaT = 1; st.tips.move = 1;
  }
  function gotRoll(i, r) { pop(r.x, GROUND - 100, `${st.got}/${ROLLS.length}`, '#c8f031', 22); }

  // ---------- setup ----------
  // ---------- music: two beats that take turns (random one first, then back and forth) ----------
  const TRACKS = ['track1.mp3', 'track2.mp3'];
  let mus = null, musIdx = 0, musOn = true;
  try { musOn = localStorage.getItem('tod_music') !== 'off'; } catch (_) {}
  function musicPlay() {
    if (!mus || !musOn) return;
    const p = mus.play(); if (p && p.catch) p.catch(() => { if (root) root.addEventListener('pointerdown', musicPlay, { once: true }); }); // phones need a tap first
  }
  function musicStart() {
    musicStop();
    musIdx = Math.random() < 0.5 ? 0 : 1;
    mus = new Audio(base + TRACKS[musIdx]); mus.volume = 0.45; mus.preload = 'auto';
    mus.addEventListener('ended', () => { if (!mus) return; musIdx = 1 - musIdx; mus.src = base + TRACKS[musIdx]; musicPlay(); }); // next song
    musicPlay();
  }
  function musicStop() { if (mus) { mus.pause(); mus.src = ''; mus = null; } }
  function musicToggle() {
    musOn = !musOn; try { localStorage.setItem('tod_music', musOn ? 'on' : 'off'); } catch (_) {}
    const b = root && root.querySelector('[data-k=music]'); if (b) { b.textContent = musOn ? '\u266B' : '\u266B\u0338'; b.setAttribute('aria-label', musOn ? 'Turn sound off' : 'Turn sound on'); b.style.opacity = musOn ? 1 : 0.5; }
    if (musOn) musicPlay(); else if (mus) mus.pause();
  }

  async function start(path, opts) {
    if (root) return;
    base = path || base; api = opts || {};
    playId = (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2)); lastTrack = 0;
    const mode = api.mode || (api.easy ? 'easy' : 'hard'); easy = mode === 'easy';
    // how hard each mode is: damage you take, how fast they spot you, time between their attacks, warning before a hit, how often they block, how hard you hit
    const M = { easy: [0.15, 0.45, 2.0, 1.8, 0.08, 2.2], medium: [0.45, 0.7, 1.4, 1.35, 0.2, 1.5], hard: [1.0, 1.08, 0.95, 1.0, 0.36, 1.0] }[mode] || [1.0, 1.08, 0.95, 1.0, 0.36, 1.0]; // hard bumped up a notch (Dec 15)
    [dmgK, seeK, cdK, windK, blockP, heroK] = M;
    api.modeName = mode;
    if (!document.getElementById('tod-css')) { const s = document.createElement('style'); s.id = 'tod-css'; s.textContent = css; document.head.appendChild(s); }
    root = document.createElement('div'); root.className = 'tod'; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'Threads of Deception game');
    root.innerHTML = `<canvas></canvas>
<div class="tod-top"><button class="tod-x" data-k="exit" aria-label="Exit game">✕</button><div class="tod-title" id="tod-title">LEVEL 1 · THE ALLEY</div></div>
<div class="tod-tip" id="tod-tip"></div>
<div class="tod-pad"><div class="tod-stick" aria-label="Joystick: move"><div class="tod-knob"></div></div>
<div><div class="tod-col"><button class="tod-b sm gone" data-k="hide" aria-label="Hide">${IC.hide}<span>HIDE</span></button></div>
<div class="tod-col"><button class="tod-b super" data-k="super" aria-label="Super Punch">SUPER<br>PUNCH</button><button class="tod-b spin" data-k="spin" aria-label="Spin attack">\u21BB<span>SPIN</span></button><button class="tod-b big" data-k="atk" aria-label="Attack">${IC.fist}<span>ATTACK</span></button></div></div></div>
<div class="tod-rotate"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg><b>TURN YOUR PHONE SIDEWAYS</b><p>Threads of Deception is played in landscape, with both thumbs on the controls.</p></div>
<button class="tod-x tod-mus" data-k="music" aria-label="Turn sound off">\u266B</button>
<div class="tod-load">Loading…</div>`;
    document.body.appendChild(root);
    document.documentElement.style.overflow = 'hidden';
    cv = root.querySelector('canvas'); cx = cv.getContext('2d');
    ['hide', 'atk', 'super', 'spin'].forEach(k => { btn[k] = root.querySelector(`[data-k="${k}"]`); });
    bind();
    if (!musOn) { musOn = true; musicToggle(); musOn = false; } // show the music button as off
    musicStart(); audio(); // started right from the Play tap so phones allow the sound
    try { const list = await Promise.all(IMGS.map(load)); IMGS.forEach((n, i) => { img[n.split('.')[0]] = list[i]; }); dressEthan(api.outfit); }
    catch (e) { root.querySelector('.tod-load').textContent = 'Could not load the game. Check your connection and try again.'; return; }
    img.e_hide_dark = shade(img.e_hide);
    root.querySelector('.tod-load').remove();
    let saved = await call('load');
    if (!root) return;
    reset(); resize();
    const go = () => { last = performance.now(); raf = requestAnimationFrame(loop); setTimeout(() => { if (st && !practice()) { const c = todayChallenge(), sk = SERVER() ? null : streakDay(); if (SERVER() && api.streak) api.streak().then(r => { if (r && r.paid && st) { st.tips.streak = 0; tip('streak', '<b>' + r.streak + '-day streak! +' + r.paid + ' coins</b>'); } }); st.tips.daily = 0; tip('daily', (sk ? '<b>' + sk + '-day streak! +' + STREAK_COINS + ' coins.</b> ' : '') + '<b>Today:</b> ' + c.text + (store.get('daily', -1) === dayNum() ? ' \u2714' : ' (+' + DAILY_COINS + ' coins)')); } }, 4200); tip('move', 'Joystick: move. Push <b>up</b> to jump, <b>down</b> to duck (you can punch while ducking)'); };
    const fresh = () => { call('save', null); reset(); comic(go); };
    if (saved && (saved.v !== LAYOUT || easy)) saved = null;
    const at = { dock: DOCK_X + 80, sew: SEW_X + 80 }[api.startAt];
    if (at) { // jump straight to a later part of the level (practice)
      st.cp = CHECKPOINTS.filter(c => c <= at).length - 1; st.xpBase = api.startAt === 'sew' ? 220 : 40;
      Object.assign(st, { x: at, z: 60, miaT: 1, tips: { move: 1 }, doorOpen: DOORS.map(x => at > x), doorT: [null, null], doorPass: DOORS.map(x => at > x), doorC: DOORS.map(x => at > x ? 9 : null) });
      st.guards.forEach((g, i) => { if (g.bum || (GUARDS[i] && GUARDS[i].b < at)) g.state = 'gone'; });
      st.rolls.forEach(r => { if (r.x < at) r.got = true; }); st.got = 0;
      pop(at + 100, GROUND - 230, api.modeName.toUpperCase() + ' MODE', '#c8f031', 26);
      return go();
    }
    if (api.mode) pop(CHECKPOINTS[0] + 200, GROUND - 230, api.modeName.toUpperCase() + ' MODE', '#c8f031', 26);
    if (saved && saved.cp > 0) {
      const box = document.createElement('div'); box.className = 'tod-end';
      box.innerHTML = `<div class="tod-card"><h2>WELCOME BACK</h2><p>Your run is saved at <b style="color:#fff">checkpoint ${saved.cp}</b> with ${(saved.rolls || []).length}/${ROLLS.length} fabric rolls, after ${saved.tries || 1} ${saved.tries === 1 ? 'try' : 'tries'}.</p><button class="p" data-e="go">Continue</button><button class="s" data-e="new">Start over</button></div>`;
      box.addEventListener('click', e => { const a = e.target.dataset.e; if (!a) return; box.remove(); if (a === 'go') { restore(saved); go(); } else fresh(); });
      root.appendChild(box);
    } else comic(go);
  }
  function shade(im) {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(8,12,28,.62)'; x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  let menuOpen = false;
  function askContinue() { // out of lives: spend coins (5 tokens) to keep going from the checkpoint, or start over
    menuOpen = true; const srv = SERVER(), have = srv ? ((api.wallet && api.wallet.tokens) || 0) : coins(), can = srv ? have >= 5 : have >= CONTINUE_COINS;
    const m = document.createElement('div'); m.className = 'tod-menu';
    m.innerHTML = `<div class="card"><h3>OUT OF LIVES</h3><p style="margin:0 0 10px;color:#d0d0d0;text-align:center">Keep going from the last checkpoint?</p>
      <button data-m="cont"${can ? '' : ' disabled style="opacity:.45"'}>Continue \u00b7 5 tokens${srv ? '' : ` (${CONTINUE_COINS} coins)`}</button>
      <p style="margin:6px 0 0;color:#b5b5b5;font-size:12px;text-align:center">You have ${have.toLocaleString()} ${srv ? 'tokens' : 'coins'}${can ? '' : srv ? '. Earn tokens in the app and by beating goals' : '. Earn more by beating goals'}</p>
      <button data-m="over" class="q">Start over</button></div>`;
    m.addEventListener('click', e => { const c = e.target.dataset.m; if (!c || e.target.disabled) return; menuOpen = false; m.remove();
      const goOn = () => { st.deaths = LIVES - 2; respawn(); pop(st.x, GROUND - 230, 'CONTINUE!', '#c8f031', 30); };
      if (c === 'cont') { if (!srv) { addCoins(-CONTINUE_COINS); goOn(); return; }
        api.continueRun().then(ok => { if (ok) goOn(); else { askContinue(); } }); } else startOver(); });
    root.appendChild(m);
  }
  function openMenu() {
    if (!st || menuOpen) return; menuOpen = true; if (held) held.l = held.r = held.u = held.d = false;
    const fN = st.interns.filter(v => v.s !== 'tied').length, nx = MOVES.find(m => !has(m[0]));
    const prev = nx ? (MOVES[MOVES.indexOf(nx) - 1] || [0, 0])[1] : 0, k = nx ? Math.max(0, Math.min(1, (xp() - prev) / (nx[1] - prev))) : 1;
    const m = document.createElement('div'); m.className = 'tod-menu';
    m.innerHTML = `<div class="card"><h3>PAUSED</h3>
      <div class="row"><span>Fabric rolls</span><b>${st.got}/${ROLLS.length}</b></div>
      <div class="row"><span>Sketches</span><b>${st.sketchesFound.length}/${SKETCHES.length}</b></div>
      <div class="row"><span>Interns freed</span><b>${fN}/3</b></div>
      <div class="row"><span>${SERVER() ? 'Store tokens' : 'Coins'}</span><b>${(SERVER() ? ((api.wallet && api.wallet.tokens) || 0) : coins()).toLocaleString()}</b></div>
      <div class="row"><span>Coin goals done</span><b>${goalsDone().length}/${COIN_GOALS.length}</b></div>
      <div class="row"><span>${nx ? 'Next move: ' + nx[2] : 'All moves learned'}</span></div><div class="xp"><i style="width:${Math.round(k * 100)}%"></i></div>
      <button data-m="go">Resume</button><button data-m="quit" class="q">Save &amp; quit</button></div>`;
    m.addEventListener('click', e => { const c = e.target.dataset.m; if (c === 'go') { menuOpen = false; m.remove(); } else if (c === 'quit') { menuOpen = false; m.remove(); stop(); } });
    root.appendChild(m);
  }
  function stop() {
    musicStop(); if (st && !st.done) track(true);
    if (raf) saveRun();
    cancelAnimationFrame(raf); raf = 0; document.removeEventListener('visibilitychange', vis);
    window.removeEventListener('resize', resize); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    if (root) root.remove(); root = null; st = null;
    document.documentElement.style.overflow = '';
    call('onExit');
  }
  function vis() { if (document.hidden && raf) { saveRun(); track(true); } if (mus) { if (document.hidden) mus.pause(); else musicPlay(); } }
  // ---------- the intro: a motion comic (Jay's 6 panels, Dec 15). Each panel slowly moves; bubbles pop in on cue ----------
  // cam: [scale from, scale to, x% from, x% to, y% from, y% to]; bubbles: [delay s, left%, top%, text, kind, tail%]
  const INTRO = [
    { im: 'intro1', d: 6.5, cam: [1, 1.14, 0, 3, 4, 6], b: [[0.4, 3, 66, 'Every night, Ethan poured everything he had into his designs.', 'cap'], [2.8, 50, 13, 'This collection is the one. I can feel it.', 'think', 8]] },
    { im: 'intro2', d: 7, cam: [1.12, 1.12, 5, -5, 0, 0], b: [[0.6, 4, 13, 'Two years of work. Every piece is one of a kind.', 'say', 62], [3.4, 52, 13, 'These are... very interesting. We\'ll be in touch.', 'say', 72]] },
    { im: 'intro3', d: 6.5, cam: [1, 1.2, 0, -6, 0, -2], b: [[0.3, 3, 13, 'Three weeks later...', 'cap'], [3, 8, 30, 'No... no way.', 'say', 55]] },
    { im: 'intro4', d: 5, cam: [1.3, 1.1, 0, 2, 0, 0], hit: 1, b: [[1.2, 60, 24, 'Those are MY designs.', 'think', 14]] },
    { im: 'intro5', d: 8, cam: [1.14, 1.14, 6, -6, 0, 0], b: [[0.8, 6, 13, 'Who are you?', 'say', 60], [3, 34, 30, 'Someone they stole from too. I know where they keep the sketches.', 'say', 92]] },
    { im: 'intro6', d: 7, cam: [1, 1.16, 0, 5, 0, -2], b: [[0.8, 6, 16, 'Want them back? Follow me.', 'say', 92], [3.4, 6, 38, 'And stay out of the light.', 'say', 92]] },
  ];
  function comic(done) {
    const box = document.createElement('div'); box.className = 'tod-mc';
    box.innerHTML = `<div class="stg"></div><div class="ov"></div><div class="ui"><div class="tod-dots">${INTRO.map(() => '<i></i>').join('')}</div><p>Tap to continue</p></div><button class="tod-skip" data-c="skip">Skip ›</button><div class="fade"></div>`;
    const stg = box.querySelector('.stg'), ov = box.querySelector('.ov'), fade = box.querySelector('.fade');
    let i = -1, timers = [], finished = false;
    const fit = () => { const w = Math.max(root.clientWidth, root.clientHeight * 16 / 9) * 1.02, h = w * 9 / 16; Object.assign(stg.style, { width: w + 'px', height: h + 'px' }); box.style.setProperty('--fs', Math.max(13, Math.min(22, root.clientWidth / 46)) + 'px'); };
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    const later = (fn, ms) => { const go = () => { if (paused) { timers.push(setTimeout(go, 300)); return; } fn(); }; timers.push(setTimeout(go, ms)); };
    const end = () => { if (finished) return; finished = true; clear(); fade.style.opacity = 1; setTimeout(() => { box.remove(); window.removeEventListener('resize', fit); done(); }, 600); };
    const next = () => {
      clear(); i++;
      if (i >= INTRO.length) return end();
      const P = INTRO[i], c = P.cam, old = stg.querySelector('.lyr');
      const lyr = document.createElement('div'); lyr.className = 'lyr';
      lyr.innerHTML = `<img src="${img[P.im].src}" alt="Story panel ${i + 1} of ${INTRO.length}">`;
      ov.innerHTML = P.b.map(([, x, y, t, k, tx]) => `<div class="${k === 'cap' ? 'cap' : 'bub' + (k === 'think' ? ' think' : '')}" style="left:${x}%;top:${y}%;--tx:${tx || 30}%"></div>`).join('');
      P.b.forEach((bb, j) => { ov.children[j].textContent = bb[3]; });
      stg.appendChild(lyr);
      lyr.animate([{ transform: `translate(${c[2]}%,${c[4]}%) scale(${c[0]})` }, { transform: `translate(${c[3]}%,${c[5]}%) scale(${c[1]})` }], { duration: P.d * 1000 + 800, easing: 'ease-out', fill: 'forwards' });
      lyr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: P.hit ? 120 : 600, fill: 'forwards' });
      if (old) { old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' }); setTimeout(() => old.remove(), 650); }
      if (P.hit) { sfx('boom'); stg.animate([{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(calc(-50% - 14px),calc(-50% + 8px))' }, { transform: 'translate(calc(-50% + 12px),calc(-50% - 6px))' }, { transform: 'translate(calc(-50% - 6px),calc(-50% + 4px))' }, { transform: 'translate(-50%,-50%)' }], { duration: 380 }); }
      else sfx('whoosh');
      P.b.forEach(([t], j) => later(() => { const el = ov.children[j]; if (el) { el.classList.add('on'); sfx('pickup'); } }, t * 1000));
      box.querySelectorAll('.tod-dots i').forEach((d, j) => d.classList.toggle('on', j === i));
      later(next, P.d * 1000);
    };
    box.addEventListener('click', e => { if (e.target.dataset.c === 'skip') return end(); next(); });
    window.addEventListener('resize', fit);
    root.appendChild(box); fit(); next();
  }
  const SHORT = { move: 'Joystick to move. Up to jump', lastlife: '<b>Last life</b>', super: '<b>SUPER</b> ready', fight: 'Spotted! Fight back',
    tieworker: 'Tap <b>TIE UP</b> or he wakes up', tie: 'Tap <b>TIE UP</b> so he stays down', moves: 'Hide to heal', hidden: 'Hidden. Healing', loud: 'Landings are loud',
    fork: 'Walk around it', prop: null, cover: null, solid: 'Take him down to pass', pack: null, cam: 'Stay out of the camera light', guard: 'Stay out of the light. Sneak up behind',
    workers: 'Workers fight too', mq: 'Some mannequins are alive', dogs: 'Dogs! Punch or sidestep', bum: null, lanes: 'Up/down walks. <b>Flick up</b> to jump kick',
    boss: '<b>CHARGE</b>: step aside. <b>JUMP</b>: jump', blind: 'He can\'t see. <b>GRAB</b> him', grab: 'Dizzy. <b>GRAB</b> him', tripped: 'He\'s down. Hit him', intern: 'Someone needs help',
    spin: null, roll: null, sketch: null, door: null };
  function tip(id, html) {
    if (!st || st.tips[id]) return;
    if (id in SHORT) { if (SHORT[id] === null) { st.tips[id] = 1; return; } html = SHORT[id]; }
    st.tips[id] = 1; st.tipT = 4.5;
    const el = root.querySelector('#tod-tip'); el.innerHTML = html; el.style.opacity = 1;
  }

  // ---------- input ----------
  function bind() {
    window.addEventListener('resize', resize); window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); document.addEventListener('visibilitychange', vis);
    root.addEventListener('contextmenu', e => e.preventDefault());
    const stick = root.querySelector('.tod-stick'), knob = stick.querySelector('.tod-knob');
    let sid = null, ox = 0, oy = 0; // ox/oy: where the thumb first landed: the stick's center follows your thumb
    let calmT = 0, upFired = false, flickT = -9999, sideOn = 0, sideT = { '-1': -9999, '1': -9999 }, tapEnd = {}; // calmT: last time the stick was near the middle vertically
    const steer = e => {
      const r = stick.getBoundingClientRect(), R = r.width * 0.36, now = performance.now();
      let dx = e.clientX - ox, dy = e.clientY - oy;
      if (rot) [dx, dy] = [dy, -dx]; // screen is turned: the player's right is the screen's down
      const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      if (!held || !st) return;
      held.l = dx < -R * 0.22; held.r = dx > R * 0.22;
      held.mx = Math.min(1, 0.45 + Math.abs(dx) / R * 0.7); held.mz = Math.min(1, 0.45 + Math.abs(dy) / R * 0.7); // push a little = walk slow, push all the way = full speed
      const side = dx < -R * 0.6 ? -1 : dx > R * 0.6 ? 1 : 0; // double-TAP left or right = roll: push, let go, push again quickly
      if (side && !sideOn) { tapEnd[-side] = -9999; /* going the other way cancels it */ if (now - (tapEnd[side] || -9999) < 280) { roll(side); tapEnd[side] = -9999; } sideOn = side; sideT[side] = now; }
      else if (!side && sideOn && Math.abs(dx) < R * 0.2) { if (now - sideT[sideOn] < 200) tapEnd[sideOn] = now; sideOn = 0; }
      const lanes = st.x >= RAMP, ny = dy / R;
      if (Math.abs(ny) < 0.35) { upFired = false; calmT = now; }
      if (!lanes) { // alley: up jumps, down ducks
        if (ny < -0.6 && !upFired) { upFired = true; jump(); }
        if (ny > 0.6 && !st.ducking) duck(true);
      }
      else if (ny < -0.92 && !upFired && now - calmT < 130) { upFired = true; flickT = now; jumpKick(); } // dock + factory: a quick FLICK up = flying jump kick
      if (st.ducking && (lanes || ny < 0.45)) duck(false);
      held.u = lanes && ny < -0.4 && now - flickT > 400; held.d = lanes && ny > 0.4; // a slow push up/down walks the floor
    };
    const release = () => { if (sideOn && performance.now() - sideT[sideOn] < 200) tapEnd[sideOn] = performance.now(); sideOn = 0; sid = null; knob.style.transform = ''; upFired = false; duck(false); if (held) held.l = held.r = held.u = held.d = false; };
    stick.addEventListener('pointerdown', e => { e.preventDefault(); sid = e.pointerId; calmT = performance.now();
      { const r = stick.getBoundingClientRect(), cxp = r.left + r.width / 2, cyp = r.top + r.height / 2, lim = r.width * 0.22; // a thumb that lands off-center doesn't jerk Ethan around
        ox = cxp + Math.max(-lim, Math.min(lim, e.clientX - cxp)); oy = cyp + Math.max(-lim, Math.min(lim, e.clientY - cyp)); } try { stick.setPointerCapture(sid); } catch (_) {} steer(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : null; steer(ev && ev.length ? ev[ev.length - 1] : e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => stick.addEventListener(t, e => { if (e.pointerId === sid) release(); }));
    root.querySelectorAll('.tod-b, .tod-x').forEach(b => {
      const k = b.dataset.k;
      const down = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} press(k, true); b.classList.add('down'); };
      const up = e => { e.preventDefault(); press(k, false); b.classList.remove('down'); };
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    });
  }
  function press(k, on) {
    if (k === 'exit') { if (!on) openMenu(); return; }
    if (k === 'music') { if (!on) musicToggle(); return; }
    if (!st) return;
    if (k === 'l' || k === 'r' || k === 'u' || k === 'd') { held[k] = on; return; }
    if (k === 'hide') { if (on) hideOrDodge(); return; }
    if (!on || st.done || st.dead) return;
    if (k === 'atk') attack();
    if (k === 'super') superPunch();
    if (k === 'spin') spinAttack();
  }
  const kdTap = {};
  function kd(e) {
    if (!st) return;
    const k = e.key.toLowerCase();
    if (['arrowleft', 'a', 'arrowright', 'd'].includes(k) && !e.repeat) { const d = ['arrowleft', 'a'].includes(k) ? -1 : 1, now = performance.now(); if (now - (kdTap[d] || -9999) < 280) { roll(d); kdTap[d] = -9999; } else kdTap[d] = now; }
    held.mx = held.mz = 1; // keyboard is always full speed
    if (['arrowleft', 'a'].includes(k)) held.l = true;
    else if (['arrowright', 'd'].includes(k)) held.r = true;
    else if (['arrowup', 'w'].includes(k)) { if (st.x >= RAMP) held.u = true; else if (!e.repeat) jump(); }
    else if (k === 'arrowdown') { if (st.x >= RAMP) held.d = true; else duck(true); }
    else if (e.repeat) { e.preventDefault(); return; }
    else if (k === ' ') jump();
    else if (k === 'c') duck(true);
    else if (['e', 'h'].includes(k)) press('hide', true);
    else if (['f', 'j', 'enter'].includes(k)) press('atk', true);
    else if (k === 'q') press('super', true);
    else if (k === 'r') press('spin', true);
    else if (k === 'escape') stop();
    else return;
    e.preventDefault();
  }
  function ku(e) {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'a'].includes(k)) held.l = false;
    if (['arrowright', 'd'].includes(k)) held.r = false;
    if (['arrowup', 'w'].includes(k)) held.u = false;
    if (k === 'arrowdown') { held.d = false; duck(false); }
    if (k === 'c') duck(false);
  }

  // ---------- helpers ----------
  const spotAt = x => SPOTS.find(([a, b]) => x > a + 10 && x < b - 10);
  const propHalf = p => img[p[2]].width / 4 - 8;
  const behindProp = () => PROPS.find(p => Math.abs(st.x - p[0]) < propHalf(p) && st.z < p[1] - 2 && p[1] - st.z < 50);
  const frontOfProp = () => PROPS.find(p => Math.abs(st.x - p[0]) < propHalf(p) && st.z >= p[1] - 2 && st.z - p[1] < 60);
  // height of the cover Ethan is standing over (0 = the floor)
  const propTop = () => { let t = 0; PROPS.forEach(p => { if (Math.abs(st.z - p[1]) < 12 && Math.abs(st.x - p[0]) < img[p[2]].width / 4 - 6) t = Math.max(t, img[p[2]].height / 2 - 8); }); return t; };
  const besideProp = () => PROPS.find(p => Math.abs(st.z - p[1]) < 14 && Math.abs(st.x - p[0]) < img[p[2]].width / 4 + 34);
  const canHide = () => st.hides > 0 && !st.act && st.y <= 0 && st.grounded && !!(behindProp() || besideProp());
  const lane = (o, w) => Math.abs((o.z || 0) - st.z) < (w || LANE);
  const active = g => g.state === 'patrol' || g.state === 'sus' || g.state === 'alert';
  const fighting = () => st.guards.some(g => g.state === 'alert' && Math.abs(g.x - st.x) < 320);
  const behind = g => (st.x - g.x) * g.dir < 0;
  const takedownTarget = () => st.guards.find(g => (g.state === 'patrol' || g.state === 'sus' || (g.worker && g.state === 'sew')) && Math.abs(g.x - st.x) < 66 && lane(g, 30) && behind(g) && !g.hurt);
  const tieTarget = () => !fighting() && st.guards.find(g => g.state === 'ko' && Math.abs(g.x - st.x) < 125 && lane(g, 34));
  function pop(x, y, text, color, size) { st.fx.push({ x, y: y + st.z, text, color: color || '#ffd21f', size: size || 30, t: 0 }); sfxFor(text); }

  // ---------- sound effects: made in code (Web Audio), no files ----------
  let ac = null, sfxBus = null, noiseBuf = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); sfxBus = ac.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (_) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  function env(g, t, dur, vol) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  function tone(type, f0, f1, dur, vol, delay) {
    const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, dur, vol); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, ftype, f0, f1, delay) {
    const t = ac.currentTime + (delay || 0), n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noiseBuf; n.loop = true; f.type = ftype; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, dur, vol); n.connect(f); f.connect(g); g.connect(sfxBus); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
  }
  const SFX = {
    hit: () => { noise(0.09, 0.55, 'lowpass', 2600, 500); tone('sine', 150, 55, 0.14, 0.8); },
    hurt: () => { tone('sine', 115, 45, 0.2, 0.9); noise(0.13, 0.45, 'lowpass', 1300, 250); tone('sawtooth', 230, 130, 0.12, 0.12); },
    block: () => { tone('square', 1500, 1400, 0.06, 0.12); tone('triangle', 2200, 2100, 0.12, 0.14); },
    whoosh: () => noise(0.17, 0.25, 'bandpass', 500, 3200),
    alarm: () => { tone('square', 880, 880, 0.1, 0.16); tone('square', 660, 660, 0.15, 0.16, 0.11); },
    caught: () => { tone('sawtooth', 330, 60, 0.65, 0.22); noise(0.3, 0.3, 'lowpass', 900, 120); },
    ko: () => { tone('sine', 95, 32, 0.38, 1); noise(0.26, 0.45, 'lowpass', 900, 140); },
    tie: () => { noise(0.12, 0.22, 'bandpass', 2400, 900); noise(0.12, 0.22, 'bandpass', 2400, 900, 0.14); },
    boom: () => { tone('sine', 75, 28, 0.9, 1); noise(0.8, 0.75, 'lowpass', 3200, 90); },
    chime: () => { tone('triangle', 660, 660, 0.14, 0.25); tone('triangle', 990, 990, 0.2, 0.25, 0.1); },
    pickup: () => { tone('sine', 880, 880, 0.08, 0.28); tone('sine', 1320, 1320, 0.14, 0.28, 0.07); },
    heal: () => { tone('sine', 520, 880, 0.32, 0.3); tone('triangle', 780, 1170, 0.32, 0.12); },
    bark: () => { for (const d of [0, 0.2]) { tone('sawtooth', 540, 250, 0.11, 0.22, d); noise(0.09, 0.35, 'bandpass', 1600, 700, d); tone('square', 270, 130, 0.09, 0.1, d); } },
    yelp: () => { tone('triangle', 900, 1600, 0.08, 0.3); tone('triangle', 1600, 650, 0.2, 0.3, 0.08); },
    howl: () => { tone('triangle', 700, 1100, 0.25, 0.25); tone('triangle', 1100, 600, 0.45, 0.25, 0.25); },
    growl: () => { tone('sawtooth', 95, 80, 0.5, 0.18); noise(0.5, 0.25, 'lowpass', 420, 300); },
    crack: () => { noise(0.05, 0.75, 'highpass', 2200, 2200); noise(0.05, 0.5, 'highpass', 3200, 3200, 0.06); tone('square', 220, 90, 0.12, 0.14); },
    creak: () => { tone('sawtooth', 135, 92, 0.65, 0.1); tone('sawtooth', 142, 98, 0.65, 0.07); },
    door: () => { noise(0.03, 0.6, 'highpass', 3000, 3000); tone('sawtooth', 165, 105, 0.75, 0.09, 0.08); },
    bang: () => { tone('square', 182, 170, 0.38, 0.11); tone('square', 251, 240, 0.38, 0.09); noise(0.22, 0.55, 'lowpass', 1600, 280); },
    jump: () => tone('sine', 320, 640, 0.1, 0.14),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.25, i * 0.12)),
  };
  function sfx(name) { if (!musOn || !SFX[name] || !audio()) return; try { SFX[name](); } catch (_) {} }
  function sfxFor(text) {
    const t = String(text);
    if (WORDS.includes(t)) return sfx('hit');
    const map = { 'OOF!': 'hurt', 'BLOCK!': 'block', 'TOUGH!': 'block', 'MISS': 'whoosh', 'HEY!': 'alarm', 'CAUGHT!': 'caught', 'TIED UP': 'tie', 'SUPER PUNCH!': 'boom', 'CHECKPOINT': 'chime', 'FABRIC ROLL': 'pickup', 'FABRIC BAT x3': 'pickup', 'HIDE READY': 'chime',
      'WOOF! WOOF!': 'bark', 'YELP!': 'yelp', 'AROOO!': 'howl', 'GRRR!': 'growl', 'CRACK!': 'crack', 'CREAK…': 'creak', 'CLICK…': 'door' };
    if (map[t]) return sfx(map[t]);
    if (/HEALTH$/.test(t)) return sfx('heal');
    if (/ x\d+$/.test(t)) return sfx('pickup');
    if (/BROKE$/.test(t)) return sfx('block');
    if (/\u25ce|◎/.test(t)) return sfx('pickup');
  }
  function addPower(n) { const was = st.power; st.power = Math.min(100, st.power + n); if (was < 100 && st.power >= 100) tip('super', '<b>SUPER PUNCH</b> is ready! Save it for when you\'re cornered'); }
  function alertGuard(g, quiet) {
    if (g.state === 'alert') return;
    g.state = 'alert'; g.wind = 0; g.cd = 0.6;
    if (!quiet) {
      if (!st.warned) { st.warned = true; g.say = 'Hey! You\'re not supposed to be here.\nThis is private property of Veneer House!'; g.sayT = 3.2; g.cd = 1.3; }
      else pop(g.x, GROUND - 200, 'HEY!', '#e0201b', 34);
      st.spotted++; st.shake = 0.3; if (st.x < DOCK_X) st.ghostAlley = false;
    }
    st.guards.forEach(o => { if (o !== g && (o.state === 'patrol' || o.state === 'sus') && Math.abs(o.x - g.x) < 600) { o.state = 'alert'; o.cd = 1.2; } });
    tip('fight', st.x < RAMP ? 'He saw you! <b>ATTACK</b>. Duck (joystick <b>down</b>) under his punches' : 'He saw you! <b>ATTACK</b>. Step up or down to dodge his punches');
  }
  function knockOut(g, dir, push) {
    sfx('ko');
    if (g.mq) { st.mqBroken = (st.mqBroken || 0) + 1; st.bolts.push({ x: g.x + dir * 40, z: g.z, got: false, w: 'arm' });
      g.state = 'broken'; g.hurt = 0; g.wind = 0; g.vx = dir * push * 0.7; g.fall = dir; st.kos++; addPower(8); pop(g.x, GROUND - 150, 'CRACK!', '#e8b36a', 28); return; }
    if (g.dog) { g.state = 'flee'; g.hurt = 0; g.wind = 0; g.vx = dir * push * 0.6; g.dir = dir; pop(g.x, GROUND - 120, 'AROOO!', '#ffd21f', 24); st.kos++; addPower(6); return; }
    if (g.bum) { g.state = 'retreat'; g.hurt = 0; g.wind = 0; g.vx = dir * push * 0.5; g.say = pick(BUM_QUIT); g.sayT = 2.2; st.kos++; addPower(8); return; }
    if (g.boss) { g.state = 'beaten'; g.hurt = 0; g.wind = 0; g.sp = null; g.vx = dir * push * 0.6; st.kos++; st.waves = []; st.boss.phase = 'won'; st.boss.t = 0;
      pop(g.x, GROUND - 240, 'MANAGER DOWN!', '#c8f031', 40); sfx('boom'); st.flash = 0.7; st.slow = 0.8; st.shake = 0.5; g.say = 'Heh... they\'re long gone.'; g.sayT = 3;
      st.guards.forEach(o => { if (o.minion && active(o)) { o.state = 'ko'; o.wake = 999; } }); saveRun(); return; }
    g.state = 'ko'; g.hurt = 0; g.wind = 0; g.vx = dir * push; g.wake = g.minion ? 40 : 8; st.kos++;
    if (g.worker) { pop(g.x, GROUND - 120, 'KNOCKED OUT!', '#ffd21f', 22); tip('tieworker', 'Knocked out workers <b>wake up</b>. Stand over him and tap <b>TIE UP</b>'); return; }
    tip('tie', 'Knocked out! Tap <b>TIE UP</b> next to him so he stays down');
  }
  function hitGuard(g, dmg, dir, unblockable) {
    const helpless = g.daze > 0 || g.blind > 0 || g.trip > 0; if (g.trip > 0) dmg *= 1.6;
    if (!unblockable && !helpless && !g.dog && g.state === 'alert' && g.dir === -dir && Math.random() < blockP) {
      pop(g.x, GROUND - 170, 'BLOCK!', '#9fd0ff', 24); g.cd = 0; g.flurry = Math.max(g.flurry, 1); g.vx = dir * 60; return; // blocks, then punches right back
    }
    g.hp -= dmg * heroK; g.vx = dir * 140;
    g.heat = (g.heat || 0) + 1;
    const tough = !g.dog && (g.armor > 0 || (g.wind > 0 && Math.random() < 0.35));
    if (g.heat >= 3 && !tough) { g.armor = 1.0; g.heat = 0; }
    if (tough) pop(g.x, GROUND - 170, 'TOUGH!', '#ff9f43', 22); // took the hit without flinching
    else if (g.dog) { g.hurt = 0.3; g.wind = 0; g.cd = 0.5; pop(g.x, GROUND - 110, 'YELP!', '#ffd21f', 24); }
    else { g.hurt = helpless ? Math.max(g.hurt, 0.1) : 0.22; g.wind = 0; g.cd = 0; g.flurry = 1; pop(g.x, GROUND - 170, WORDS[(Math.random() * WORDS.length) | 0]); } // flinches, then counters
    st.shake = 0.18;
    addPower(5);
    if (g.boss && g.hp > 0 && Math.random() < 0.18 && !(g.sayT > 0)) { g.say = pick(BOSS_HIT); g.sayT = 1.6; }
    if (g.hp <= 0) knockOut(g, dir, 380); else if (!g.boss) alertGuard(g, true);
    tip('moves', 'Too many guards? Run behind cover and <b>HIDE</b> to get your health back');
  }

  // ---------- actions ----------
  function hideOrDodge() {
    if (st.hidden) { st.hidden = false; if (st.back) { st.x = st.back[0]; st.z = st.back[1]; st.back = null; } return; }
    if (!canHide()) return;
    const bp = !behindProp() && besideProp();
    if (bp) { st.back = [st.x, st.z]; st.x = bp[0]; st.z = Math.max(0, bp[1] - 12); } // step in behind it
    st.hidden = true; st.hides--; st.rollsToHide = 0; held.l = held.r = held.u = held.d = false;
    // the guards lose track of you
    st.guards.forEach(g => { if (g.state === 'alert' && Math.abs(g.x - st.x) < 900) { g.state = 'sus'; g.wind = 0; g.flurry = 0; if (!g.dog) pop(g.x, GROUND - 200, 'Where\'d he go?', '#ffd21f', 22); } });
    st.meter = Math.min(st.meter, 0.6);
    tip('hidden', 'Hidden! Your health refills while you stay here. Collect <b>3 fabric rolls</b> to earn another hide');
  }
  function jump() {
    if (!st || st.done || st.dead || !st.grounded || (st.act && st.act !== 'punch')) return;
    sfx('jump');
    st.vy = JUMP_V; st.y += 0.01; st.grounded = false; st.hidden = false; st.act = null;
  }
  function jumpKick() { // flick up on the floor: jump and kick in one move
    if (!st || st.done || st.dead || !st.grounded || st.hidden) return;
    jump(); if (st.grounded) return;
    st.act = 'airkick'; st.actT = 0; st.hit = false; st.vx = st.face * 160;
  }
  function duck(on) {
    if (!st || st.done) return;
    if (on && !st.ducking && st.grounded && !st.dead && !st.hidden) { st.ducking = true; st.act = null; }
    if (!on) st.ducking = false;
  }
  function attack() {
    if (st.act) { // mid-punch: remember one tap and throw it the moment this punch ends (not while hurt, grabbing or tying)
      if (['punch', 'lowpunch', 'kick', 'upper', 'swing', 'throw'].includes(st.act)) st.buf = 0.25;
      return;
    }
    st.buf = 0;
    const di = nearDoor(); if (di >= 0) { st.doorT[di] = 0; pop(DOORS[di], GROUND - 220, 'CLICK…', '#ffffff', 22); return; } // push the door open
    if (st.ducking) { st.act = 'lowpunch'; st.actT = 0; st.hit = false; return; } // punch from a crouch
    if (!st.grounded) { st.act = 'airkick'; st.actT = 0; st.hit = false; return; }
    const fi = freeTarget();
    if (fi >= 0) { const n = st.interns[fi], I = INTERNS[fi]; st.act = 'tie'; st.actT = 0; st.face = I.x > st.x ? 1 : -1; n.s = 'free'; n.t = 0; n.x = I.x; st.freed = (st.freed || 0) + 1;
      st.xpBonus = (st.xpBonus || 0) + 40; sfx('heal'); pop(I.x, GROUND - 230, `INTERN FREED ${st.interns.filter(v => v.s !== 'tied').length}/3`, '#c8f031', 28);
      setTimeout(() => { if (!st) return; pop(I.x, GROUND - 270, I.reward + '!', '#ffffff', 26);
        if (fi === 0) st.hp = HP_MAX; else if (fi === 1) { if (st.deaths > 0) st.deaths--; else st.hp = HP_MAX; } else st.power = 100; }, 1100);
      saveRun(); return; }
    const ct = counterTarget();
    if (ct) { // tapped right before his hit lands: catch it and slam him
      const d = ct.x >= st.x ? 1 : -1; st.face = d; st.act = 'counter'; st.actT = 0; st.hit = true; st.inv = Math.max(st.inv, 0.45); st.slow = 0.35; st.hidden = false;
      ct.wind = 0; ct.atkT = 0; ct.flurry = 0; hitGuard(ct, 2.5, d, true); if (ct.hp > 0) { ct.vx = d * 420; ct.hurt = 0.7; if (!ct.boss && !ct.dog) ct.daze = 1.2; }
      pop(st.x, GROUND - 230, 'COUNTER!', '#ffd21f', 34); sfx('boom'); addPower(12); return;
    }
    const gt = grabTarget();
    if (gt) { // grab a dizzy / blinded enemy and throw him into his friends
      st.face = gt.x >= st.x ? 1 : -1; st.act = 'heave'; st.actT = 0; st.hit = true; st.hidden = false;
      gt.daze = 0; gt.blind = 0; gt.trip = 0; gt.thrown = { vx: st.face * 620, t: 0, hits: 0 }; gt.ay = 40; gt.x = st.x + st.face * 50;
      pop(st.x, GROUND - 220, 'THROW!', '#c8f031', 30); sfx('whoosh'); addPower(10); return;
    }
    const sm = fighting() || !tieTarget() ? stompTarget() : null;
    if (sm) { st.face = sm.x >= st.x ? 1 : -1; st.act = 'stomp'; st.actT = 0; st.hit = true; sm.wake = Math.max(sm.wake, 10); st.shake = 0.2; pop(sm.x, GROUND - 90, 'STOMP!', '#ff9f43', 26); sfx('block'); addPower(6); return; }
    const td = takedownTarget();
    st.hidden = false;
    if (td) { // silent takedown from behind
      st.face = td.x > st.x ? 1 : -1; st.act = 'grab'; st.actT = 0;
      td.state = 'ko'; td.vx = 0; td.wake = 18; st.kos++; addPower(20); pop(td.x, GROUND - 170, 'TAKEDOWN!', '#c8f031', 26);
      tip('tie', 'Silent takedown! Tap <b>TIE UP</b> next to him so he stays down');
      return;
    }
    const tie = tieTarget();
    if (tie) { st.act = 'tie'; st.actT = 0; st.face = tie.x > st.x ? 1 : -1; tie.state = 'tied'; st.ties++; addPower(6); pop(tie.x, GROUND - 120, 'TIED UP', '#c8f031', 22); return; }
    if (st.weapon > 0 && (st.wtype === 'spool' || st.wtype === 'tag' || st.wtype === 'mtape' || st.wtype === 'cloth')) { // throw a spool / tape / fabric, or shoot a price tag
      const tg = st.wtype === 'tag', kind = st.wtype; st.act = 'throw'; st.weapon--; st.actT = 0; st.comboT = 0; st.hit = true;
      st.shots.push({ x: st.x + st.face * 40, y: GROUND - (tg ? 128 : 120), z: st.z, vx: st.face * (tg ? 950 : kind === 'cloth' ? 520 : 620), t: 0, tag: tg, kind }); sfx(tg ? 'crack' : 'whoosh');
      if (!st.weapon) pop(st.x, GROUND - 200, tg ? 'OUT OF TAGS' : 'OUT OF ' + WEAPON[kind].name + (kind === 'spool' ? 'S' : ''), '#b5b5b5', 18); return;
    }
    if (st.weapon > 0) { st.act = 'swing'; st.weapon--; if (!st.weapon) pop(st.x, GROUND - 200, WEAPON[st.wtype].name + ' BROKE', '#b5b5b5', 18); }
    else { st.combo = st.comboT > 0 ? (st.combo + 1) % 3 : 0; if (st.combo === 2) { st.fin = has('upper') ? !st.fin : false; st.act = st.fin ? 'upper' : 'kick'; } else st.act = 'punch'; } // every other combo ends in an uppercut
    st.actT = 0; st.comboT = 0.65; st.hit = false; st.sneak = false;
  }
  // ---- Ethan learns moves as he earns XP (Dec 16): knockouts, tie-ups, fabric rolls and checkpoints all count ----
  const MOVES = [['roll', 25, 'DODGE ROLL', '<b>Double-tap</b> left or right'], ['counter', 70, 'COUNTER', 'Tap when you see <b>COUNTER!</b>'],
    ['upper', 130, 'UPPERCUT', 'Finish combos with it'], ['grab', 200, 'GRAB & THROW', 'Tap <b>GRAB</b> on dizzy enemies'],
    ['spin', 290, 'SPIN ATTACK', 'Tap <b>SPIN</b> when surrounded']];
  const xp = () => st.kos * 10 + st.ties * 6 + st.got * 8 + st.cp * 12 + (st.xpBase || 0) + (st.xpBonus || 0);
  const has = m => { const d = MOVES.find(v => v[0] === m); return !d || xp() >= d[1]; };
  function learnMoves() {
    if (!st.learned) { st.learned = MOVES.filter(m => has(m[0])).map(m => m[0]); return; } // a loaded save: no fanfare for moves he already had
    if ((st.learnT || 0) > 0) return; // one announcement at a time
    MOVES.some(([m, , name, how]) => { if (!st.learned.includes(m) && has(m)) { st.learnT = 2.6;
      st.learned.push(m); st.slow = Math.max(st.slow, 0.7); st.flash = Math.max(st.flash, 0.35); sfx('heal');
      pop(st.cam + view().vw / 2, GROUND - 260, 'NEW MOVE: ' + name, '#c8f031', 30); pop(st.cam + view().vw / 2, GROUND - 228, how.replace(/<[^>]+>/g, ''), '#ffffff', 16); return true;
    } return false; });
  }
  const statusOk = g => !g.boss && active(g) && !g.thrown;
  function freeTarget() {
    if (!st.grounded || fighting()) return -1;
    return st.interns.findIndex((n, i) => n.s === 'tied' && Math.abs(INTERNS[i].x - st.x) < 80 && Math.abs(INTERNS[i].z - st.z) < 34);
  }
  function updInterns(dt) {
    st.interns.forEach((n, i) => { const I = INTERNS[i];
      if (n.s === 'tied' && Math.abs(I.x - st.x) < 420 && !st.tips.intern) tip('intern', 'Someone\'s tied up! Walk up and tap <b>FREE</b> to cut them loose');
      if (n.s === 'free') { n.t += dt; if (n.t > 3.6) { n.s = 'run'; n.t = 0; } }
      if (n.s === 'run') { n.t += dt; n.x += 420 * dt; if (n.t > 3) n.s = 'gone'; } });
  }
  function counterTarget() {
    if (!st.grounded || st.ducking || !has('counter')) return null;
    return st.guards.find(g => g.state === 'alert' && !g.thrower && g.wind > 0 && g.wind < 0.34 && !(g.sp) && lane(g, 40) && Math.abs(g.x - st.x) < 125) || null;
  }
  function grabTarget() {
    if (!st.grounded || !has('grab')) return null;
    return st.guards.find(g => statusOk(g) && !g.dog && (g.daze > 0 || g.blind > 0 || g.trip > 0) && lane(g, 40) && Math.abs(g.x - st.x) < 95) || null;
  }
  function stompTarget() {
    if (!st.grounded || !has('grab')) return null;
    return st.guards.find(g => g.state === 'ko' && !g.boss && lane(g, 40) && Math.abs(g.x - st.x) < 80 && g.wake < 9) || null;
  }
  function moveName() {
    if (!st) return 'ATTACK';
    if (counterTarget()) return 'COUNTER';
    if (grabTarget()) return 'GRAB';
    if (fighting() && stompTarget()) return 'STOMP';
    return 'ATTACK';
  }
  function roll(dir) { // dodge roll: quick, can't be hit, goes right past enemies
    if (!st || st.act || !st.grounded || st.dodgeCd > 0 || st.hidden || st.dead || st.done || !has('roll')) return;
    st.act = 'roll'; st.actT = 0; st.face = dir; st.vx = dir * 640; st.inv = Math.max(st.inv, 0.42); st.dodgeCd = 0.7; st.ducking = false; sfx('whoosh');
    tip('roll', 'Nice roll! <b>Double-tap</b> left or right any time to roll past enemies');
  }
  const SPIN_CD = () => easy ? 4 : api.modeName === 'hard' ? 7 : 6;
  function spinAttack() { // knock back everyone around you
    if (st.act || (st.spinCd || 0) > 0 || st.hidden || !st.grounded || !has('spin')) return;
    st.act = 'spin'; st.actT = 0; st.hit = false; st.spinCd = SPIN_CD(); st.inv = Math.max(st.inv, 0.45); sfx('whoosh');
  }
  function superPunch() {
    if (st.power < 100 || st.superT >= 0) return;
    st.power = 0; st.superT = 0; st.slow = 0.9; st.flash = 1; st.inv = 1.4; st.hidden = false;
  }
  function superImpact() {
    st.shake = 0.7; st.flash = 0.8;
    pop(st.x, GROUND - 230, 'SUPER PUNCH!', '#ffffff', 40);
    st.guards.forEach(g => { if (active(g) && Math.abs(g.x - st.x) < 560) { if (g.boss) { g.hp -= 9; g.hurt = 0.5; g.sp = null; g.vx = (g.x >= st.x ? 1 : -1) * 300; pop(g.x, GROUND - 240, 'HE\'S STILL STANDING!', '#ff9f43', 24); if (g.hp <= 0) knockOut(g, g.x >= st.x ? 1 : -1, 600); return; } g.hp = 0; knockOut(g, g.x >= st.x ? 1 : -1, 900); } });
  }

  // ---------- loop ----------
  function resize() {
    if (!root) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    // phones that stay upright (rotation lock, or apps like Instagram that won't turn): turn the game sideways ourselves
    const iw = window.innerWidth, ih = window.innerHeight, touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    rot = touch && ih > iw;
    root.classList.toggle('rot', rot);
    if (rot) Object.assign(root.style, { inset: 'auto', top: '0px', left: '0px', width: ih + 'px', height: iw + 'px', transformOrigin: 'top left', transform: `translateX(${iw}px) rotate(90deg)` });
    else Object.assign(root.style, { inset: '', top: '', left: '', width: '', height: '', transformOrigin: '', transform: '' });
    W = root.clientWidth; H = root.clientHeight;
    paused = false;
    root.classList.toggle('portrait', false);
    if (paused && held) held.l = held.r = held.u = held.d = false;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function view() {
    const portrait = H > W;
    if (portrait) { // only reached on a tall desktop window
      const top = 50, areaH = H - 170 - top, s = Math.min(areaH / WH, W / 430);
      const oy = top + (areaH - WH * s) * 0.45;
      return { s, oy, vw: W / s, hudTop: oy + 10, barY: oy + WH * s - 10 };
    }
    // landscape: fill the height, trimming the dark sky at the top of the art
    const top = H < 520 ? 40 : 50, areaH = H - top;
    const s = Math.min(areaH / 470, W / 560);
    const oy = top - 55 * s + Math.max(0, areaH - 470 * s) / 2;
    return { s, oy, vw: W / s, hudTop: top + 4, barY: Math.min(oy + WH * s - 10, H - 8) };
  }
  function loop(now) {
    if (!st) return;
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused || menuOpen) { raf = requestAnimationFrame(loop); return; }
    if (st.slow > 0) { st.slow -= dt; dt *= 0.25; }
    update(dt); draw(now / 1000);
    raf = requestAnimationFrame(loop);
  }
  function camera(dt) {
    const { vw } = view();
    const target = Math.max(0, Math.min(LEVEL_W - vw, st.boss.phase === 'intro' ? (st.x + BOSS_X) / 2 - vw / 2 + 40 : st.x - vw * 0.4));
    st.cam += (target - st.cam) * Math.min(1, dt * 6);
  }

  function update(dt) {
    if (st.done) return;
    st.t += dt; st.time += dt;
    if (st.tipT > 0 && (st.tipT -= dt) <= 0) root.querySelector('#tod-tip').style.opacity = 0;
    st.shake = Math.max(0, st.shake - dt); st.flash = Math.max(0, st.flash - dt * 2.5);
    st.fx.forEach(f => { f.t += dt; f.y -= dt * 40; }); st.fx = st.fx.filter(f => f.t < 0.9);
    if (st.dead) { st.dead -= dt; if (st.dead <= 0) respawn(); camera(dt); return; }
    if (bossScene(dt)) { camera(dt); return; }
    if (st.boss.phase === 'fight' && st.hp < (st.lastHp == null ? st.hp : st.lastHp)) st.bossHurt = true; st.lastHp = st.hp;
    if (st.learnT > 0) st.learnT -= dt; learnMoves(); updInterns(dt);

    if (st.superT >= 0) { const was = st.superT; st.superT += dt; if (was < 0.35 && st.superT >= 0.35) superImpact(); if (st.superT > 1.1) st.superT = -1; }

    st.eshots = st.eshots.filter(sh => {
      sh.t += dt; sh.x += sh.vx * dt; if (sh.t > 1.6) return false;
      if (!st.dead && st.inv <= 0 && Math.abs(sh.x - st.x) < 30 && Math.abs(sh.z - st.z) < 30 && !(st.y > 40) && !st.ducking && !st.hidden) {
        st.hp -= 9 * dmgK; st.inv = 0.4; pop(st.x, GROUND - 170, 'OOF!', '#ff6a4d', 22); return false; }
      return true;
    });
    st.shots = st.shots.filter(sh => {
      sh.t += dt; sh.x += sh.vx * dt; if (sh.t > 1.2) return false;
      const g = st.guards.find(g => active(g) && Math.abs(g.x - sh.x) < 40 && Math.abs(g.z - sh.z) < 40);
      if (g && (sh.kind === 'mtape' || sh.kind === 'cloth')) { const d = Math.sign(sh.vx);
        if (g.boss) { hitGuard(g, 0.5, d, true); pop(g.x, GROUND - 240, 'TOO BIG!', '#ff9f43', 22); return false; }
        if (sh.kind === 'mtape') { hitGuard(g, 0.5, d, true); if (g.hp > 0) { g.trip = 2.2; g.wind = 0; g.daze = 0; g.blind = 0; pop(g.x, GROUND - 150, 'TRIPPED!', '#ffd21f', 26); tip('tripped', 'He\'s down! Hit him now, it does <b>extra damage</b>'); } }
        else { alertGuard(g, true); g.blind = 4; g.bdir = d; g.wind = 0; g.trip = 0; pop(g.x, GROUND - 200, 'CAN\'T SEE!', '#ffd21f', 24); tip('blind', 'He can\'t see! Walk up and tap <b>ATTACK</b> to <b>grab and throw</b> him'); }
        return false; }
      if (g) { if (sh.tag) { hitGuard(g, WEAPON.tag.dmg, Math.sign(sh.vx), true); if (g.state === 'alert' || g.state === 'patrol' || g.state === 'sus') { g.hurt = g.boss ? 0.8 : 2.2; g.wind = 0; g.sp = null; g.stun = g.hurt; pop(g.x, GROUND - 200, 'TAGGED!', '#ffffff', 24); } } else hitGuard(g, WEAPON.spool.dmg, Math.sign(sh.vx), true); return false; }
      return true;
    });
    // Ethan
    st.spinCd = Math.max(0, (st.spinCd || 0) - dt); st.inv = Math.max(0, st.inv - dt); st.comboT = Math.max(0, st.comboT - dt); st.dodgeCd = Math.max(0, st.dodgeCd - dt);
    if (st.act) {
      st.actT += dt;
      const len = { lowpunch: 0.2, punch: 0.22, kick: 0.3, upper: 0.34, counter: 0.4, heave: 0.42, stomp: 0.34, roll: 0.4, swing: WEAPON[st.wtype].len, throw: 0.26, spin: 0.5, airkick: 0.4, grab: 0.45, tie: 0.6, hurt: 0.35 }[st.act];
      if ((st.act === 'punch' || st.act === 'lowpunch' || st.act === 'kick' || st.act === 'upper' || st.act === 'swing' || st.act === 'airkick') && !st.hit && st.actT > 0.08) {
        st.hit = true;
        const W = WEAPON[st.wtype], reach = { punch: 90, lowpunch: 85, kick: 110, upper: 95, swing: W.reach, airkick: 125 }[st.act], dmg = { punch: 1, lowpunch: 1, kick: 1.5, upper: 1.5, swing: W.dmg, airkick: 2 }[st.act];
        if (st.act === 'swing' && st.wtype === 'pipe') st.shake = 0.12;
        st.guards.forEach(g => { if (active(g) && !(st.time - (g.lastHit || -9) < 0.1) && lane(g, 44) && (g.x - st.x) * st.face > -20 && Math.abs(g.x - st.x) < reach) { g.lastHit = st.time; hitGuard(g, dmg, st.face, st.act === 'swing' || st.act === 'airkick' || st.act === 'lowpunch' || st.act === 'upper');
          if (st.act === 'upper' && g.hp > 0 && statusOk(g) && !g.dog) { g.ay = 1; g.avy = 560; g.vx = st.face * 120; g.wind = 0; pop(g.x, GROUND - 230, 'UPPERCUT!', '#ffd21f', 28); } } });
      }
      if (st.act === 'spin' && !st.hit && st.actT > 0.12) { st.hit = true; let n = 0; st.shake = 0.15;
        st.guards.forEach(g => { if (active(g) && lane(g, 60) && Math.abs(g.x - st.x) < 165) { const d = g.x >= st.x ? 1 : -1; n++; hitGuard(g, 1.5, d, true); if (g.hp > 0) { g.vx = d * 420; g.hurt = Math.max(g.hurt, 0.5); g.wind = 0; if (g.sp && !g.boss) g.sp = null; } } });
        if (n) pop(st.x, GROUND - 220, n > 1 ? 'SPIN x' + n + '!' : 'SPIN!', '#9fd0ff', 30); }
      if (st.actT >= len || (st.act === 'airkick' && st.grounded && st.actT > 0.15)) st.act = null;
    }
    if (st.buf > 0) { st.buf -= dt; if (!st.act && !st.dead && !st.done) attack(); } // a tap made during the last move fires now
    const prevX = st.x;
    st.x += st.vx * dt; st.vx *= Math.pow(0.02, dt);
    const top = propTop();
    if (st.y > top || st.vy > 0) {
      st.grounded = false;
      st.y += st.vy * dt; st.vy -= GRAV * dt;
      if (st.y <= top && st.vy <= 0) { // landing makes noise: nearby guards hear it and turn around
        st.y = top; st.vy = 0; st.grounded = true;
        st.guards.forEach(g => { if ((g.state === 'patrol' || g.state === 'sus') && Math.abs(g.x - st.x) < 280) {
          st.meter = Math.min(1, st.meter + 0.45); g.dir = st.x > g.x ? 1 : -1; g.pause = 0.6;
          if (g.state === 'patrol') { g.state = 'sus'; pop(g.x, GROUND - 200, '?', '#ffd21f', 34); }
          if (st.meter >= 1) alertGuard(g);
          tip('loud', 'Landing is loud! Guards hear you jump');
        } });
      }
    } else { st.y = top; st.grounded = true; }
    if (st.hidden) st.hp = Math.min(HP_MAX, st.hp + 30 * dt);
    const dir = (held.r ? 1 : 0) - (held.l ? 1 : 0);
    const fightMove = ['punch', 'kick', 'upper', 'lowpunch', 'throw', 'swing'].includes(st.act); // attacks don't freeze the joystick
    const canMove = !st.ducking && (!st.act || fightMove || st.act === 'airkick');
    const moveK = fightMove ? 0.45 : 1;
    const zdir = (held.d ? 1 : 0) - (held.u ? 1 : 0), prevZ = st.z;
    if (zdir && canMove) { if (st.hidden) hideOrDodge(); st.z += zdir * (st.sneak ? 60 : 120) * (held.mz || 1) * moveK * dt; st.walkDist = (st.walkDist || 0) + 120 * dt; }
    if (dir && canMove) {
      if (st.hidden) hideOrDodge();
      st.face = dir; st.x += dir * (st.sneak ? SNEAK : WALK) * (held.mx || 1) * moveK * dt; if (!st.sneak) st.walkDist = (st.walkDist || 0) + WALK * dt; st.step += dt * (st.sneak ? 5 : 9);
      st.mode = st.sneak ? 'sneak' : 'walk';
    } else if (zdir && canMove) st.mode = st.sneak ? 'sneak' : 'walk';
    else st.mode = st.hidden ? 'hide' : (fighting() ? 'fight' : st.sneak ? 'sneak' : 'idle');
    if (!st.grounded) st.mode = 'air';
    if (st.ducking) st.mode = 'duck';
    const part = st.x >= SEW_X ? 2 : st.x >= ROOM_X ? 3 : st.x >= DOCK_X ? 1 : 0; // 3 = the back room
    st.maxPart = Math.max(st.maxPart || 0, part === 3 ? 1 : part); st.maxX = Math.max(st.maxX || 0, st.x); track(false);
    if (part !== st.part) { st.part = part; root.querySelector('#tod-title').textContent = ['LEVEL 1 · THE ALLEY', 'LEVEL 1 · THE LOADING DOCK', 'LEVEL 1 · THE SEWING FLOOR', 'LEVEL 1 · THE BACK ROOM'][part] + (api.mode ? ' · ' + api.modeName.toUpperCase() : ''); if (part === 1) pop(st.x + 120, GROUND - 230, 'THE LOADING DOCK', '#ffffff', 30); else if (part === 2) pop(st.x + 120, GROUND - 230, 'VENEER HOUSE FACTORY', '#ffffff', 30); }
    st.z = Math.max(zMin(st.x), Math.min(zMax(st.x), st.z));
    if (st.z < FORK_Z) FORK.forEach(([a, b]) => {
      if (st.x <= a - 30 || st.x >= b + 30) return;
      if (prevX <= a - 30 || prevX >= b + 30) { st.x = prevX <= a - 30 ? a - 30 : b + 30; tip('fork', 'Forklift in the way. Push the joystick <b>down</b> to walk around it'); }
      else st.z = Math.max(prevZ, FORK_Z);
    });
    DOORS.forEach((x, i) => {
      if (st.doorT[i] != null && !st.doorOpen[i]) { st.doorT[i] += dt; if (st.doorT[i] > 0.7) { st.doorOpen[i] = true; if (i === 1) pop(x + 60, GROUND - 230, 'VENEER HOUSE FACTORY', '#ffffff', 26); } }
      if (st.x > x - DOOR_STOP - 30 && st.x < x + 150 && !st.dead) st.z += (DOOR_Z - st.z) * Math.min(1, dt * 8); // line up with the doorway
      if (st.doorOpen[i] && !st.doorPass[i] && st.x > x + 145) { st.doorPass[i] = true; st.doorC[i] = 0; } // walked through: it swings shut behind you
      if (st.doorC[i] != null) st.doorC[i] += dt;
      if (st.doorPass[i] && st.x < x + 105) st.x = x + 105; // no going back
      if (!st.doorOpen[i] && st.x > x - DOOR_STOP) { st.x = x - DOOR_STOP; tip('door' + i, i ? 'The door into the factory. Tap <b>OPEN</b> to go inside' : 'A door. Tap <b>OPEN</b> to go through'); }
    });
    // cover is solid: jump over it, or walk around it (▲ to go behind, ▼ in front in the dock)
    PROPS.forEach(p => {
      const half = img[p[2]].width / 4 - 10, h = img[p[2]].height / 2;
      if (Math.abs(st.z - p[1]) >= 12 || st.y > h - 24) return;
      if (Math.abs(st.x - p[0]) >= half + 18) return;
      if (Math.abs(prevX - p[0]) >= half + 18 || Math.abs(prevZ - p[1]) < 12) {
        st.x = p[0] + (prevX < p[0] ? -1 : 1) * (half + 18);
        if (dir) tip('prop', st.x < RAMP ? 'Blocked! Push the joystick <b>up</b> to jump on it' : 'Blocked! Walk <b>around</b> it');
      } else st.z = prevZ; // stepping up/down into it
    });
    if (st.hides > 0 && frontOfProp() && !behindProp()) tip('cover', 'Tap <b>HIDE</b> to duck behind the cover');
    if (st.x >= DOCK_X - 170) tip('lanes', 'Push the joystick <b>up and down</b> slowly to move around the floor. <b>Flick up</b> fast for a jump kick');
    if (!st.hidden && st.act !== 'roll') st.guards.forEach(g => { // you roll right past them
      if (!active(g) || g.trip > 0 || g.thrown || g.ay > 0 || Math.abs(st.x - g.x) >= 46 || !lane(g, 22)) return;
      const side = prevX - g.x >= 0 ? 1 : -1;
      st.x = g.x + side * 46;
      if (dir && !st.tips.solid) tip('solid', 'You can\'t get past him. <b>Take him down</b> or fight him');
    });
    st.x = Math.max(60, Math.min(LEVEL_W - 60, st.x));
    if (st.boss.phase === 'fight') st.x = Math.max(ARENA_L, Math.min(ARENA_R, st.x)); // no running away from the manager
    if (st.x > 330) st.miaT = Math.min(1, st.miaT + dt * 2);

    // pickups and checkpoints
    st.packs.forEach(k => { if (!k.got && st.hp < HP_MAX && Math.abs(k.x - st.x) < 40 && lane(k, 32)) { k.got = true; const add = Math.min(PACK_HP, HP_MAX - st.hp); st.hp += add; pop(k.x, GROUND - 100, `+${Math.round(add)} HEALTH`, '#ff6b6b', 22); tip('pack', 'Health packs refill your health. Grab them when you\'re hurt'); } });
    st.rolls.forEach((r, ri) => { if (!r.got && Math.abs(r.x - st.x) < 40 && lane(r, 32)) { r.got = true; st.got++; addPower(5); gotRoll(ri, r);
      if (st.hides < 1 && ++st.rollsToHide >= 3) { st.hides = 1; st.rollsToHide = 0; pop(st.x, GROUND - 230, 'HIDE READY', '#c8f031', 26); } } });
    CAMS.forEach((cxp, i) => { // security cameras
      const c = st.cams[i]; c.cd = Math.max(0, c.cd - dt);
      const spot = cxp + Math.sin(st.time * 0.9 + i * 1.7) * 180;
      if (!st.hidden && !st.dead && Math.abs(st.x - spot) < 55 && c.cd <= 0) {
        st.meter = Math.min(1, st.meter + dt * 1.4 * seeK);
        tip('cam', 'Security camera! Stay out of its <b>sweeping light</b>');
        if (st.meter >= 1) { c.cd = 6; pop(cxp, GROUND - 260, 'CAMERA! ALARM!', '#e0201b', 26); sfx('alarm'); st.guards.forEach(g => { if ((g.state === 'patrol' || g.state === 'sus' || (g.worker && g.state === 'sew')) && Math.abs(g.x - st.x) < 900) { if (g.worker) { g.state = 'look'; g.pt = 0; } else alertGuard(g, true); } }); st.spotted++; }
      }
    });
    SKETCHES.forEach(([kx, kz], i) => { if (!st.sketchesFound.includes(i) && Math.abs(kx - st.x) < 36 && Math.abs(kz - st.z) < 26) {
      st.sketchesFound = st.sketchesFound.concat(i); store.set('sketches', st.sketchesFound);
      pop(kx, GROUND - 130, `SKETCH ${st.sketchesFound.length}/${SKETCHES.length}`, '#ffffff', 24); sfx('heal');
      tip('sketch', st.sketchesFound.length === SKETCHES.length ? 'You found <b>all</b> of Ethan\'s stolen sketches! Beat the level to see what they show' : 'One of Ethan\'s <b>stolen sketches</b>! Find them all. They stay found even if you start over');
    } });
    st.bolts.forEach(b => { if (!b.got && Math.abs(b.x - st.x) < 40 && lane(b, 32)) { b.got = true; const W = WEAPON[b.w]; st.wtype = b.w; st.weapon = W.uses; pop(b.x, GROUND - 120, W.name + ' x' + W.uses, '#f4e3b0', 20); tip('w_' + b.w, W.tip); } });
    CHECKPOINTS.forEach((c, i) => { if (i > st.cp && st.x >= c) { st.cp = i; pop(c, GROUND - 210, 'CHECKPOINT', '#c8f031', 22); st.deaths = 0; saveRun(); } });

    // guards
    let seeing = false;
    spawnDogs(dt);
    st.guards.forEach(g => updGuard(g, dt, () => { seeing = true; }));
    updWaves(dt);
    if (st.guards.length > 14) st.guards = st.guards.filter(g => !(g.dog && g.state === 'gone'));
    if (st.guards.some(g => g.state === 'alert')) st.meter = 1;
    else { if (!seeing) st.meter = Math.max(0, st.meter - dt * 0.35); if (st.meter >= 1) st.meter = 0.99; }
    if (st.guards.some(g => active(g) && Math.abs(g.x - st.x) < 480)) tip('guard', 'Avoid the light. Get <b>behind</b> a guard and tap <b>ATTACK</b>');

    // buttons
    const near = !!spotAt(st.x), fight = fighting(), td = takedownTarget(), tie = tieTarget();
    const hideNow = canHide();
    btn.hide.classList.toggle('gone', !hideNow && !st.hidden);
   
    btn.hide.classList.toggle('ready', hideNow && !st.hidden);
    btn.hide.classList.toggle('on', st.hidden);
    const dr = nearDoor() >= 0, fr = freeTarget() >= 0;
    btn.atk.querySelector('span').textContent = fr ? 'FREE' : dr ? 'OPEN' : td ? 'TAKEDOWN' : tie ? 'TIE UP' : st.weapon ? (st.wtype === 'tag' ? 'SHOOT' : ['spool', 'mtape', 'cloth'].includes(st.wtype) ? 'THROW' : 'SWING') : moveName();
    btn.atk.classList.toggle('ready', !!(td || tie || dr));
    btn.super.classList.toggle('show', st.power >= 100 && st.superT < 0);
    const crowd = st.guards.filter(g => g.state === 'alert' && Math.abs(g.x - st.x) < 320).length;
    btn.spin.classList.toggle('show', crowd >= 1 && !(st.spinCd > 0) && has('spin'));
    if (crowd >= 2 && !(st.spinCd > 0) && has('spin')) tip('spin', 'Surrounded? Tap <b>SPIN</b> to knock back everyone around you');

    if (st.hp <= 0 && !st.dead) { st.dead = 1.6; st.act = null; st.hp = 0; pop(st.x, GROUND - 200, 'CAUGHT!', '#e0201b', 36); }
    camera(dt);
    if (st.x >= FINISH_X && !st.dead) finish();
  }

  function bossScene(dt) {
    const B = st.boss, g = st.guards.find(o => o.boss);
    if (B.phase === 'won') B.t += dt;
    if (B.phase === 'wait' && st.x >= BOSS_TRIG && !st.dead) { // walk in: the cutscene starts
      B.phase = 'intro'; B.t = 0; st.act = null; st.vx = 0; st.y = 0; st.vy = 0; st.grounded = true; st.ducking = false; st.hidden = false; st.face = 1; st.mode = 'idle';
      held.l = held.r = held.u = held.d = false; st.eshots = []; st.shots = [];
      st.guards.forEach(o => { if (!o.boss && active(o) && Math.abs(o.x - st.x) < 700) { o.state = 'gone'; } }); // the floor clears out for the boss
    }
    if (B.phase !== 'intro') return false;
    B.t += dt; st.t += 0; st.mode = 'idle';
    if (g) {
      if (B.t < 2.2) { g.dir = -1; if (B.t > 0.3) { g.say = 'Looking for these?'; g.sayT = 0.2; } }
      else if (B.t < 3.0) { g.sayT = 0; g.dir = 1; B.fold = (B.t - 2.2) / 0.8; } // hands the designs over
      else if (B.t < 4.4) { g.sayT = 0; g.dir = 1; B.fold = 1; B.mqx += 560 * dt; if (B.t - dt < 3.0) { pop(B.mqx, GROUND - 180, 'RUN!', '#ffd21f', 26); sfx('whoosh'); } }
      else { g.dir = -1; g.say = 'If you want the designs back,\nyou gotta go through me.'; g.sayT = 0.2; }
    }
    if (B.t >= 7.4) {
      B.phase = 'fight'; if (g) { g.state = 'alert'; g.cd = 0.8; g.specT = 4; g.sayT = 0; }
      pop(BOSS_X, GROUND - 260, 'BOSS FIGHT!', '#e0201b', 38); sfx('alarm');
      tip('boss', 'Boss fight! When he <b>charges</b>, step up or down. When he <b>slams the floor</b>, jump');
    }
    return true;
  }
  function bossAct(g, dt) { // returns true while a special move is running
    const dist = Math.abs(st.x - g.x), frac = g.hp / (BOSS_HP * (api.modeName === 'hard' ? 1.2 : 1));
    // calls for help at 60% and 30%
    if (g.sum < 1 && frac <= 0.6) { g.sum = 1; st.guards.push(newMinion(ARENA_L + 10, false), newMinion(ARENA_R - 10, false)); g.say = 'Get him!'; g.sayT = 1.8; pop(g.x, GROUND - 250, 'BACKUP!', '#e0201b', 28); sfx('alarm'); }
    if (g.sum < 2 && frac <= 0.3) { g.sum = 2; st.guards.push(newMinion(ARENA_L + 10, true), newMinion(ARENA_R - 10, false)); g.say = 'Somebody stop him!'; g.sayT = 1.8; pop(g.x, GROUND - 250, 'MORE BACKUP!', '#e0201b', 28); sfx('alarm'); }
    if (g.hurt) { g.sp = null; return false; }
    const sp = g.sp;
    if (!sp) {
      if (g.wind > 0) return false;
      g.specT -= dt * (frac < 0.5 ? 1.35 : 1);
      if (g.specT > 0) return false;
      g.specT = (4.5 + Math.random() * 2.5) * cdK;
      g.dir = st.x >= g.x ? 1 : -1;
      g.sp = { type: dist > 170 || Math.random() < 0.45 ? 'charge' : 'slam', t: 0, hit: false };
      if (g.sp.type === 'charge') pop(g.x, GROUND - 250, 'CHARGE!', '#ff9f43', 26); else pop(g.x, GROUND - 250, 'JUMP!', '#ff9f43', 26);
      sfx('growl'); return true;
    }
    sp.t += dt;
    const wu = 0.75 * windK;
    if (sp.type === 'charge') {
      if (sp.t < wu) return true; // winding up: step out of his lane!
      g.x += g.dir * 600 * dt; g.atkT = 0.2;
      if (!sp.hit && Math.abs(g.x - st.x) < 60 && lane(g, 30) && st.y < 60 && !st.inv && !st.dead && st.superT < 0) {
        sp.hit = true; st.hp -= 24 * dmgK; st.vx = g.dir * 460; st.act = 'hurt'; st.actT = 0; st.inv = 0.9; st.shake = 0.35; st.ducking = false;
        pop(st.x, GROUND - 170, 'SLAM!', '#ff6a4d', 30); sfx('hurt');
      }
      if (sp.t > wu + 1.1 || g.x <= ARENA_L || g.x >= ARENA_R) { g.sp = null; g.cd = 0.9; g.hurt = sp.hit ? 0 : 0.7; if (!sp.hit) pop(g.x, GROUND - 200, 'MISSED! HIT HIM!', '#c8f031', 22); }
      return true;
    }
    // ground slam: a shockwave rolls out both ways along the floor
    if (sp.t >= wu && !sp.hit) { sp.hit = true; st.waves.push({ x: g.x, d: 1, t: 0 }, { x: g.x, d: -1, t: 0 }); st.shake = 0.45; sfx('boom'); }
    if (sp.t > wu + 0.5) { g.sp = null; g.cd = 0.6; }
    return true;
  }
  function updWaves(dt) {
    st.waves = st.waves.filter(w => {
      w.t += dt; w.x += w.d * 400 * dt;
      if (!w.hit && Math.abs(w.x - st.x) < 30 && st.y < 22 && !st.inv && !st.dead && st.superT < 0) {
        w.hit = true; st.hp -= 17 * dmgK; st.vx = w.d * 300; st.act = 'hurt'; st.actT = 0; st.inv = 0.7; st.shake = 0.25; pop(st.x, GROUND - 160, 'SHOCKWAVE!', '#ff6a4d', 24);
      }
      return w.t < 2 && w.x > ARENA_L - 100 && w.x < ARENA_R + 100;
    });
  }
  function enemyStatus(g, dt) { // true while something has him helpless
    if (g.boss || g.state === 'gone' || g.state === 'tied') return false;
    if (g.ay > 0) { g.ay += g.avy * dt; g.avy -= 1900 * dt; g.x += g.vx * dt * 0.5; if (g.ay <= 0) { g.ay = 0; if (g.state === 'alert' && !g.thrown) { g.daze = 1.4; pop(g.x, GROUND - 190, 'DIZZY!', '#ffd21f', 22); tip('grab', 'He\'s dizzy! Tap <b>GRAB</b> next to him to throw him into the others'); } st.shake = Math.max(st.shake, 0.1); } if (!g.thrown) return true; }
    if (g.thrown) { const T = g.thrown; T.t += dt; g.x += T.vx * dt; g.dir = Math.sign(T.vx);
      st.guards.forEach(o => { if (o !== g && active(o) && !o.thrown && Math.abs(o.x - g.x) < 60 && Math.abs(o.z - g.z) < 50 && !(o.tHit === g)) { o.tHit = g; T.hits++; hitGuard(o, 2, Math.sign(T.vx), true); if (o.hp > 0 && !o.boss) { o.vx = Math.sign(T.vx) * 380; o.trip = 1.4; o.wind = 0; } pop(o.x, GROUND - 200, 'CRASH!', '#ff9f43', 28); st.shake = 0.25; } });
      if (T.t > 0.5 || g.x < 40 || g.x > LEVEL_W - 40) { g.thrown = null; g.ay = 0; g.hp -= 2.5 * heroK; if (T.hits > 1) pop(g.x, GROUND - 240, 'STRIKE x' + T.hits + '!', '#c8f031', 30); sfx('boom');
        if (g.hp <= 0) knockOut(g, Math.sign(T.vx), 200); else { g.trip = 1.6; } }
      return true; }
    if (g.state !== 'alert') return false;
    if (g.trip > 0) { g.trip -= dt; g.vx *= Math.pow(0.02, dt); g.x += g.vx * dt; if (g.trip <= 0) { g.cd = 0.6; g.daze = 0; } return true; }
    if (g.blind > 0) { g.blind -= dt; if (Math.random() < dt * 1.2) g.bdir = -(g.bdir || 1); g.dir = g.bdir || 1; g.x += g.dir * 55 * dt; g.atkT = 0; if (g.blind <= 0) { g.cd = 0.8; pop(g.x, GROUND - 200, 'HEY!', '#e0201b', 22); } return true; }
    if (g.daze > 0) { g.daze -= dt; g.vx *= Math.pow(0.02, dt); g.x += g.vx * dt; g.atkT = 0; return true; }
    return false;
  }
  function updGuard(g, dt, saw) {
    g.x += g.vx * dt; g.vx *= Math.pow(0.01, dt);
    if (g.sayT > 0) g.sayT -= dt;
    g.hurt = Math.max(0, g.hurt - dt); g.armor = Math.max(0, (g.armor || 0) - dt); g.heat = Math.max(0, (g.heat || 0) - dt * 0.8);
    if (g.state === 'tied' || g.state === 'gone') return;
    if (g.boss) { if (g.state !== 'alert') return; g.x = Math.max(ARENA_L, Math.min(ARENA_R, g.x)); if (bossAct(g, dt)) return; }
    if (g.minion) g.x = Math.max(ARENA_L - 40, Math.min(ARENA_R + 40, g.x));
    if (g.bum && g.state !== 'alert') return updBum(g, dt);
    if (g.dog && g.state !== 'alert') return updDog(g, dt);
    if (g.worker && g.state !== 'alert' && g.state !== 'ko') return updWorker(g, dt); // knocked out: wakes up unless you tie him up
    if (g.mq && g.state !== 'alert') return updMq(g, dt);
    if (enemyStatus(g, dt)) return;
    if (g.state === 'ko') {
      g.wake -= dt;
      if (g.wake <= 0) { g.state = 'alert'; g.hp = 4; g.cd = 1; pop(g.x, GROUND - (g.worker ? 170 : 200), g.worker ? 'YOU AGAIN?!' : 'GRRR!', '#e0201b', 26); }
      return;
    }
    const dx = st.x - g.x, dist = Math.abs(dx);
    const dz = st.z - g.z;
    if (g.state === 'alert' && g.thrower && !g.hurt) { g.dir = dx >= 0 ? 1 : -1; g.z += Math.sign(st.z - g.z) * Math.min(Math.abs(st.z - g.z), 80 * dt); if (dist > 900) g.state = 'back'; else throwerAct(g, dt, dist, dx); return; }
    if (g.state === 'alert') {
      g.dir = dx >= 0 ? 1 : -1;
      if (!g.hurt && g.wind <= 0) g.z += Math.sign(dz) * Math.min(Math.abs(dz), 170 * dt);
      g.atkT = Math.max(0, g.atkT - dt);
      if (g.hurt) return;
      g.cd = Math.max(0, g.cd - dt);
      if (g.wind > 0) {
        g.wind -= dt;
        if (g.wind <= 0) {
          g.atkT = g.dog ? 0.4 : 0.3; if (g.dog) g.vx = g.dir * 420;
          const reach = g.atk === 'swing' ? 115 : 95, dodged = !lane(g, 30) || (g.atk === 'punch' && st.ducking) || (!st.grounded && (g.atk === 'punch' ? st.y > 50 : st.y > 70));
          if (dist < reach && dodged) { pop(st.x, GROUND - 150, 'MISS', '#ffffff', 22); g.whiff++; }
          else if (dist < reach && !st.inv && !st.dead && st.superT < 0) {
            const big = g.atk === 'swing' || g.flurry === 0; // only the last punch of a burst (or a smash) knocks you back
            st.hp -= (g.dog ? 13 : g.atk === 'swing' ? 22 : 13) * dmgK * (g.boss ? 1.25 : 1); st.ducking = false; st.vx = big ? g.dir * 320 : g.dir * 60;
            st.act = 'hurt'; st.actT = big ? 0 : 0.2; st.hidden = false; st.inv = big ? 0.85 : 0.12; st.shake = big ? 0.25 : 0.12;
            pop(st.x, GROUND - 170, g.atk === 'swing' ? 'CRACK!' : 'OOF!', '#ff6a4d', 26);
          }
          // punches come in random bursts of 1-4 with tiny gaps, then an unpredictable pause
          if (g.atk === 'punch' && g.flurry > 0) { g.flurry--; g.cd = 0.18 + Math.random() * 0.12; }
          else g.cd = (0.4 + Math.random() * 0.55) * cdK;
        }
        return;
      }
      if (!g.boss) { // take turns: only a couple attack at once, the rest circle and wait
        const busy = st.guards.filter(o => o !== g && o.state === 'alert' && !o.thrower && (o.wind > 0 || o.atkT > 0) && Math.abs(o.x - st.x) < 260).length;
        if (busy >= (easy ? 1 : 2)) { if (dist < 160) g.x -= g.dir * 90 * dt; else if (dist > 230) g.x += g.dir * 120 * dt; g.cd = Math.max(g.cd, 0.3); return; }
      }
      if (dist > 70) g.x += g.dir * (g.dog ? (dist > 200 ? 330 : 240) : dist > 200 ? 225 : 170) * dt;
      else if (dist < 40) g.x -= g.dir * 90 * dt;
      const justClose = dist < 110 && (g.lastDist || 999) >= 110;
      g.lastDist = dist;
      if (justClose && g.cd > 0 && Math.random() < 0.45) g.cd = 0; // sometimes jabs the moment you step in
      if (dist < 110 && g.cd <= 0 && Math.abs(dz) < 30) {
        if (g.dog) { g.atk = 'punch'; g.flurry = 0; g.lunge = 1; }
        else if (g.mq) { g.atk = 'punch'; }
        else if (g.flurry > 0) g.atk = 'punch';
        else {
          g.atk = g.whiff >= 3 || (st.ducking && Math.random() < 0.45) || Math.random() < 0.22 ? 'swing' : 'punch';
          if (g.atk === 'punch') g.flurry = (Math.random() * 3) | 0; // 0-2 extra punches follow
        }
        if (g.atk === 'swing') g.whiff = 0;
        g.wind = (g.dog ? 0.32 + Math.random() * 0.22 : g.atk === 'swing' ? 0.6 : 0.14 + Math.random() * 0.16) * windK; // a short warning before each punch
      }
      if (g.dog && dist > 800) { g.state = 'flee'; }
      else if (g.bum && dist > 520) { g.state = 'retreat'; g.say = 'Yeah, keep running!'; g.sayT = 2; }
      else if (g.worker && dist > 900) { g.state = 'back'; }
      else if (g.mq && dist > 700) { g.state = 'still'; g.trig = 80 + Math.random() * 180; } // freezes again... wherever it is
      else if (dist > 1400) { g.state = 'patrol'; g.hp = Math.max(g.hp, 1); }
      return;
    }
    // patrol / suspicious
    if (g.pause > 0) { g.pause -= dt; if (g.pause <= 0) g.dir *= -1; }
    else {
      g.x += g.dir * (g.state === 'sus' ? 40 : 70) * dt;
      if ((g.x < g.a && g.dir < 0) || (g.x > g.b && g.dir > 0)) g.pause = 1.3;
      g.turnRoll -= dt;
      if (g.turnRoll <= 0) {
        g.turnRoll = 1.6 + Math.random() * 0.8;
        const close = Math.abs(st.x - g.x) < 320 && (st.x - g.x) * g.dir < 0 && !st.hidden; // you're behind him
        if (Math.random() < (close ? 0.4 : 0.3)) g.pause = close ? 0.45 : 0.9; // a pause ends with him turning around
      }
    }
    const inFront = dx * g.dir > 0, inBeam = inFront && dist < BEAM && Math.abs(dz) < coneZ(g, dist);
    let rate = 0;
    if (!st.hidden && st.superT < 0) {
      if (inBeam) rate = st.mode === 'walk' ? 1.85 : st.mode === 'air' ? 2.75 : st.mode === 'sneak' ? 0.6 : 1.0;
      // he hears footsteps close by, even behind him or off to the side of the floor
      else if (dist < 170 && Math.abs(dz) < (inDock(g) ? 130 : 40)) rate = st.mode === 'air' ? 1.2 : st.mode === 'walk' ? (dist < 90 ? 0.9 : 0.55) : 0;
      if (inBeam && dist < 70) rate = 3;
      rate *= seeK;
    }
    if (g.state === 'sus' && inDock(g)) g.z += Math.sign(dz) * Math.min(Math.abs(dz), 45 * dt); // a suspicious guard steps toward the noise
    if (rate) {
      saw(); st.meter = Math.min(1, st.meter + rate * dt);
      if (st.meter > 0.45 && g.state === 'patrol') { g.state = 'sus'; pop(g.x, GROUND - 200, '?', '#ffd21f', 34); if (!inFront) { g.dir *= -1; g.pause = 0; } }
      if (st.meter >= 1) alertGuard(g);
    } else if (g.state === 'sus' && st.meter < 0.2) g.state = 'patrol';
  }

  function throwerAct(g, dt, dist, dx) { // keeps its distance and throws spools
    const want = 260;
    if (dist < want - 40) g.x -= Math.sign(dx) * 150 * dt; else if (dist > want + 140) g.x += Math.sign(dx) * 150 * dt;
    g.cd -= dt;
    if (g.cd <= 0 && dist < 520) { g.cd = (1.6 + Math.random()) * cdK; g.atkT = 0.3; g.atk = 'punch';
      st.eshots.push({ x: g.x + g.dir * 30, y: GROUND - 120, z: g.z, vx: g.dir * 420, t: 0 }); sfx('whoosh'); }
    if (g.atkT > 0) g.atkT -= dt;
  }
  function updWorker(g, dt) {
    const dx = st.x - g.x, dist = Math.abs(dx), dz = Math.abs(st.z - g.z), front = dx * g.dir > 0;
    if (g.state === 'sew') {
      if (st.hidden || st.dead) return;
      const moving = st.mode === 'walk' || st.mode === 'air' || st.mode === 'fight';
      let see = dz < 75 && ((front && dist < 320 && moving) || (front && dist < 170) || (dist < 95 && moving));
      // a fight nearby gets their attention too
      if (!see && st.guards.some(o => o !== g && o.state === 'alert' && Math.abs(o.x - g.x) < 450 && Math.abs(st.x - g.x) < 520)) see = Math.random() < dt * 1.6;
      if (see) { g.state = 'look'; g.pt = 0; }
      return;
    }
    if (g.state === 'look') { // looks up from the machine...
      g.pt += dt; if (st.hidden) { g.state = 'sew'; return; }
      if (g.pt > 0.45) { g.state = 'point'; g.pt = 0; g.dir = st.x >= g.x ? 1 : -1; g.say = pick(WORK_SEE); g.sayT = 2.2; st.spotted++; st.meter = Math.min(1, st.meter + 0.3); }
      return;
    }
    if (g.state === 'point') { // ...recognizes Ethan, points and yells, then comes at him
      g.pt += dt; g.dir = st.x >= g.x ? 1 : -1;
      if (g.pt > 0.75) { g.state = 'alert'; g.cd = 0.4; g.hp = Math.max(g.hp, 1); tip('workers', 'The workers know who you are. <b>Sneak up behind</b> them while they sew, or fight'); }
      return;
    }
    if (g.state === 'sus' || g.state === 'back') { // lost you: goes back to the machine
      g.state = 'back'; g.dir = g.home >= g.x ? 1 : -1;
      g.x += g.dir * 120 * dt;
      if (Math.abs(g.x - g.home) < 8) { g.x = g.home; g.state = 'sew'; g.dir = GUARDS.find(o => o.worker && o.x === g.home)?.dir || -1; }
    }
  }
  function drawWorker(g, time) {
    const flip = g.dir > 0; // the worker art faces left
    if (g.state === 'gone') return;
    if (g.state === 'ko' || g.state === 'tied') {
      const im = img.w_stance, w = im.width / 2, h = im.height / 2, side = g.vx >= 0 ? 1 : -1;
      cx.save(); cx.translate(g.x, GROUND - w / 2 + 6); cx.rotate(side * Math.PI / 2); cx.drawImage(im, -w / 2, -h / 2, w, h); cx.restore();
      if (g.state === 'tied') { // wrapped up in red fabric
        cx.save(); cx.lineCap = 'round';
        for (const [u, t] of [[-0.3, 0.25], [-0.05, -0.2], [0.18, 0.3], [0.36, -0.15]]) {
          const bx = g.x + side * h * u, by = GROUND - w / 2 + 6;
          cx.strokeStyle = '#6a0f0d'; cx.lineWidth = 10; cx.beginPath(); cx.moveTo(bx - 5 + t * 10, by - w * 0.24); cx.lineTo(bx + 5 - t * 10, by + w * 0.26); cx.stroke();
          cx.strokeStyle = '#d12a24'; cx.lineWidth = 6; cx.beginPath(); cx.moveTo(bx - 5 + t * 10, by - w * 0.24); cx.lineTo(bx + 5 - t * 10, by + w * 0.26); cx.stroke();
        }
        cx.restore(); return;
      }
      if (g.wake < 2.5) label('!', g.x + side * h * 0.42, GROUND - w - 4, '#e0201b', 22); // about to wake up
      for (let i = 0; i < 3; i++) { const a = time * 3 + i * 2.1; label('\u2605', g.x + (g.vx >= 0 ? 1 : -1) * h * 0.42 + Math.cos(a) * 18, GROUND - w + 8 + Math.sin(a) * 6, '#ffd21f', 14); }
      return;
    }
    let im = img.w_stance, a = 1, y = 0;
    if (g.state === 'sew') im = img.w_sew;
    else if (g.state === 'look') { im = img.w_look; label('?', g.x, GROUND - 175, '#ffd21f', 26); }
    else if (g.state === 'point') im = img.w_point;
    else if (g.state === 'back') im = Math.floor(time * 4) % 2 ? img.w_stance : img.w_point;
    else if (g.state === 'alert') {
      if (g.atkT > 0) im = g.atk === 'swing' ? img.w_swing : img.w_whip;
      else if (g.wind > 0) im = g.atk === 'swing' ? img.w_swing : img.w_stance;
      else if (g.hurt) { im = img.w_stance; a = Math.floor(time * 30) % 2 ? 0.45 : 1; y = 4; }
    }
    // walking: 8-frame walk cycle (art faces right), stepped by distance so the feet don't slide
    const dd = Math.abs(st.x - g.x), walking = g.state === 'back' || (g.state === 'alert' && !g.hurt && !(g.atkT > 0) && !(g.wind > 0) && (g.thrower ? dd < 220 || dd > 400 : dd > 72));
    if (walking) { const f = ((Math.floor(g.x / 15) * g.dir) % 8 + 8) % 8; spr(img['w_walk' + f], g.x, g.dir < 0, { y: 7 }); }
    else if (g.state === 'alert' && g.hurt) { cx.save(); cx.translate(g.x, GROUND); cx.rotate((flip ? 1 : -1) * 0.12); cx.translate(-g.x, -GROUND); spr(im, g.x, flip, { a, y }); cx.restore(); }
    else spr(im, g.x, flip, { a, y });
    if (g.sayT > 0 && g.state !== 'sew') bubble(g.x, GROUND - 175, g.say);
    if (g.state === 'alert') {
      if (g.wind > 0) label('!', g.x, GROUND - 185, '#e0201b', 26);
      cx.fillStyle = '#0009'; cx.fillRect(g.x - 26, GROUND - 176, 52, 6);
      cx.fillStyle = '#e0201b'; cx.fillRect(g.x - 26, GROUND - 176, 52 * Math.max(0, g.hp) / 4, 6);
    }
  }
  function updMq(g, dt) {
    if (g.state === 'broken') return;
    if (g.state === 'sus' || g.state === 'back') { g.state = 'still'; g.trig = 80 + Math.random() * 180; return; } // lost you: freezes in place
    const dist = Math.abs(st.x - g.x), dz = Math.abs(st.z - g.z);
    if (g.state === 'still') {
      if (!g.alive || st.hidden || st.dead) return;
      if (dist < g.trig && dz < 95) { g.state = 'twitch'; g.pt = 0; g.dir = st.x >= g.x ? 1 : -1; pop(g.x, GROUND - 180, 'CREAK…', '#e8b36a', 20); }
      return;
    }
    if (g.state === 'twitch') { // jerks awake, then lunges with a punch right away
      g.pt += dt; g.dir = st.x >= g.x ? 1 : -1;
      if (g.pt > 0.65) { g.state = 'alert'; g.cd = 0.15; g.hp = Math.max(g.hp, 1); st.shake = 0.15; tip('mq', 'Some mannequins are <b>alive</b>. Watch them when you walk by'); }
    }
  }
  function drawMq(g, time) {
    const flip = g.dir < 0;
    if (g.state === 'gone') return;
    if (g.state === 'broken') {
      const im = img.q_twitch, w = im.width / 2, h = im.height / 2, f = g.fall || 1;
      cx.save(); cx.translate(g.x, GROUND - w / 2 + 4); cx.rotate(f * Math.PI / 2); cx.globalAlpha = 0.9; cx.drawImage(im, -w / 2, -h / 2, w, h); cx.restore();
      cx.fillStyle = '#b8864f'; [[-50, -6, 22, 7, 0.4], [30, -4, 16, 6, -0.7], [70, -8, 12, 5, 1.1], [-12, -3, 18, 6, 2]].forEach(([ox, oy, ww, hh, r]) => { cx.save(); cx.translate(g.x + ox * f, GROUND + oy); cx.rotate(r); cx.fillRect(-ww / 2, -hh / 2, ww, hh); cx.restore(); });
      return;
    }
    if (g.state === 'still') return spr(img.q_still, g.x, flip);
    if (g.state === 'twitch') { const sh = Math.sin(time * 60) * 3; return spr(Math.floor(time * 10) % 2 ? img.q_twitch : img.q_still, g.x + sh, flip); }
    let im = Math.floor(time * 2) % 2 ? img.q_stance : img.q_aggro, a = 1;
    if (g.atkT > 0) im = img.q_punch;
    else if (g.hurt) { im = img.q_brace; a = Math.floor(time * 30) % 2 ? 0.5 : 1; }
    else if (g.wind > 0) im = img.q_aggro;
    const walking = !g.hurt && !(g.atkT > 0) && !(g.wind > 0) && Math.abs(st.x - g.x) > 72; // stiff, creepy walk toward Ethan
    if (walking) spr(img['q_walk' + (((Math.floor(g.x / 15) * g.dir) % 8 + 8) % 8)], g.x, flip, { y: 7 });
    else spr(im, g.x, flip, { a });
    if (g.wind > 0) label('!', g.x, GROUND - 185, '#e0201b', 26);
    cx.fillStyle = '#0009'; cx.fillRect(g.x - 26, GROUND - 176, 52, 6);
    cx.fillStyle = '#e0201b'; cx.fillRect(g.x - 26, GROUND - 176, 52 * Math.max(0, g.hp) / 4, 6);
  }
  function spawnDogs(dt) {
    if (st.x < DOCK_X - 60 || st.x > ROOM_X - 220 || st.hidden || st.dead || st.done) return;
    st.dogT -= dt; if (st.dogT > 0) return;
    st.dogT = dogGap() * cdK;
    if (st.guards.filter(g => g.dog && g.state !== 'gone').length >= DOG_MAX) return;
    const doors = DOG_DOORS.filter(d => Math.abs(d - st.x) > 180 && Math.abs(d - st.x) < 720);
    if (!doors.length) return;
    const n = Math.random() < 0.4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const d = pick(doors), dog = Object.assign(newGuard({ a: 0, b: 0, x: d + i * 40, dir: st.x > d ? 1 : -1, z: 2 }), { dog: true, state: 'burst', pt: -i * 0.35, hp: 3 });
      st.guards.push(dog);
    }
    st.meter = Math.min(0.95, st.meter + 0.3); st.shake = 0.2;
    tip('dogs', 'Guard dogs! <b>Punch</b> them 3 times, or step <b>up or down</b> when they lunge');
  }
  function updDog(g, dt) {
    if (g.state === 'burst') { // barks at the door, then charges
      g.pt += dt; g.dir = st.x >= g.x ? 1 : -1;
      if (g.pt > 0 && !g.barked) { g.barked = 1; pop(g.x, GROUND - 120, 'WOOF! WOOF!', '#ff9f43', 26); }
      if (g.pt > 0.75) { g.state = 'alert'; g.cd = 0.5; }
      return;
    }
    if (g.state === 'flee' || g.state === 'sus' || g.state === 'patrol') { // runs off the way he came
      g.state = 'flee'; g.x += g.dir * 380 * dt; g.z = Math.max(0, g.z - 60 * dt);
      if (Math.abs(g.x - st.cam - 400) > 900) g.state = 'gone';
    }
  }
  function drawDog(g, time) {
    const flip = g.dir < 0;
    if (g.state === 'gone') return;
    if (g.state === 'burst') { if (g.pt >= 0) spr(img.d_bark, g.x, flip, { a: Math.min(1, g.pt * 6 + 0.2) }); return; }
    let im = img.d_ready, y = 0;
    const run = g.state === 'flee' || (g.state === 'alert' && Math.abs(g.x - st.x) > 90 && !g.wind && !g.hurt);
    if (g.state === 'alert' && g.atkT > 0) { im = img.d_pounce; y = -18; }
    else if (g.hurt) im = img.d_ready;
    else if (g.wind > 0) im = Math.floor(time * 8) % 2 ? img.d_bark : img.d_ready;
    else if (run) { im = Math.floor(time * 9) % 2 ? img.d_pounce : img.d_ready; y = im === img.d_pounce ? -10 : 0; }
    spr(im, g.x, flip, { y, a: g.hurt && Math.floor(time * 30) % 2 ? 0.5 : 1 });
    if (g.state === 'alert') {
      if (g.wind > 0) label('!', g.x, GROUND - 105, '#e0201b', 24);
      cx.fillStyle = '#0009'; cx.fillRect(g.x - 20, GROUND - 98, 40, 5);
      cx.fillStyle = '#e0201b'; cx.fillRect(g.x - 20, GROUND - 98, 40 * Math.max(0, g.hp) / 3, 5);
    }
  }
  function updBum(g, dt) {
    const dx0 = DUMPS[g.at];
    if (g.state === 'lurk') {
      if (dx0 == null || g.pops >= 5) { g.state = 'gone'; return; }
      const d = st.x - dx0;
      if (Math.abs(d) < 270 && !st.hidden && !st.dead) {
        if (g.wait < 0) g.wait = 0.1 + Math.random() * (g.pops ? 2.6 : 2); // you never know when
        g.wait -= dt;
        if (g.wait <= 0) { // POP!
          g.state = 'pop'; g.pt = 0; g.pops++; g.x = dx0; g.z = 3; g.dir = st.x >= dx0 ? 1 : -1; g.wait = -1;
          g.say = pick(BUM_LINES); g.sayT = 2.4; st.shake = 0.35; sfx('bang'); st.meter = Math.min(0.95, st.meter + 0.25);
          g.fight = Math.random() < 0.7; tip('bum', 'Watch out for the dumpsters. Somebody <b>lives</b> in there');
        }
      } else if (d > 270) { g.wait = -1; g.at = DUMPS.findIndex(x => x > st.x + 300); } // you got past: he moves to a dumpster up ahead
      return;
    }
    if (g.state === 'pop') {
      g.pt += dt;
      if (g.pt > 0.9) {
        if (g.fight) { g.state = 'alert'; g.x = dx0 + g.dir * 70; g.z = 8; g.hp = 5; g.cd = 0.7; g.flurry = 0; g.whiff = 0; g.say = g.sayT > 0.6 ? g.say : pick(BUM_FIGHT); g.sayT = Math.max(g.sayT, 1.2); }
        else { g.state = 'sink'; g.pt = 0; }
      }
      return;
    }
    if (g.state === 'retreat') { // runs back to his dumpster and climbs in
      g.dir = dx0 >= g.x ? 1 : -1;
      g.x += g.dir * 230 * dt;
      if (Math.abs(g.x - dx0) < 12) { g.x = dx0; g.state = 'sink'; g.pt = 0; g.z = 3; }
      return;
    }
    if (g.state === 'sink') {
      g.pt += dt;
      if (g.pt > 0.45) { g.state = 'lurk'; g.hp = 5; g.at = DUMPS.findIndex(x => x > st.x + 300); } // next time he's somewhere up ahead
    }
  }
  function drawBum(g, time) {
    const flip = g.dir < 0;
    if (g.state === 'pop' || g.state === 'sink') {
      const k = g.state === 'pop' ? Math.min(1, g.pt / 0.18) : 1 - Math.min(1, g.pt / 0.45);
      const im = img.b_pop, w = im.width / 2 * BUM_S, h = im.height / 2 * BUM_S, shake = g.state === 'pop' && g.pt < 0.5 ? Math.sin(time * 70) * 3 : 0;
      cx.save(); cx.beginPath(); cx.rect(g.x - w, GROUND - h - 40, w * 2, h + 40); cx.clip();
      cx.translate(g.x + shake, GROUND + (1 - k) * h * 0.62); if (flip) cx.scale(-1, 1); cx.drawImage(im, -w / 2, -h, w, h); cx.restore();
      if (g.sayT > 0) bubble(g.x + g.dir * 125, GROUND - h * k + 70, g.say);
      return;
    }
    let im = img.b_stance;
    if (g.state === 'alert') im = g.hurt ? img.b_stance2 : g.wind > 0 ? img.b_stance2 : g.atkT > 0 ? img.b_punch : (Math.floor(time * 2.5) % 2 ? img.b_stance : img.b_stance2);
    spr(im, g.x, flip);
    if (g.sayT > 0) bubble(g.x, GROUND - 205, g.say);
    if (g.state === 'alert') {
      if (g.wind > 0) label('!', g.x, GROUND - 200, '#e0201b', 26);
      cx.fillStyle = '#0009'; cx.fillRect(g.x - 26, GROUND - 192, 52, 6);
      cx.fillStyle = '#e0201b'; cx.fillRect(g.x - 26, GROUND - 192, 52 * Math.max(0, g.hp) / 5, 6);
    }
  }

  // ---------- doors: a thick riveted steel wall facing you, door set into it, lit brick passage behind ----------
  function drawDoor(D, di, front) {
    const X0 = D - 72, X1 = D + 72, TOP = 40, DL = D - 44, DR = D + 44, HD = 236, YT = GROUND - HD, KX = 0.78, KY = 0.34, ZS = 30;
    const poly = (pts, fill, stroke, lw) => { cx.beginPath(); pts.forEach(([x, y], i) => i ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.closePath(); if (fill) { cx.fillStyle = fill; cx.fill(); } if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = lw || 2; cx.stroke(); } };
    const rivet = (x, y) => { cx.fillStyle = '#a3abb3'; cx.beginPath(); cx.arc(x, y, 2.3, 0, 7); cx.fill(); cx.fillStyle = '#23272b'; cx.beginPath(); cx.arc(x + 0.8, y + 0.8, 1.1, 0, 7); cx.fill(); };
    const e = t => 1 - Math.pow(1 - t, 3);
    const op = st.doorT[di] != null ? Math.min(1, st.doorT[di] / 0.7) : 0, cl = st.doorC[di] != null ? Math.min(1, st.doorC[di] / 0.6) : 0;
    const amt = st.doorOpen[di] || op ? (st.doorPass[di] ? 1 - e(cl) : e(op)) : 0; // 0 shut ... 1 wide open
    if (!front) {
      // side face and top of the wall block (depth goes up and to the right)
      poly([[X1, TOP], [X1 + ZS * KX, TOP - ZS * KY], [X1 + ZS * KX, GROUND - ZS * KY], [X1, GROUND]], '#3d434a', '#111', 2);
      poly([[X0, TOP], [X1, TOP], [X1 + ZS * KX, TOP - ZS * KY], [X0 + ZS * KX, TOP - ZS * KY]], '#7b838b', '#111', 2);
      // the passage behind the doorway: warm light on brick
      const ig = cx.createLinearGradient(0, YT, 0, GROUND); ig.addColorStop(0, '#6b5238'); ig.addColorStop(1, '#a5845c');
      cx.fillStyle = amt > 0.01 ? ig : '#0a0b0d'; cx.fillRect(DL, YT, DR - DL, HD);
      if (amt > 0.01) {
        cx.strokeStyle = 'rgba(60,40,25,.45)'; cx.lineWidth = 1;
        for (let y = YT + 12, r = 0; y < GROUND; y += 12, r++) { cx.beginPath(); cx.moveTo(DL, y); cx.lineTo(DR, y); cx.stroke(); for (let x = DL + (r % 2 ? 12 : 0); x < DR; x += 24) { cx.beginPath(); cx.moveTo(x, y - 12); cx.lineTo(x, y); cx.stroke(); } }
        cx.save(); cx.globalAlpha = 0.28 * amt; const lg = cx.createLinearGradient(DL, 0, DR + 170, 0); lg.addColorStop(0, '#ffe2a8'); lg.addColorStop(1, 'rgba(255,226,168,0)');
        cx.fillStyle = lg; poly([[DL, GROUND], [DR, GROUND], [DR + 170, GROUND + 70], [DL - 10, GROUND + 70]]); cx.fill(); cx.restore(); // light spilling onto the floor
      }
      return;
    }
    // front face with the doorway cut out (drawn over Ethan)
    const fg = cx.createLinearGradient(X0, 0, X1, 0); fg.addColorStop(0, '#5a6168'); fg.addColorStop(0.5, '#6f777f'); fg.addColorStop(1, '#565d64');
    cx.fillStyle = fg; cx.fillRect(X0, TOP, DL - X0, GROUND - TOP); cx.fillRect(DR, TOP, X1 - DR, GROUND - TOP); cx.fillRect(DL, TOP, DR - DL, YT - TOP);
    cx.strokeStyle = '#111'; cx.lineWidth = 3; cx.strokeRect(X0, TOP, X1 - X0, GROUND - TOP);
    cx.strokeStyle = 'rgba(0,0,0,.35)'; cx.lineWidth = 1.5; for (const y of [TOP + 60, TOP + 170]) { cx.beginPath(); cx.moveTo(X0, y); cx.lineTo(X1, y); cx.stroke(); }
    for (let y = TOP + 16; y < GROUND - 6; y += 34) { rivet(X0 + 9, y); rivet(X1 - 9, y); }
    // inset door frame (thick, with its inner edge showing on the left)
    cx.strokeStyle = '#25292e'; cx.lineWidth = 8; cx.strokeRect(DL - 4, YT - 4, DR - DL + 8, HD + 4);
    poly([[DL, YT], [DL + 9, YT + 7], [DL + 9, GROUND], [DL, GROUND]], 'rgba(0,0,0,.45)');
    for (let y = YT + 24; y < GROUND - 10; y += 46) { rivet(DL - 12, y); rivet(DR + 12, y); }
    // the door: hinged on the right side of the doorway, swings out toward you
    const ang = amt * 2.8, H = DR, DW = DR - DL, fx = H - DW * Math.cos(ang), grow = 1 + 0.12 * Math.sin(ang);
    const q = [[H, YT], [fx, YT - HD * (grow - 1) * 0.55], [fx, GROUND + HD * (grow - 1) * 0.25], [H, GROUND]];
    const back = Math.cos(ang) < 0, dg = cx.createLinearGradient(Math.min(fx, H), 0, Math.max(fx, H), 0);
    dg.addColorStop(0, back ? '#7d858d' : '#6e767e'); dg.addColorStop(1, back ? '#5c636a' : '#4d545b');
    poly(q, dg, '#111', 3);
    const L2 = (u, v) => [H + (fx - H) * u, q[0][1] + (q[1][1] - q[0][1]) * u + (GROUND + (q[2][1] - GROUND) * u - (q[0][1] + (q[1][1] - q[0][1]) * u)) * v];
    if (Math.abs(fx - H) > 14) {
      poly([L2(0.14, 0.06), L2(0.86, 0.06), L2(0.86, 0.44), L2(0.14, 0.44)], null, 'rgba(20,22,26,.8)', 2);
      poly([L2(0.14, 0.52), L2(0.86, 0.52), L2(0.86, 0.94), L2(0.14, 0.94)], null, 'rgba(20,22,26,.8)', 2);
      const [hx, hy] = L2(0.86, 0.5); cx.fillStyle = '#c9a43a'; cx.fillRect(hx - 3, hy - 10, 6, 20); cx.fillRect(hx - (back ? 0 : 10), hy - 3, 10, 5); // brass handle
      if (!back && Math.abs(fx - H) > DW * 0.6) {
        const [sx, sy] = L2(0.5, 0.18), k = Math.abs(fx - H) / DW;
        cx.save(); cx.translate(sx, sy); cx.scale(k, 1);
        cx.fillStyle = '#0b0b0b'; cx.fillRect(-38, -13, 76, 26); cx.strokeStyle = '#c9a43a'; cx.lineWidth = 1.5; cx.strokeRect(-38, -13, 76, 26);
        cx.fillStyle = '#e8d9a8'; cx.font = '400 11px Anton, Impact, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText(DOOR_SIGN[di][0], 0, -5); cx.font = '400 7px Anton, Impact, sans-serif'; cx.fillText(DOOR_SIGN[di][1], 0, 7); cx.restore();
      }
    }
  }

  // ---------- drawing ----------
  function spr(im, x, flip, opt) {
    opt = opt || {};
    const sc = opt.s || 1, w = im.width / 2 * sc, h = im.height / 2 * sc;
    cx.save(); cx.globalAlpha = opt.a == null ? 1 : opt.a;
    cx.translate(x, GROUND + (opt.y || 0)); if (flip) cx.scale(-1, 1);
    cx.drawImage(im, -w / 2, -h, w, h);
    cx.restore();
  }
  function bubble(x, y, text) {
    cx.save(); cx.font = '600 15px Inter, system-ui, sans-serif';
    const lines = text.split('\n'), pad = 10, lh = 19;
    const w = Math.max(...lines.map(l => cx.measureText(l).width)) + pad * 2, h = lines.length * lh + pad * 2 - 4;
    const bx = Math.max(st.cam + 8, Math.min(st.cam + view().vw - w - 8, x - w / 2)), by = y - h;
    cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 2;
    cx.beginPath(); if (cx.roundRect) cx.roundRect(bx, by, w, h, 12); else cx.rect(bx, by, w, h); cx.fill(); cx.stroke();
    cx.beginPath(); cx.moveTo(x - 6, by + h - 1); cx.lineTo(x + 2, by + h + 12); cx.lineTo(x + 10, by + h - 1); cx.fill();
    cx.fillStyle = '#111'; cx.textBaseline = 'top'; lines.forEach((l, i) => cx.fillText(l, bx + pad, by + pad + i * lh));
    cx.restore();
  }
  function at(z, x, fn) { const k = 1 + z * ZK; cx.save(); cx.translate(x, GROUND + z); cx.scale(k, k); cx.translate(-x, -GROUND); fn(); cx.restore(); }
  function beam(g, time) {
    if (g.worker || g.mq || !(g.state === 'patrol' || g.state === 'sus')) return;
    at(g.z, g.x, () => beamAt(g, time));
  }
  function beamAt(g, time) {
    const hx = g.x + g.dir * 34, hy = GROUND - 92, ex = g.x + g.dir * BEAM;
    const flick = g.state === 'sus' ? 0.75 + Math.sin(time * 30) * 0.1 : 1;
    const gr = cx.createLinearGradient(hx, 0, ex, 0);
    gr.addColorStop(0, `rgba(255,240,170,${0.42 * flick})`); gr.addColorStop(1, 'rgba(255,240,170,0.04)');
    cx.fillStyle = gr; cx.beginPath(); cx.moveTo(hx, hy - 4); cx.lineTo(ex, GROUND - 60); cx.lineTo(ex, GROUND + 8); cx.lineTo(hx, hy + 4); cx.closePath(); cx.fill();
    cx.fillStyle = `rgba(255,240,170,${0.16 * flick})`; cx.beginPath(); cx.ellipse(g.x + g.dir * (BEAM - 60), GROUND + 2, 70, 9, 0, 0, Math.PI * 2); cx.fill();
    if (inDock(g)) { // floor fan: shows how far up and down the floor he can see
      const fz = coneZ(g, BEAM), fg = cx.createLinearGradient(hx, 0, ex, 0);
      fg.addColorStop(0, `rgba(255,240,170,${0.26 * flick})`); fg.addColorStop(1, "rgba(255,240,170,0.05)");
      cx.fillStyle = fg; cx.beginPath(); cx.moveTo(g.x + g.dir * 20, GROUND - 6); cx.lineTo(ex, GROUND - fz); cx.lineTo(ex, GROUND + fz); cx.lineTo(g.x + g.dir * 20, GROUND + 6); cx.closePath(); cx.fill();
    }
  }
  function label(text, x, y, color, size) {
    cx.save(); cx.font = `400 ${size}px Anton, Impact, sans-serif`; cx.textAlign = 'center'; cx.fillStyle = color; cx.fillText(text, x, y); cx.restore();
  }
  function drawFolder(x, y) { cx.save(); cx.fillStyle = '#d8b56a'; cx.strokeStyle = '#3a2a12'; cx.lineWidth = 2; cx.fillRect(x - 15, y - 11, 30, 22); cx.strokeRect(x - 15, y - 11, 30, 22);
    cx.fillStyle = '#f4efe2'; cx.fillRect(x - 11, y - 15, 22, 5); cx.restore(); }
  function drawBoss(g, time) { // the Veneer House manager (Jay's art, Dec 15)
    const flip = g.dir < 0, B = st.boss, wu = 0.75 * windK;
    const moved = Math.abs(g.x - (g.lx == null ? g.x : g.lx)) > 0.4; g.lx = g.x;
    if (g.state === 'beaten') { spr(img.k_ko, g.x, flip, { y: 4 }); if (g.sayT > 0) bubble(g.x, GROUND - 120, g.say); return; }
    let im = img.k_fists;
    if (g.state === 'wait' || (B.phase === 'intro' && B.t < 2.2)) im = img.k_folder;
    else if (B.phase === 'intro') im = B.t < 3.0 ? img.k_stand : B.t < 4.4 ? img.k_point : img.k_fists;
    else if (g.hurt) im = img.k_hurt;
    else if (g.sp) im = g.sp.type === 'slam' ? (g.sp.t < wu ? img.k_stand : img.k_slam) : (g.sp.t < wu ? img.k_point : img.k_charge);
    else if (g.atkT > 0) im = img.k_swing;
    else if (g.wind > 0) im = img.k_stand;
    else if (moved) im = img['k_walk' + (((Math.floor(g.x / 24) * g.dir) % 8 + 8) % 8)];
    if (g.sp && g.sp.t < wu) { cx.save(); cx.globalAlpha = 0.35 + Math.sin(time * 30) * 0.25; cx.fillStyle = '#e0201b'; cx.beginPath(); cx.ellipse(g.x, GROUND + 4, 80, 13, 0, 0, 7); cx.fill(); cx.restore();
      label('!!', g.x, GROUND - 250, '#e0201b', 32); }
    if (g.sp && g.sp.type === 'charge' && g.sp.t >= wu) { cx.save(); cx.strokeStyle = '#ffffff88'; cx.lineWidth = 4; for (let i = 0; i < 4; i++) { const yy = GROUND - 40 - i * 40; cx.beginPath(); cx.moveTo(g.x - g.dir * 80, yy); cx.lineTo(g.x - g.dir * (150 + i * 15), yy); cx.stroke(); } cx.restore(); }
    spr(im, g.x, flip);
    if (B.phase === 'intro' && B.t >= 2.2 && B.fold < 1) { // the designs go from his hand to the mannequin
      const f = B.fold, hx = g.x + 50, mx = B.mqx - 30; drawFolder(hx + (mx - hx) * f, GROUND - 125 - Math.sin(f * Math.PI) * 30); }
    if (!(g.sayT > 0) && g.state === 'wait') label('MANAGER', g.x, GROUND - 236, '#ffffff', 16);
    if (g.sayT > 0) bubble(g.x, GROUND - 236, g.say);
  }
  function drawGuard(g, time) {
    if (g.boss) return drawBoss(g, time);
    const lie = g.trip > 0 && g.state === 'alert', air = g.ay > 0 || g.thrown, hy = g.dog ? 95 : 185;
    if (!lie && !air) { drawGuardBase(g, time); }
    else { cx.save(); cx.translate(g.x, GROUND - (g.ay || 0));
      if (g.thrown) cx.rotate(g.thrown.t * 14 * Math.sign(g.thrown.vx)); else if (lie) { cx.translate(0, -18); cx.rotate(-(g.dir || 1) * 1.45); } else cx.rotate(-(g.dir || 1) * 0.35);
      cx.translate(-g.x, -GROUND); drawGuardBase(g, time); cx.restore(); }
    if (g.state !== 'alert') return;
    if (g.blind > 0) { cx.save(); cx.translate(g.x, GROUND - hy + 10 + Math.sin(time * 9) * 2); cx.fillStyle = '#c8202a'; cx.strokeStyle = '#5a0c10'; cx.lineWidth = 2;
      cx.beginPath(); cx.moveTo(-34, -22); cx.quadraticCurveTo(0, -42, 34, -22); cx.lineTo(30, 30); cx.quadraticCurveTo(0, 22 + Math.sin(time * 12) * 6, -30, 32); cx.closePath(); cx.fill(); cx.stroke(); cx.restore(); }
    if (g.daze > 0 || lie) for (let i = 0; i < 3; i++) { const an = time * 5 + i * 2.1; label('★', g.x + Math.cos(an) * 26 + (lie ? -(g.dir || 1) * 70 : 0), GROUND - (lie ? 40 : hy + 8) + Math.sin(an) * 7, '#ffd21f', 16); }
    if (g.wind > 0 && g.wind < 0.34 && !g.thrower && !g.sp && Math.abs(g.x - st.x) < 160) label('COUNTER!', g.x, GROUND - hy - 50, '#ffd21f', 16);
  }
  function drawGuardBase(g, time) {
    if (g.bum) { if (g.state !== 'lurk' && g.state !== 'gone') drawBum(g, time); return; }
    if (g.dog) return drawDog(g, time);
    if (g.worker) return drawWorker(g, time);
    if (g.mq) return drawMq(g, time);
    const flip = g.dir < 0;
    if (g.sayT > 0 && active(g)) bubble(g.x, GROUND - 215, g.say);
    if (g.state === 'gone') return;
    if (g.state === 'tied') return spr(img.gf_tied, g.x, flip, { y: 4 });
    if (g.state === 'ko') { spr(img.gf_ko, g.x, flip, { y: 6 }); if (g.wake < 3) label('waking up…', g.x, GROUND - 70, '#ffd21f', 14); return; }
    let im = img.g_walk, y = 0;
    if (g.hurt) im = img.gf_hurt;
    else if (g.state === 'alert') im = g.wind > 0 ? (g.atk === 'swing' ? img.gf_swing : img.gf_stance) : g.atkT > 0 ? (g.atk === 'swing' ? img.gf_swing : img.gf_punch) : img.gf_stance;
    else if (g.state === 'sus' || g.pause > 0) im = img.g_sus;
    else if (Math.floor(time * 3.2 + g.home) % 2) im = img.g_sus;
    spr(im, g.x, flip, { y });
    if (g.state === 'alert' && !(g.ay > 0 || g.thrown || g.trip > 0)) { // no floating health bar while he's flying or on the floor
      if (g.wind > 0) label('!', g.x, GROUND - 212, '#e0201b', 26);
      cx.fillStyle = '#0009'; cx.fillRect(g.x - 26, GROUND - 205, 52, 6);
      cx.fillStyle = '#e0201b'; cx.fillRect(g.x - 26, GROUND - 205, 52 * Math.max(0, g.hp) / 6, 6);
    }
  }
  function drawEthan(time) {
    if (st.y > 0) { cx.save(); cx.translate(0, -st.y); drawEthanAt(time); cx.restore(); } else drawEthanAt(time);
  }
  function drawEthanAt(time) {
    const flip = st.face < 0;
    if (st.dead) return spr(img.f_down, st.x, flip, { y: 4 });
    const a = st.inv > 0 && st.act !== 'duck' && Math.floor(time * 20) % 2 === 0 ? 0.5 : 1;
    if (st.act === 'lowpunch') { cx.save(); cx.translate(st.x, GROUND); cx.scale(1, 0.72); cx.translate(-st.x, -GROUND); spr(img.f_punch, st.x, flip, { a }); cx.restore(); return; }
    if (st.act === 'spin') { // spins around with a kick, a blue swoosh around him
      const k = st.actT / 0.5; cx.save(); cx.globalAlpha = 0.6 * (1 - k); cx.strokeStyle = '#9fd0ff'; cx.lineWidth = 8; cx.beginPath(); cx.ellipse(st.x, GROUND - 70, 60 + k * 110, 22 + k * 30, 0, 0, Math.PI * 2); cx.stroke(); cx.restore();
      return spr(img.f_kick, st.x, Math.floor(st.actT / 0.08) % 2 ? !flip : flip, { a }); }
    if (st.act === 'roll') { const k = st.actT / 0.4; cx.save(); cx.translate(st.x, GROUND - 46); cx.rotate(st.face * k * Math.PI * 2); cx.translate(-st.x, -(GROUND - 46)); spr(img.e_roll, st.x, flip, { a: 1 }); cx.restore(); return; }
    if (st.act === 'upper' && !img.e_upper) { cx.save(); cx.translate(st.x, GROUND); cx.rotate(-st.face * 0.28); cx.scale(1, 1.08); cx.translate(-st.x, -GROUND); spr(img.f_punch, st.x, flip, { a }); cx.restore(); return; }
    if (st.act === 'stomp' && !img.e_stomp) { cx.save(); cx.translate(st.x, GROUND); cx.scale(1, 0.86); cx.translate(-st.x, -GROUND); spr(img.f_kick, st.x, flip, { a }); cx.restore(); return; }
    if (st.act === 'counter' && st.actT < 0.12) { cx.save(); cx.globalAlpha = 0.5 * (1 - st.actT / 0.12); cx.fillStyle = '#ffd21f'; cx.beginPath(); cx.arc(st.x + st.face * 50, GROUND - 130, 70, 0, 7); cx.fill(); cx.restore(); }
    const A = { upper: img.e_upper, stomp: img.e_stomp, counter: img.e_counter || img.f_punch, heave: img.e_throw || img.f_grab, punch: img.f_punch, throw: img.e_toss, kick: img.f_kick, airkick: img.f_kick, swing: st.wtype === 'whip' ? img.f_punch : img.f_swing, grab: img.f_grab, tie: img.f_grab, hurt: img.f_hurt }[st.act];
    if (st.act === 'swing' && st.wtype === 'whip') { // the tape lashes out
      const k = Math.min(1, st.actT / 0.14), len = 190 * k, y0 = GROUND - 128;
      cx.save(); cx.strokeStyle = '#e8c33a'; cx.lineWidth = 4; cx.beginPath(); cx.moveTo(st.x + st.face * 30, y0);
      cx.quadraticCurveTo(st.x + st.face * (30 + len * 0.5), y0 - 26 * Math.sin(st.actT * 30), st.x + st.face * (30 + len), y0 + 6); cx.stroke(); cx.restore();
    }
    if (A) return spr(A, st.x, flip, { a });
    if (st.mode === 'duck') return spr(img.f_duck, st.x, flip, { a });
    if (st.mode === 'air') return spr(img.e_sneak, st.x, flip, { a });
    if (st.mode === 'hide') return spr(img.e_hide_dark, st.x, flip, { a: 0.92 });
    if (st.mode === 'walk') { // 12-frame walk cycle, one full stride per ~264 world units so the feet don't slide
      const im = img.e_walkcycle, n = 12, fw = im.width / n, f = Math.floor((st.walkDist || 0) / 22) % n;
      cx.save(); cx.globalAlpha = a; cx.translate(st.x, GROUND); if (flip) cx.scale(-1, 1);
      cx.drawImage(im, f * fw, 0, fw, im.height, -fw / 4, -im.height / 2, fw / 2, im.height / 2); cx.restore(); return;
    }
    if (st.mode === 'sneak') return spr(img.e_sneak, st.x, flip, { a });
    if (st.mode === 'fight') return spr(img.f_stance, st.x, flip, { a, y: Math.sin(time * 5) * 1.5 });
    spr(img.e_stand, st.x, flip, { a, y: Math.sin(time * 2) * 0.8 });
  }
  function drawSpool(x, y, r) {
    cx.save(); cx.translate(x, y); cx.rotate(r || 0);
    cx.fillStyle = '#8a5a2b'; cx.fillRect(-9, -13, 18, 4); cx.fillRect(-9, 9, 18, 4);
    cx.fillStyle = '#d12a24'; cx.fillRect(-7, -9, 14, 18); cx.strokeStyle = '#2b1a12'; cx.lineWidth = 2; cx.strokeRect(-9, -13, 18, 26);
    cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 1; for (let i = -6; i < 9; i += 4) { cx.beginPath(); cx.moveTo(-7, i); cx.lineTo(7, i + 2); cx.stroke(); }
    cx.restore();
  }
  function drawMTape(x, y, r) { // a yellow measuring tape case with the tape whipping out behind
    cx.save(); cx.translate(x, y); cx.rotate(r || 0); cx.fillStyle = '#ffd21f'; cx.strokeStyle = '#111'; cx.lineWidth = 2; cx.beginPath(); cx.arc(0, 0, 12, 0, 7); cx.fill(); cx.stroke();
    cx.fillStyle = '#111'; cx.beginPath(); cx.arc(0, 0, 4, 0, 7); cx.fill(); cx.strokeStyle = '#f4e3b0'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(12, 0); cx.quadraticCurveTo(30, 14, 44, 2); cx.stroke(); cx.restore();
  }
  function drawCloth(x, y, t, d) { // a sheet of red fabric flapping through the air
    cx.save(); cx.translate(x, y); cx.fillStyle = '#c8202a'; cx.strokeStyle = '#5a0c10'; cx.lineWidth = 2; const w = Math.sin(t * 22) * 8;
    cx.beginPath(); cx.moveTo(-26 * d, -14); cx.quadraticCurveTo(0, -24 + w, 26 * d, -10); cx.lineTo(22 * d, 16); cx.quadraticCurveTo(0, 6 - w, -24 * d, 18); cx.closePath(); cx.fill(); cx.stroke(); cx.restore();
  }
  function drawTag(x, y, r) { // a little white price tag on a plastic string
    cx.save(); cx.translate(x, y); cx.rotate(r || 0); cx.fillStyle = '#ffffff'; cx.strokeStyle = '#111'; cx.lineWidth = 1.5;
    cx.beginPath(); cx.moveTo(-10, -6); cx.lineTo(6, -6); cx.lineTo(12, 0); cx.lineTo(6, 6); cx.lineTo(-10, 6); cx.closePath(); cx.fill(); cx.stroke();
    cx.fillStyle = '#e0201b'; cx.fillRect(-7, -2, 9, 4); cx.strokeStyle = '#c8f031'; cx.beginPath(); cx.moveTo(-10, 0); cx.lineTo(-18, 3); cx.stroke(); cx.restore();
  }
  function drawPickup(w, x, time) { // weapons lying on the floor, glowing a little
    const y = GROUND - 16 + Math.sin(time * 3 + x) * 3;
    cx.save(); cx.shadowColor = '#f4e3b0'; cx.shadowBlur = 14;
    if (w === 'spool') { drawSpool(x - 14, y - 2, 0); drawSpool(x + 8, y - 4, 0.3); }
    else if (w === 'whip') { cx.strokeStyle = '#e8c33a'; cx.lineWidth = 6; cx.beginPath(); cx.arc(x, y - 6, 14, 0, Math.PI * 1.8); cx.stroke(); cx.strokeStyle = '#2b2116'; cx.lineWidth = 1.5; for (let a = 0; a < 5.6; a += 0.5) { cx.beginPath(); cx.moveTo(x + Math.cos(a) * 11, y - 6 + Math.sin(a) * 11); cx.lineTo(x + Math.cos(a) * 17, y - 6 + Math.sin(a) * 17); cx.stroke(); } cx.fillStyle = '#e8c33a'; cx.fillRect(x + 10, y - 2, 22, 6); }
    else if (w === 'pipe') { cx.translate(x, y); cx.rotate(-0.15); const g2 = cx.createLinearGradient(0, -6, 0, 6); g2.addColorStop(0, '#9aa2aa'); g2.addColorStop(1, '#4a5057'); cx.fillStyle = g2; cx.fillRect(-36, -6, 72, 12); cx.strokeStyle = '#1b1d20'; cx.lineWidth = 2; cx.strokeRect(-36, -6, 72, 12); cx.fillStyle = '#5a6168'; cx.fillRect(-40, -8, 8, 16); }
    else if (w === 'mtape') { cx.translate(x, y - 8); drawMTape(0, 0, 0); }
    else if (w === 'cloth') { cx.translate(x, y - 4); cx.fillStyle = '#c8202a'; cx.strokeStyle = '#5a0c10'; cx.lineWidth = 2; for (let i = 0; i < 3; i++) { cx.fillRect(-22, -6 - i * 7, 44, 7); cx.strokeRect(-22, -6 - i * 7, 44, 7); } }
    else if (w === 'tag') { cx.translate(x, y); cx.fillStyle = '#e8e8e8'; cx.strokeStyle = '#1b1d20'; cx.lineWidth = 2; cx.beginPath(); if (cx.roundRect) cx.roundRect(-22, -16, 40, 16, 5); else cx.rect(-22, -16, 40, 16); cx.fill(); cx.stroke();
      cx.fillStyle = '#e0201b'; cx.fillRect(-14, 0, 10, 16); cx.strokeRect(-14, 0, 10, 16); cx.fillStyle = '#ff8a1f'; cx.fillRect(-2, 0, 6, 9); cx.fillStyle = '#555'; cx.fillRect(18, -12, 8, 6); drawTag(30, -9, 0); }
    else if (w === 'arm') { cx.translate(x, y); cx.rotate(-0.2); cx.fillStyle = '#c99556'; cx.strokeStyle = '#2b1a12'; cx.lineWidth = 2; cx.beginPath(); if (cx.roundRect) cx.roundRect(-34, -6, 44, 12, 6); else cx.rect(-34, -6, 44, 12); cx.fill(); cx.stroke(); cx.beginPath(); cx.arc(14, 0, 7, 0, 7); cx.fillStyle = '#555'; cx.fill(); cx.stroke(); cx.fillStyle = '#c99556'; cx.beginPath(); cx.ellipse(28, 0, 9, 7, 0, 0, 7); cx.fill(); cx.stroke(); }
    cx.restore();
  }
  function drawBolt(x, time) {
    cx.save(); cx.translate(x, GROUND - 14 + Math.sin(time * 3) * 3); cx.rotate(-0.25);
    cx.fillStyle = '#e6d3a3'; cx.strokeStyle = '#2b2116'; cx.lineWidth = 2.5;
    cx.beginPath(); if (cx.roundRect) cx.roundRect(-34, -9, 68, 18, 9); else cx.rect(-34, -9, 68, 18); cx.fill(); cx.stroke();
    cx.beginPath(); cx.ellipse(34, 0, 5, 9, 0, 0, Math.PI * 2); cx.fillStyle = '#cdb882'; cx.fill(); cx.stroke();
    cx.restore();
  }
  function bar(x, y, w, v, color) { cx.fillStyle = '#ffffff22'; cx.fillRect(x, y, w, 10); cx.fillStyle = color; cx.fillRect(x, y, w * Math.max(0, Math.min(1, v)), 10); }
  function hud(v) {
    const top = v.hudTop, x0 = H > W ? 16 : 64;
    cx.save(); cx.font = '400 13px Anton, Impact, sans-serif'; cx.textBaseline = 'middle'; cx.fillStyle = '#fff';
    cx.fillText('HEALTH', x0, top + 6); bar(x0 + 58, top + 1, 104, st.hp / HP_MAX, st.hp > 35 ? '#c8f031' : '#e0201b');
    cx.fillStyle = '#fff'; cx.fillText('SUPER', x0, top + 24); bar(x0 + 58, top + 19, 104, st.power / 100, st.power >= 100 ? '#ffffff' : '#9aa3ad');
    if (st.weapon) { cx.fillStyle = '#f4e3b0'; cx.fillText(`${({ bat: 'BAT', whip: 'WHIP', pipe: 'PIPE', arm: 'ARM', spool: 'SPOOL', tag: 'TAGS', mtape: 'TAPE', cloth: 'FABRIC' })[st.wtype]} x${st.weapon}`, x0, top + 44); } // what you're holding always shows
    const mw = 104, mx = W - 16 - mw;
    cx.textAlign = 'right'; cx.fillStyle = '#fff'; cx.fillText(st.meter >= 1 ? 'SPOTTED' : 'STEALTH', mx - 8, top + 6);
    bar(mx, top + 1, mw, st.meter, st.meter >= 1 ? '#e0201b' : st.meter > 0.45 ? '#ffd21f' : '#c8f031');
    const left = LIVES - (st.deaths || 0);
    cx.fillStyle = '#fff'; cx.fillText('LIVES', mx - 8, top + 24); cx.textAlign = 'left';
    for (let i = 0; i < LIVES; i++) { cx.fillStyle = i < left ? (left === 1 ? '#e0201b' : '#c8f031') : '#ffffff33'; cx.save(); cx.font = '18px sans-serif'; cx.fillText('\u2665', mx + i * 22, top + 25); cx.restore(); }
    cx.restore();
    const bg = st.boss.phase === 'fight' && st.guards.find(g => g.boss);
    if (bg && bg.state === 'alert') { const bw = Math.min(360, W - 160), bx = (W - bw) / 2, yy = v.barY - 72;
      cx.save(); cx.font = '400 15px Anton, Impact, sans-serif'; cx.textAlign = 'center'; cx.fillStyle = '#fff'; cx.fillText('VENEER HOUSE MANAGER', W / 2, yy - 8);
      cx.fillStyle = '#000a'; cx.fillRect(bx - 2, yy - 2, bw + 4, 14); cx.fillStyle = '#e0201b'; cx.fillRect(bx, yy, bw * Math.max(0, bg.hp / (BOSS_HP * (api.modeName === 'hard' ? 1.2 : 1))), 10); cx.restore(); }
    const span = FINISH_X - CHECKPOINTS[0], p = Math.min(1, (st.x - CHECKPOINTS[0]) / span), by = v.barY;
    cx.fillStyle = '#ffffff22'; cx.fillRect(20, by, W - 40, 4); cx.fillStyle = '#c8f031'; cx.fillRect(20, by, (W - 40) * p, 4);
    CHECKPOINTS.slice(1).forEach(c => { cx.fillStyle = '#fff'; cx.fillRect(20 + (W - 40) * (c - CHECKPOINTS[0]) / span - 1, by - 3, 3, 10); });
  }

  function draw(time) {
    const { s, oy, vw } = view();
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.fillStyle = '#050505'; cx.fillRect(0, 0, W, H);
    const sh = st.shake > 0 ? (Math.random() - 0.5) * 12 * st.shake / 0.3 : 0;
    cx.save(); cx.translate(sh, oy + sh * 0.5); cx.scale(s, s); cx.translate(-st.cam, 0);
    for (let t = 0; t < TILES; t++) {
      const x0 = t * TILE; if (x0 > st.cam + vw || x0 + TILE < st.cam) continue;
      cx.save();
      const bg = t < ALLEY_T ? img.alley : t < ALLEY_T + DOCK_T ? img.dock : t === ALLEY_T + DOCK_T ? img.room : img.sew;
      if (bg === img.sew || bg === img.room) cx.drawImage(bg, x0, 0, TILE, WH); // never mirrored: the signs would read backwards
      else if (t % 2) { cx.translate(x0 + TILE, 0); cx.scale(-1, 1); cx.drawImage(bg, 0, 0, TILE, WH); } else cx.drawImage(bg, x0, 0, TILE, WH);
      cx.restore();
    }
    { // dark passage between the alley and the loading dock so the change of scene doesn't cut hard
      const sg = cx.createLinearGradient(DOCK_X - 110, 0, DOCK_X + 110, 0);
      sg.addColorStop(0, 'rgba(5,5,8,0)'); sg.addColorStop(0.5, 'rgba(5,5,8,.92)'); sg.addColorStop(1, 'rgba(5,5,8,0)');
      cx.fillStyle = sg; cx.fillRect(DOCK_X - 110, 0, 220, WH);
      const s2 = cx.createLinearGradient(ROOM_X - 110, 0, ROOM_X + 110, 0); // doorway from the dock into the back room
      s2.addColorStop(0, 'rgba(5,5,8,0)'); s2.addColorStop(0.5, 'rgba(5,5,8,.92)'); s2.addColorStop(1, 'rgba(5,5,8,0)');
      cx.fillStyle = s2; cx.fillRect(ROOM_X - 110, 0, 220, WH);
      const s3 = cx.createLinearGradient(SEW_X - 60, 0, SEW_X + 140, 0); // thick wall between the back room and the factory
      s3.addColorStop(0, 'rgba(5,5,8,0)'); s3.addColorStop(0.35, 'rgba(5,5,8,.95)'); s3.addColorStop(0.6, 'rgba(5,5,8,.95)'); s3.addColorStop(1, 'rgba(5,5,8,0)');
      cx.fillStyle = s3; cx.fillRect(SEW_X - 60, 0, 200, WH);
      for (let t = ALLEY_T + DOCK_T + 2; t < TILES; t++) { // brick pillar between repeats of the factory wall
        const px = t * TILE, pg = cx.createLinearGradient(px - 40, 0, px + 40, 0);
        pg.addColorStop(0, 'rgba(20,12,10,0)'); pg.addColorStop(0.3, 'rgba(38,20,16,1)'); pg.addColorStop(0.7, 'rgba(38,20,16,1)'); pg.addColorStop(1, 'rgba(20,12,10,0)');
        cx.fillStyle = pg; cx.fillRect(px - 40, 0, 80, GROUND + 6);
      }
    }
    BILLBOARDS.forEach(([bx, ad]) => {
      if (bx < st.cam - 300 || bx > st.cam + vw + 300) return;
      const fr = img.bb_frame, k = BB_W / fr.width, x = bx - BB_W / 2, h = fr.height * k, [wx, wy, ww, wh] = BB_WIN;
      cx.save(); cx.globalAlpha = 0.35; cx.fillStyle = '#000'; cx.fillRect(x + 6, BB_TOP + 8, BB_W, h); cx.restore(); // shadow on the wall
      cx.drawImage(img[ad], x + wx * k, BB_TOP + wy * k, ww * k, wh * k);
      cx.drawImage(fr, x, BB_TOP, BB_W, h);
      const lg = cx.createRadialGradient(bx, BB_TOP + h * 0.5, 10, bx, BB_TOP + h * 0.5, BB_W * 0.7); // a little light on it so it pops at night
      lg.addColorStop(0, 'rgba(255,240,200,.10)'); lg.addColorStop(1, 'rgba(255,240,200,0)'); cx.fillStyle = lg; cx.fillRect(x - 40, BB_TOP - 20, BB_W + 80, h + 40);
    });
    DOORS.forEach((D, di) => { if (D > st.cam - 320 && D < st.cam + vw + 320) at(DOOR_Z, D, () => drawDoor(D, di, false)); }); // wall side, doorway, door
    CAMS.forEach((cxp, i) => { if (cxp < st.cam - 300 || cxp > st.cam + vw + 300) return; // camera box + its sweeping light
      const spot = cxp + Math.sin(st.time * 0.9 + i * 1.7) * 180, cy = 150, on = st.cams[i].cd <= 0;
      cx.save(); cx.globalAlpha = on ? 0.16 : 0.06; cx.fillStyle = st.meter > 0.5 && Math.abs(st.x - spot) < 55 ? '#ff4040' : '#fff3c4';
      cx.beginPath(); cx.moveTo(cxp - 8, cy + 8); cx.lineTo(spot - 58, GROUND + 30); cx.lineTo(spot + 58, GROUND + 30); cx.lineTo(cxp + 8, cy + 8); cx.closePath(); cx.fill();
      cx.globalAlpha = on ? 0.3 : 0.1; cx.beginPath(); cx.ellipse(spot, GROUND + 30, 58, 12, 0, 0, 7); cx.fill(); cx.restore();
      cx.save(); cx.translate(cxp, cy); cx.rotate(Math.atan2(GROUND - cy, spot - cxp) - Math.PI / 2);
      cx.fillStyle = '#2a2e33'; cx.fillRect(-12, -18, 24, 30); cx.fillStyle = '#111'; cx.fillRect(-7, 10, 14, 8);
      cx.fillStyle = on ? (Math.floor(time * 3) % 2 ? '#e0201b' : '#6a0f0d') : '#333'; cx.beginPath(); cx.arc(7, -12, 3, 0, 7); cx.fill(); cx.restore();
      cx.fillStyle = '#1b1d20'; cx.fillRect(cxp - 3, cy - 40, 6, 26);
    });
    st.guards.forEach(g => beam(g, time));
    const L = [];
    st.interns.forEach((n, i) => { const I = INTERNS[i], k = 'n' + (i + 1) + '_';
      if (n.s === 'tied') L.push([I.z, I.x, () => { spr(img[k + 'tied'], I.x, true, { y: 2 }); if (Math.abs(I.x - st.x) < 500) bubble(I.x, GROUND - 150, 'Help!'); }]);
      else if (n.s === 'free') L.push([I.z, n.x, () => { const thumb = n.t > 1.2; spr(img[k + (thumb ? 'thumb' : 'free')], n.x, !thumb && st.x < n.x); if (n.t > 0.3 && Math.abs(n.x - st.x) < 450) bubble(n.x, GROUND - 175, I.line); }]);
      else if (n.s === 'run') L.push([I.z, n.x, () => { // runs off: uses her run-cycle frames once they exist (n1_run0..7), until then the run pose bounces with each stride
        const ph = n.t * 9, fr = img[k + 'run' + (Math.floor(ph * 1.4) % 8)];
        if (fr) { spr(fr, n.x, false, { y: 4 }); return; }
        const b = Math.abs(Math.sin(ph * Math.PI / 2)) * 10; cx.save(); cx.translate(n.x, GROUND); cx.rotate(0.05 + Math.sin(ph * Math.PI) * 0.03); cx.scale(1, 1 - (1 - b / 10) * 0.04); cx.translate(-n.x, -GROUND);
        spr(img[k + 'run'], n.x, false, { y: -b }); cx.restore(); }]);
    });
    SKETCHES.forEach(([kx, kz], i) => { if (!st.sketchesFound.includes(i)) L.push([kz, kx, () => { // a sketch page on the floor
      const y = GROUND - 10 + Math.sin(time * 2.5 + kx) * 2;
      cx.save(); cx.translate(kx, y); cx.rotate(-0.12); cx.shadowColor = '#ffffff'; cx.shadowBlur = 12 + Math.sin(time * 4) * 5;
      cx.fillStyle = '#f2ecd9'; cx.fillRect(-16, -20, 32, 22); cx.shadowBlur = 0; cx.strokeStyle = '#2b2116'; cx.lineWidth = 1.5; cx.strokeRect(-16, -20, 32, 22);
      cx.strokeStyle = '#555'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(-8, -15); cx.lineTo(-10, -3); cx.lineTo(6, -3); cx.lineTo(4, -15); cx.closePath(); cx.moveTo(-8, -15); cx.lineTo(-2, -12); cx.lineTo(4, -15); cx.stroke();
      cx.restore(); }]); });
    st.rolls.forEach(r => { if (!r.got) L.push([r.z, r.x, () => { const y = Math.sin(time * 3 + r.x) * 4; cx.save(); cx.shadowColor = '#c8f031'; cx.shadowBlur = 18; cx.drawImage(img.roll, r.x - 22, GROUND - 52 + y, 44, 38); cx.restore(); }]); });
    st.bolts.forEach(b => { if (!b.got) L.push([b.z, b.x, () => b.w === 'bat' ? drawBolt(b.x, time) : drawPickup(b.w, b.x, time)]); });
    st.shots.forEach(sh => L.push([sh.z, sh.x, () => sh.tag ? drawTag(sh.x, sh.y, sh.t * 10) : sh.kind === 'mtape' ? drawMTape(sh.x, sh.y, sh.t * 14) : sh.kind === 'cloth' ? drawCloth(sh.x, sh.y, sh.t, Math.sign(sh.vx)) : drawSpool(sh.x, sh.y, sh.t * 18)]));
    st.eshots.forEach(sh => L.push([sh.z, sh.x, () => drawSpool(sh.x, sh.y, -sh.t * 18)]));
    st.packs.forEach(k => { if (!k.got) L.push([k.z, k.x, () => { // white case with a red cross, glowing
      const y = GROUND - 44 + Math.sin(time * 3 + k.x) * 4;
      cx.save(); cx.translate(k.x, y + 14); cx.scale(1.35, 1.35); cx.translate(-k.x, -(y + 14)); cx.shadowColor = '#ff4d4d'; cx.shadowBlur = 16 + Math.sin(time * 5) * 6;
      cx.fillStyle = '#f4f4f4'; cx.beginPath(); cx.roundRect(k.x - 18, y, 36, 28, 6); cx.fill(); cx.shadowBlur = 0;
      cx.strokeStyle = '#111'; cx.lineWidth = 2.5; cx.stroke();
      cx.fillStyle = '#e0201b'; cx.fillRect(k.x - 4, y + 5, 8, 18); cx.fillRect(k.x - 10, y + 10, 20, 8); cx.restore(); }]); });
    PROPS.forEach(p => { if (p[0] > st.cam - 200 && p[0] < st.cam + vw + 200) L.push([p[1], p[0], () => spr(img[p[2]], p[0], false)]); });
    if (st.miaT < 1) L.push([8, 300, () => { spr(img.m_talk, 300, true, { a: 1 - st.miaT, s: 0.98 }); if (st.miaT < 0.3) bubble(300, GROUND - 178, 'Want them back? Follow me.\nStay out of the light.'); }]);
    { const mx = ROOM_X + 640; // Mia waits in the back room
      if (mx > st.cam - 200 && mx < st.cam + vw + 200) L.push([40, mx, () => { spr(img.m_talk, mx, st.x < mx); if (st.x > ROOM_X + 120 && st.x < SEW_X - 150) bubble(mx, GROUND - 178, 'Now we\'re about to go into the\nVeneer House warehouse. Be ready.'); }]); }
    if (st.boss.phase === 'won') L.push([50, LEVEL_W - 110, () => { spr(img.mf_wave, LEVEL_W - 110, true, { a: Math.min(1, st.boss.t / 0.8) }); if (st.boss.t > 1.5) bubble(LEVEL_W - 110, GROUND - 178, 'The mannequin ran this way.\nCome on, let\'s go!'); }]);
    if ((st.boss.phase === 'wait' || st.boss.phase === 'intro') && st.boss.mqx < st.cam + vw + 200) L.push([52, st.boss.mqx, () => { // the mannequin that runs off with the designs
      const B = st.boss, running = B.phase === 'intro' && B.t >= 3.0;
      if (running) spr(img['q_walk' + (Math.floor(B.mqx / 18) % 8)], B.mqx, false, { y: 7 }); else spr(img.q_still, B.mqx, true);
      if (B.phase === 'intro' && B.fold >= 1) drawFolder(B.mqx + 26, GROUND - 120);
    }]);
    st.waves.forEach(w => L.push([50, w.x, () => { cx.save(); cx.globalAlpha = Math.max(0, 1 - w.t / 2); cx.fillStyle = '#ff9f43'; cx.shadowColor = '#ff6a00'; cx.shadowBlur = 16;
      cx.beginPath(); cx.ellipse(w.x, GROUND - 6, 26, 22, 0, Math.PI, 0); cx.fill(); cx.fillStyle = '#ffe0a0'; cx.beginPath(); cx.ellipse(w.x, GROUND - 4, 14, 12, 0, Math.PI, 0); cx.fill(); cx.restore(); }]));
    DUMPS.forEach(dx => { if (dx > st.cam - 200 && dx < st.cam + vw + 200) L.push([2, dx, () => spr(img.b_dump, dx, false, { s: BUM_S })]); });
    st.guards.forEach(g => L.push([g.z - (active(g) ? 0 : 0.5), g.x, () => drawGuard(g, time)]));
    L.push([st.z + 0.1, st.x, () => {
      if (st.y > 0 && !st.grounded && propTop() === 0) { cx.fillStyle = 'rgba(0,0,0,.35)'; cx.beginPath(); cx.ellipse(st.x, GROUND + 2, Math.max(14, 34 - st.y / 8), 6, 0, 0, Math.PI * 2); cx.fill(); }
      drawEthan(time);
      if (st.hidden) label('HIDDEN', st.x, GROUND - 120, '#c8f031', 16);
    }]);
    L.sort((p, q) => p[0] - q[0]).forEach(([z, x, fn]) => at(z, x, fn));
    DOORS.forEach((D, di) => { if (D > st.cam - 320 && D < st.cam + vw + 320) at(DOOR_Z, D, () => drawDoor(D, di, true)); }); // the wall's front face goes over Ethan, so he walks THROUGH the doorway
    if (st.superT >= 0) at(st.z, st.x, () => { // Mia flies in from off-screen
      const p = Math.min(1, st.superT / 0.35), from = st.cam - 200, to = st.x - 40;
      spr(img.mf_punch, from + (to - from) * (1 - Math.pow(1 - p, 3)), false, { s: 1.15 });
      if (st.superT > 0.35) {
        const k = st.superT - 0.35, r = k * 900;
        cx.save(); cx.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - k / 0.75)})`; cx.lineWidth = 10;
        cx.beginPath(); cx.ellipse(st.x + 60, GROUND - 80, r, r * 0.45, 0, 0, Math.PI * 2); cx.stroke(); cx.restore();
      }
    });
    st.fx.forEach(f => {
      const k = Math.min(1, f.t * 6), a = f.t > 0.6 ? 1 - (f.t - 0.6) / 0.3 : 1;
      cx.save(); cx.globalAlpha = Math.max(0, a); cx.translate(f.x, f.y); cx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); cx.rotate(-0.08);
      cx.font = `400 ${f.size}px Anton, Impact, sans-serif`; cx.textAlign = 'center'; cx.lineJoin = 'round';
      cx.lineWidth = 6; cx.strokeStyle = '#111'; cx.strokeText(f.text, 0, 0); cx.fillStyle = f.color; cx.fillText(f.text, 0, 0);
      cx.restore();
    });
    cx.restore();
    const fade = cx.createLinearGradient(0, oy, 0, oy + WH * s);
    fade.addColorStop(0, 'rgba(5,5,5,.75)'); fade.addColorStop(0.18, 'rgba(5,5,5,0)'); fade.addColorStop(0.93, 'rgba(5,5,5,0)'); fade.addColorStop(1, 'rgba(5,5,5,.9)');
    cx.fillStyle = fade; cx.fillRect(0, oy, W, WH * s);
    if (st.meter >= 1) { cx.fillStyle = `rgba(224,32,27,${0.10 + Math.sin(time * 8) * 0.05})`; cx.fillRect(0, oy, W, WH * s); }
    if (st.hp < 35 && !st.dead) { const v = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); v.addColorStop(0, 'rgba(224,32,27,0)'); v.addColorStop(1, 'rgba(224,32,27,.35)'); cx.fillStyle = v; cx.fillRect(0, 0, W, H); }
    if (st.flash > 0) { cx.fillStyle = `rgba(255,255,255,${Math.min(0.85, st.flash)})`; cx.fillRect(0, 0, W, H); }
    hud(view());
  }

  function finish() {
    st.done = true; held.l = held.r = false;
    const m = Math.floor(st.time / 60), sec = String(Math.floor(st.time % 60)).padStart(2, '0'), ghost = st.spotted === 0;
    const all = st.got === ROLLS.length, stars = 1 + (all ? 1 : 0) + (all && ghost ? 1 : 0);
    track(true, { finished: true, stars, part: 2 }); sfx('win');
    const starRow = n => [0, 1, 2].map(j => `<i class="${j < n ? 'on' : ''}">\u2605</i>`).join('');
    const box = document.createElement('div'); box.className = 'tod-end';
    box.innerHTML = `<div class="tod-card"><h2>LEVEL 1 CLEAR</h2><div class="tod-stars" id="tod-stars" aria-label="${stars} of 3 stars">${starRow(stars)}</div>
<p style="color:#fff;margin:0 0 6px"><b>You beat Level 1 in ${st.tries} ${st.tries === 1 ? 'try' : 'tries'}.</b></p>
${(() => {
  const c = todayChallenge(), done = !practice() && c.test(st), first = done && store.get('daily', -1) !== dayNum();
  const srv = SERVER();
  if (first) { store.set('daily', dayNum()); if (!srv) addCoins(DAILY_COINS); }
  const doneG = goalsDone(), newG = practice() ? [] : COIN_GOALS.filter(g => !doneG.includes(g[0]) && g[3](st));
  if (newG.length && !srv) { store.set('goals', doneG.concat(newG.map(g => g[0]))); addCoins(newG.reduce((a, g) => a + g[2], 0)); }
  if (srv && !practice()) setTimeout(() => api.claimCoins({ goals: newG.map(g => g[0]), daily: done, secs: Math.round(st.time) }).then(r => {
    const el = document.getElementById('tod-coins'); if (!el) return;
    if (!r || r.error) { el.innerHTML = '<b style="font-size:15px;font-family:Inter,sans-serif;color:#ffd21f">\u25ce Coins</b><br><span style="color:#b5b5b5;font-size:13px">' + (r && r.error === 'too fast' ? 'Coins were just paid. Play again in a minute.' : 'Couldn\'t save coins this time.') + '</span>'; return; }
    const paid = COIN_GOALS.filter(g => r.goals.includes(g[0])), rows = (r.daily ? [['', 'Daily challenge', r.daily]] : []).concat(paid);
    el.innerHTML = '<b style="font-size:15px;font-family:Inter,sans-serif;color:#ffd21f">\u25ce Coins</b>' + (rows.length ? rows.map(g => '<br><span style="color:#d0d0d0;font-size:13px">+' + g[2] + ' \u00b7 ' + g[1] + '</span>').join('') : '<br><span style="color:#b5b5b5;font-size:13px">No new goals this run. Check the goals in the pause menu.</span>')
      + '<br><span style="color:#fff;font-size:13px">' + (r.tokens ? '<b style="color:#c8f031">+' + r.tokens + ' store tokens</b> \u00b7 ' : '') + 'You have <b style="color:#ffd21f">\u25ce ' + (r.balance || 0).toLocaleString() + '</b> tokens' + (r.pending >= 10 ? ' (' + r.pending + ' coins wait for tomorrow)' : '') + '</span>';
  }), 50);
  const coinRows = (first ? [['', 'Daily challenge', DAILY_COINS]] : []).concat(newG);
  const coinBox = srv && !practice() ? '<div class="tod-tok" id="tod-coins" style="text-align:left"><b style="font-size:15px;font-family:Inter,sans-serif;color:#ffd21f">\u25ce Coins</b><br><span style="color:#b5b5b5;font-size:13px">Saving your coins\u2026</span></div>' : `<div class="tod-tok" style="text-align:left"><b style="font-size:15px;font-family:Inter,sans-serif;color:#ffd21f">\u25ce Coins</b>${coinRows.length ? coinRows.map(g => `<br><span style="color:#d0d0d0;font-size:13px">+${g[2]} \u00b7 ${g[1]}</span>`).join('') : `<br><span style="color:#b5b5b5;font-size:13px">${practice() ? 'Practice runs don\'t earn coins.' : 'No new goals this run. Check the goals in the pause menu.'}</span>`}<br><span style="color:#fff;font-size:13px">You have <b style="color:#ffd21f">${coins().toLocaleString()}</b> coins</span></div>`;
  const key = 'best_' + (api.modeName || 'hard'), b = store.get(key, null), secs = Math.round(st.time);
  const nb = !practice() && (!b || secs < b.time), nd = !practice() && (!b || (st.deathsAll || 0) < b.deaths);
  if (!practice()) store.set(key, { time: b ? Math.min(b.time, secs) : secs, deaths: b ? Math.min(b.deaths, st.deathsAll || 0) : (st.deathsAll || 0), stars: Math.max(b ? b.stars : 0, stars) });
  const bt = b ? Math.min(b.time, secs) : secs, fmt = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const allSk = st.sketchesFound.length === SKETCHES.length;
  return `<div class="tod-tok" style="text-align:left"><b style="font-size:15px;font-family:Inter,sans-serif;color:${done ? '#c8f031' : '#b5b5b5'}">${done ? '\u2714' : '\u2716'} Daily challenge</b> <span style="color:#d0d0d0">${c.text}</span>${first ? ' <b style="font-size:14px;font-family:Inter,sans-serif;color:#ffd21f">+' + DAILY_COINS + ' coins</b>' : ''}<br>
<span style="color:#b5b5b5;font-size:12px">${practice() ? 'Practice run: bests and challenges don\'t count.' : `Best time ${fmt(bt)}${nb && b ? ' \u2014 NEW BEST!' : ''} \u00b7 Fewest deaths ${b ? Math.min(b.deaths, st.deathsAll || 0) : (st.deathsAll || 0)}${nd && b && !nb ? ' \u2014 NEW BEST!' : ''}`} \u00b7 Sketches ${st.sketchesFound.length}/${SKETCHES.length} \u00b7 Interns freed ${st.interns.filter(v => v.s !== 'tied').length}/3</span></div>
${coinBox}${allSk ? '<div class="tod-tok" style="text-align:left;background:#ffffff10;border-color:#ffffff40"><b style="font-size:15px;font-family:Inter,sans-serif;color:#fff">\u270E All 6 stolen sketches found</b><br><span style="color:#d0d0d0;font-size:13px">Ethan lays them out on the floor. They\'re not just designs, they\'re the whole next Veneer House collection, line for line. Mia: "They didn\'t steal a hoodie. They stole your whole season." To be continued in Level 2.</span></div>' : ''}`;
})()}
<p>Mia: "${ghost ? 'Not one of them saw you, and you took down the manager. Impressive.' : 'You took down the manager. Now let\'s catch that mannequin.'}"</p>
<div class="tod-stats"><div><b>${st.kos}</b><span>Guards down</span></div><div><b>${st.ties}</b><span>Tied up</span></div><div><b>${st.got}/${ROLLS.length}</b><span>Fabric rolls</span></div><div><b>${m}:${sec}</b><span>Time</span></div><div class="wide"><b>${ghost ? 'GHOST' : st.spotted}</b><span>${ghost ? 'Never spotted' : 'Times spotted'}</span></div></div>
<p style="font-size:13px;margin:0">\u2605 Finish · \u2605 Every fabric roll · \u2605 Never spotted. The story opening comes next.</p><button class="p" data-e="again">Play again</button><button class="s" data-e="exit">Exit</button></div>`;
    box.addEventListener('click', e => { const a = e.target.dataset.e; if (!a) return; box.remove(); if (a === 'exit') stop(); else { reset(); last = performance.now(); } });
    root.appendChild(box);
    if (!practice()) call('save', null); // clear the saved run
  }

  window.TOD = { start, stop, _st: () => st };
})();
