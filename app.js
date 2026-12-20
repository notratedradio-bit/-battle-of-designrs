// Battle of Designrs — test version
// Supabase project: Battle of Designrs. The key below is the public (anon) key; data is protected by row-level security.
const SUPABASE_URL = 'https://vajqkvrwokvogdavghyq.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZhanFrdnJ3b2t2b2dkYXZnaHlxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzNDI5NTcsImV4cCI6MjExMTkxODk1N30.WxJU2Ze2G0d7uA_vj_ug6pk6ScniljGeUecWtUgKX3U';
// No cross-tab lock: an old, stuck tab of the app can otherwise block every new one.
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { lock: async (_name, _timeout, fn) => await fn() } });

const STYLES = ['Streetwear', 'Avant-garde', 'Vintage / Thrift', 'Luxury'];
const TEST_STYLES = { 'Streetwear': 1 };
const MIN = 60e3;
const FAN_GOAL = 1000;

const S = { routeId: 0, user: null, profile: null, designers: [], byId: {}, posts: {}, battles: [], myDesigner: null, rstyle: 'Streetwear', photos: [null, null, null, null], chatSub: null, battleSub: null, timers: [] };
const main = document.getElementById('main');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ini = d => esc((d?.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase());
const fmt = ms => { if (ms <= 0) return '0:00'; const s = Math.floor(ms / 1e3), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const time = iso => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const day = iso => new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const tz = iso => { const p = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }).format(new Date(iso)); const e = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).format(new Date(iso)); return `${p} PT · ${e} ET`; };
let tt;
const toast = m => { const t = document.getElementById('toast'); t.innerHTML = `<div class="toast">${esc(m)}</div>`; clearTimeout(tt); tt = setTimeout(() => t.innerHTML = '', 3200); };
const isAdmin = () => S.profile?.role === 'admin';
const photo = (d, i = 0) => { const p = (S.posts[d?.id] || [])[i]; return p ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : '<span>No photo yet</span>'; };

// ---------- timeline ----------
function stageOf(b, now = Date.now()) {
  if (isShow(b)) { const x = showStageOf(b, now); return SHOW_MAP[x] || x; }
  const s = new Date(b.starts_at).getTime(), close = new Date(b.vote_closes_at).getTime();
  if (b.no_show) return 'done';
  if (b.status === 'ended') return 'done';
  if (now < s) return 'upcoming';
  if (now < s + 1 * MIN) return 'flip';
  if (now < s + (21 + (b.extra_live1 || 0)) * MIN) return 'live1';
  if (now < new Date(b.vote_opens_at).getTime()) return 'live2';
  if (now < close) return 'voting';
  return 'done';
}
const order = b => b.first_slot === 1 ? [[b.designer_b, b.youtube_b], [b.designer_a, b.youtube_a]] : [[b.designer_a, b.youtube_a], [b.designer_b, b.youtube_b]];
const stageEnd = (b, st) => { if (isShow(b)) { const t = showTimes(b); return { upcoming: new Date(b.starts_at).getTime(), flip: t.flip, live1: t.im, live2: t.fo, voting: new Date(b.vote_closes_at).getTime() }[st]; } const s = new Date(b.starts_at).getTime(); return { upcoming: s, flip: s + MIN, live1: s + (16 + (b.extra_live1 || 0)) * MIN, live2: new Date(b.vote_opens_at).getTime(), voting: new Date(b.vote_closes_at).getTime() }[st]; };
const tagFor = (b, st) => ({ upcoming: `<span class="tag ${b.main_event ? 'main' : ''}">${b.main_event ? 'Main event' : 'Upcoming'}</span>`, flip: '<span class="tag live">Coin flip</span>', live1: '<span class="tag live">Live</span>', live2: '<span class="tag live">Live</span>', voting: '<span class="tag vote">Voting</span>', done: '<span class="tag">Final</span>' })[st];
const handleOf = id => S.byId[id]?.handle || '?';

function ytId(url) {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0];
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const m = u.pathname.match(/\/(live|embed|shorts)\/([\w-]{6,})/);
    return m ? m[2] : null;
  } catch { return /^[\w-]{11}$/.test(url.trim()) ? url.trim() : null; }
}

// ---------- data ----------
// Once the sign-up cap is hit (950), the app shows the 1,000 goal as reached; the rest are invite spots.
const fansShown = () => S.signup?.full_now ? Math.max(FAN_GOAL, S.counts?.fans || 0) : (S.counts?.fans || 0);
async function loadCore() {
  const [d, p, b] = await Promise.all([
    sb.from('designers').select('*').order('created_at'),
    sb.from('designer_posts').select('*').order('created_at'),
    sb.from('battles').select('*').order('starts_at'),
    sb.rpc('app_counts'),
    sb.rpc('signup_status')
  ]).then(r => { S.counts = r[3].data?.[0] || S.counts; S.signup = r[4].data?.[0] || null; return r; });
  S.designers = d.data || []; S.byId = Object.fromEntries(S.designers.map(x => [x.id, x]));
  S.posts = {}; (p.data || []).forEach(x => (S.posts[x.designer_id] ||= []).push(x));
  S.battles = b.data || [];
  S.myDesigner = S.user ? S.designers.find(x => x.user_id === S.user.id) || null : null;
}
async function loadProfile() {
  if (!S.user) { S.profile = null; return; }
  const { data } = await sb.from('profiles').select('*').eq('id', S.user.id).maybeSingle();
  S.profile = data;
  try { const fn = await sb.rpc('my_founding_number'); S.founding = fn.data || null; } catch { S.founding = null; }
  await claimRef();
  try { const { data: ci } = await sb.rpc('daily_checkin'); S.checkin = ci; if (ci?.got) setTimeout(() => toast(`+◎ ${ci.got + (ci.bonus || 0)} for opening the app today${ci.bonus ? ' (7-day streak bonus!)' : ''} · 🔥 ${ci.streak}-day streak`), 1200); } catch {}
  await loadWallet();
  let pending = null; try { pending = localStorage.getItem('bod-optin'); } catch {}
  if (data && pending !== null) {
    try { localStorage.removeItem('bod-optin'); } catch {}
    if (pending === '1' && !data.wants_updates) await setUpdates(true, true);
  }
}
async function setUpdates(on, quiet) {
  const { error } = await sb.from('profiles').update({ wants_updates: on, updates_opted_at: on ? new Date().toISOString() : null }).eq('id', S.user.id);
  if (error) { if (!quiet) toast(error.message); return; }
  S.profile.wants_updates = on; if (!quiet) toast(on ? 'You\'ll get battle updates by email.' : 'You\'re unsubscribed from updates.');
}
function setWho() {
  const w = document.getElementById('who');
  w.textContent = !S.user ? 'Sign in' : isAdmin() ? 'Admin' : S.myDesigner ? 'Designer' : (S.profile?.display_name || 'Fan');
  const t = document.getElementById('tok'); if (t) { const on = !!(S.user && S.wallet && !S.myDesigner); t.hidden = !on; if (on) t.textContent = '◎ ' + (S.wallet.balance || 0).toLocaleString(); }
}
function clearTimers() { S.timers.forEach(clearInterval); S.timers = []; if (S.chatSub) { sb.removeChannel(S.chatSub); S.chatSub = null; } }

// ---------- views ----------
function schedRow(b) {
  const st = stageOf(b);
  return `<a class="sched" href="#/battle/${b.id}"><div class="t">${esc(time(b.starts_at))}<small>${esc(day(b.starts_at))}</small></div><div><div class="bold">${esc(b.style)}</div><div class="small">${esc(handleOf(b.designer_a))} vs ${esc(handleOf(b.designer_b))}</div></div>${tagFor(b, st)}</a>`;
}

const IC = {'✎': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>','👤': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>','⚔': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l9 9M20 4l-9 9"/><path d="M14 14l6 6M10 14l-6 6"/><path d="M4 4h4M4 4v4M20 4h-4M20 4v4"/></svg>','🏆': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8 20h8M9 17h6"/></svg>','▶': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>','💬': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>','✓': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>','🔔': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>','◎': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/></svg>','📍': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/></svg>','📱': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/></svg>','🎁': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18v-3H3zM12 6v14"/><path d="M12 6c-1-3-5-3-5 0M12 6c1-3 5-3 5 0"/></svg>','⚙': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>'};
const icon = i => IC[i] || i;
function countUp() {
  document.querySelectorAll('.tkcount').forEach(el => { const to = +el.dataset.to || 0; if (matchMedia('(prefers-reduced-motion: reduce)').matches || !to) return;
    const t0 = performance.now(), dur = 1400; const step = t => { const k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = v.toLocaleString(); if (k < 1) requestAnimationFrame(step); }; el.textContent = '0'; requestAnimationFrame(step); });
}
function viewHome() {
  const live = S.battles.find(b => ['flip', 'live1', 'live2', 'voting'].includes(stageOf(b)));
  const upcoming = S.battles.filter(b => stageOf(b) === 'upcoming');
  let hero = '';
  if (live) {
    const st = stageOf(live), [[cur]] = st === 'live2' ? [order(live)[1]] : [order(live)[0]];
    hero = `<div class="card hot"><p class="lbl red"><span class="dot"></span>${st === 'voting' ? 'Voting open' : 'Live now'} · ${esc(live.style)}</p>
    <div class="vs"><div class="pc">${photo(S.byId[live.designer_a])}</div><span class="x">VS</span><div class="pc">${photo(S.byId[live.designer_b])}</div></div>
    <div class="between"><span class="handle">${esc(handleOf(live.designer_a))}</span><span class="handle" style="text-align:right">${esc(handleOf(live.designer_b))}</span></div>
    <p class="body">${st === 'voting' ? 'Both designers have shown. Vote before the clock runs out.' : st === 'flip' ? 'Coin flip deciding who goes first.' : esc(handleOf(cur)) + ' is showing their 4 looks now.'}</p>
    <a class="btn full" href="#/battle/${live.id}">${st === 'voting' ? 'Vote now' : 'Watch live'}</a></div>`;
  } else if (false && upcoming[0]) { // next-battle card hidden from Home for now
    const b = upcoming[0];
    hero = `<div class="card lime"><p class="lbl lime">Next battle · ${esc(b.style)}</p><div class="clock" style="font-size:40px" data-end="${new Date(b.starts_at).getTime()}">${fmt(new Date(b.starts_at) - Date.now())}</div>
    <p class="body">${esc(handleOf(b.designer_a))} vs ${esc(handleOf(b.designer_b))} · ${esc(tz(b.starts_at))}</p><a class="btn full" href="#/battle/${b.id}">See battle</a></div>`;
  }
  const c = S.counts || { fans: 0, designers: 0 }, left = Math.max(0, 2 - c.designers);
  const getApp = isStandalone() ? '' : `<button class="card lime" data-act="getapp" style="text-align:left;font:inherit;color:inherit;width:100%;cursor:pointer;flex-direction:row;align-items:center;gap:14px"><img src="icon-192.png?v=3" alt="" style="width:52px;height:52px;border-radius:12px"><span style="flex:1"><b style="font-size:16px">Get the app</b><br><span class="small">Add it to your home screen. Free, takes 10 seconds.</span></span><span class="tlime" style="font-size:22px">›</span></button>`;
  const left2 = Math.max(0, FAN_GOAL - fansShown()), fullNow = fansShown() >= FAN_GOAL;
  const spots = `<div class="card spots"><p class="lbl" style="color:#fff">${fullNow ? 'Sold out' : 'Limited spots'}</p>
  <h2 class="spots-h">ONLY <span>${FAN_GOAL.toLocaleString()}</span> VIEWERS GET IN</h2>
  <p class="body" style="margin:0;color:#fff">Test day is <b>members only</b>. Sign up free to watch, chat and vote.</p>
  <p class="small" style="margin:0;color:#fff"><b>♛ Founding Viewer badge</b> + <b style="color:#C8F031">◎ ${FOUNDING_BONUS} bonus tokens</b> for the first ${FAN_GOAL.toLocaleString()}.</p>
  <div class="between" style="margin-top:4px"><span class="big" style="font-size:40px;color:#fff">${fansShown().toLocaleString()}<span style="font-size:18px;opacity:.8"> / ${FAN_GOAL.toLocaleString()}</span></span><b style="font-size:15px;color:#fff">${fullNow ? 'All spots filled!' : `${left2.toLocaleString()} spots left`}</b></div>
  <div class="bar" style="background:rgba(0,0,0,.35)"><i style="width:${Math.max(2, Math.min(100, fansShown() / FAN_GOAL * 100))}%;background:#fff"></i></div>
  ${S.user ? `<a class="tag" href="#/me" style="text-align:center;background:#fff;color:#0B0B0B;border-color:#fff;text-decoration:none">${S.founding && S.founding <= FAN_GOAL ? `♛ You're Founding Viewer #${String(S.founding).padStart(3, '0')}` : 'You\'re in ✓ Your spot is saved'}</a>` : fullNow ? '<a class="btn full" style="background:#fff" href="#/me">Have an invite code? Sign up</a>' : '<a class="btn full" style="background:#fff" href="#/me">Claim your spot · Free</a>'}
  ${S.user ? `<a href="#/me" style="color:#fff;font-size:13px;font-weight:800;text-align:center">Invite friends · earn ◎ ${FRIEND_REWARD} each ›</a>` : ''}
  <details class="phasebox"><summary>${PHASES[phaseNow()][0]} · ${PHASES[phaseNow()][1]} <span>See all ›</span></summary>${phaseRows()}</details></div>`;
  const liveCard = `<a class="card hot livebox" href="#/golive" style="text-decoration:none;flex-direction:row;align-items:center;gap:12px"><canvas class="zapcv" aria-hidden="true"></canvas><span class="dot livedot"></span><span style="flex:1;min-width:0"><b style="font-size:16px">Live</b><br><span class="small livesub">In the app</span></span><video class="liveloop wide" src="img/live-loop2.mp4" autoplay muted loop playsinline webkit-playsinline disablepictureinpicture preload="auto" aria-hidden="true" tabindex="-1"></video><span class="btn sm watchglow" style="flex:none;white-space:nowrap">Watch now ›</span></a>`;
  const sec = (lbl, title, body, rows, btn) => `<div class="card info"><p class="lbl lime">${lbl}</p><h2 class="info-h">${title}</h2>${body ? `<p class="body" style="margin:0">${body}</p>` : ''}<div class="info-rows">${rows.map(([i, t, d, h]) => h ? `<a class="mrow" href="${h}" style="text-decoration:none;color:inherit"><span class="mi">${icon(i)}</span><span><b>${t}</b><br><span class="small">${d}</span></span><span class="tlime" style="font-size:22px;margin-left:auto">›</span></a>` : `<div class="mrow"><span class="mi">${icon(i)}</span><span><b>${t}</b><br><span class="small">${d}</span></span></div>`).join('')}</div>${btn || ''}</div>`;
  const what = '<div id="whatis"></div>' + sec('What is Battle of Designrs?', 'LIVE 1V1 DESIGNER BATTLES', 'Two fashion designers go live in the app, show their pieces, and the people watching vote for the winner. No judges. The crowd decides. <b style="color:var(--lime)">Not everyone makes the cut.</b>', [
    ['1', 'The challenge', 'Two designers in the same style agree to battle.'],
    ['2', 'Go live', 'A coin flip picks who goes first. Each designer gets 20 minutes live to show their pieces.'],
    ['3', 'The vote', 'Voting opens for 1 hour. Everyone signed in gets one vote.'],
    ['4', 'The winner', 'The winner earns points and moves up the rankings.']],
    '<a class="btn ghost full" href="#/example/battle">See what a battle looks like</a>');
  const designers = sec('For designers', 'PROVE YOU\'RE THE BEST', 'Show your work live, win over the crowd, and climb to the top of your style.', [
    ['✎', 'Apply to get in', 'Send 4 pieces you\'ve made, your style, your city and your socials. We approve every designer.'],
    ['👤', 'Your own page', 'Post your looks on a designer page, like Instagram for your brand.'],
    ['⚔', 'Battle in your style', 'Streetwear, Avant-garde, Luxury and Vintage / Thrift. You only face designers in your style.'],
    ['🏆', 'Climb the rankings', 'Every battle earns points. The #1 designer in each style holds the title.']],
    `${S.myDesigner ? '<span class="tag vote" style="text-align:center">You\'re a designer ✓</span>' : `<p class="small" style="margin:0">Test day is Streetwear only. We're picking ${left ? left : 'our'} designer${left === 1 ? '' : 's'} for the first live battle.</p><a class="btn full" href="#/me">Apply as a designer</a>`}`);
  const viewers = sec('For viewers', 'YOU PICK THE WINNER', 'Watching is free. Sign up to get in on the action.', [
    ['▶', 'Watch live', 'See designers show their pieces live, up close.'],
    ['💬', 'Chat', 'Talk with everyone watching while the battle happens.'],
    ['✓', 'Vote', 'One vote per battle. Your vote decides who wins.'],
    ['🔔', 'Get updates', 'Tap Get updates on a designer and we\'ll tell you when they battle.'],
    ['◎', 'Viewer Store', `Get ◎ ${FOUNDING_BONUS} free when you sign up, then earn more every day. Trade them for clothes from brands.`, '#/store']],
    S.user ? '' : '<a class="btn full" href="#/me">Sign up free</a>');
  const hosts = sec('For hosts', 'HOST YOUR OWN BATTLES', 'Brands, boutiques and clothing stores can run their own designer battles with the app\'s tools.', [
    ['📍', 'In person or online', 'Throw a live event at your store, or run battles online.'],
    ['🏆', 'Brackets', 'Run tournaments with 4, 8 or 16 designers.'],
    ['📱', 'The crowd votes', 'People at your event scan a QR code and vote in the app.'],
    ['🎁', 'You pick the prize', 'A spot in your shop, cash, gear. It\'s up to you.'],
    ['⚙', 'You run it', 'Hosts are the admins of their own battles.']],
    '<p class="small" style="margin:0">Hosting opens after the test.</p><a class="btn ghost full" href="#/host">Learn about hosting</a>');
  const peek = `<div class="card info"><p class="lbl lime">Sneak peek</p><h2 class="info-h">SEE WHAT'S COMING</h2><p class="small" style="margin:0">Previews of the app. Names and numbers are samples.</p><div class="info-rows">${[['#/profile', '👤', 'Designer &amp; host pages', 'See what designer and host profiles look like'], ['#/example/battle', '⚔', 'A live battle', 'See a battle from start to winner'], ['#/host', '🏆', 'Hosting', 'How brands and stores run their own battles'], ['#/store', '◎', 'Viewer Store', 'Earning is live. See your tokens and what you can get'], ['#/games', '▶', 'Games', 'Threads of Deception: sneak through Level 1']].map(([h, i, t, d]) => `<a class="mrow" href="${h}" style="text-decoration:none;color:inherit"><span class="mi">${icon(i)}</span><span><b>${t}</b><br><span class="small">${d}</span></span><span class="tlime" style="font-size:22px">›</span></a>`).join('')}</div></div>`;
  const helpLink = `<a class="card" href="#/help" style="text-decoration:none;flex-direction:row;align-items:center;gap:12px"><span style="flex:1"><b style="font-size:16px">How to use the app</b><br><span class="small">Quick guide, plus contact support</span></span><span class="tlime" style="font-size:22px">›</span></a>`;
  const coins = Array.from({ length: 9 }, (_, i) => `<i style="left:${6 + i * 11}%;--d:${3.2 + (i % 4) * .7}s;--w:${(i * .45).toFixed(2)}s;--s:${.7 + (i % 3) * .25}">◎</i>`).join('');
  const prize = `<a class="tkprize" href="#/store">${STORE_ITEMS.filter(x => !x.sample).map(x => `<span class="tkthumb" style="background-image:url(${x.img})"></span>`).join('')}<span class="tkprize-t"><b>Save up for this</b><br><span class="small">Nocturnal Winter hoodie · ◎ 6,000</span></span><span class="tlime" style="font-size:22px">›</span></a>`;
  const tokBox = S.user && S.wallet ? `<div class="tokhero"><div class="tkcoins" aria-hidden="true">${coins}</div>
    <p class="lbl" style="color:#0B0B0B;margin:0">Your tokens</p><div class="tkbig">◎ <span class="tkcount" data-to="${S.wallet.balance || 0}">${(S.wallet.balance || 0).toLocaleString()}</span></div>
    <p class="tksub">${S.checkin?.earns ? `🔥 ${S.checkin.streak || 1}-day streak · come back tomorrow for +10` : 'Keep earning in the app'}</p>
    <div class="tkrows"><span>◎ +${FRIEND_REWARD} for every friend you bring</span><span>◎ +100 at a 7-day streak</span></div>
    <a class="btn full tkbtn" href="#/me">Get more tokens · Invite friends</a>${prize}</div>`
  : `<div class="tokhero"><div class="tkcoins" aria-hidden="true">${coins}</div>
    <p class="lbl" style="color:#0B0B0B;margin:0">Free tokens</p>
    <h2 class="tkhead">GET <span class="tkbig">◎ <span class="tkcount" data-to="${FOUNDING_BONUS}">${FOUNDING_BONUS}</span></span> FREE WHEN YOU <span style="white-space:nowrap">SIGN UP</span></h2>
    <p class="tksub">Then keep earning:</p>
    <div class="tkrows"><span>◎ +10 every day you open the app</span><span>◎ +100 for a 7-day streak</span><span>◎ +${FRIEND_REWARD} for every friend you bring</span></div>
    <p class="tksub" style="margin:0">Spend them on real clothes in the Viewer Store.</p>
    <a class="btn full tkbtn" href="#/me">Sign up &amp; get ◎ ${FOUNDING_BONUS}</a>${prize}</div>`;
  const opener = `<div class="adstage"><div class="adwrap"><video id="advid" class="advid" src="img/ad.mp4?v=3" poster="img/ad-poster.jpg?v=2" autoplay muted loop playsinline webkit-playsinline preload="auto"></video><button class="adsnd" data-act="adsound" aria-label="Turn sound on">🔇 Tap for sound</button></div></div><button class="btn full whatbtn" data-act="whatis">What is Battle of Designrs? ↓</button>`;
  const gameAd = `<a class="gamead" href="#/games"><img src="game/cover.jpg?v=3" alt="Threads of Deception, Level 1"><span class="gt"><span class="gnew">New game</span><b class="gplay">PLAY NOW</b><span class="gname">Play for free and earn tokens to buy merch in the Battle of Designrs store</span></span><span class="gbtn">▶ Click here</span></a>`;
  return `${opener}${gameAd}${spots}${tokBox}${liveCard}${hero}${what}${designers}${viewers}${hosts}${peek}${helpLink}`;
}

function sampleRecap() {
  const rep = (title, len, shade) => `<div class="card" style="gap:8px;padding:12px"><div class="stage" style="background:${shade.startsWith('img/') ? `#000 url(${shade}) center/cover` : shade}"><div class="wait" style="background:rgba(0,0,0,.25)"><span style="display:grid;place-items:center;gap:4px"><span style="width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:rgba(11,11,11,.7);border:2px solid var(--lime);box-shadow:0 0 18px rgba(200,240,49,.55)"><svg width="30" height="30" viewBox="0 0 24 24" fill="#C8F031" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span><span class="small" style="background:rgba(0,0,0,.7);color:#fff;font-weight:700;border-radius:999px;padding:2px 8px">REPLAY · ${len}</span></span></div></div>
    <b>${title}</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn sm" disabled>Rewatch</button><button class="btn ghost sm" disabled>✂ Clip it</button></div></div>`;
  return `<div class="testzone">${rep('@true vs @denimdre vs @inksilk vs @brutal.drape', '29:15', 'img/recap-4way.jpg?v=2')}<div class="testmark" aria-hidden="true"><span>SAMPLE</span><span>SAMPLE</span></div></div>`;
}
function sampleBattles() {
  const PIC = { '@true': 'img/av-true.jpg', '@denimdre': 'img/av-denimdre.jpg', '@inksilk': 'img/av-inksilk.jpg', '@brutal.drape': 'img/av-brutal.jpg' };
  const av = (h, top) => PIC[h] ? `<span class="av${top ? ' top' : ''}" style="width:40px;height:40px;flex:none;padding:0;overflow:hidden"><img src="${PIC[h]}?v=2" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%" onerror="this.replaceWith(document.createTextNode('${h.slice(1, 3).toUpperCase()}'))"></span>` : `<span class="av${top ? ' top' : ''}" style="width:40px;height:40px;font-size:15px">${h.slice(1, 3).toUpperCase()}</span>`;
  const up = (style, a, b, when, main) => `<div class="card${main ? ' lime' : ''}" style="gap:8px"><div class="between"><span class="tag${main ? ' main' : ''}">${main ? 'Main event · ' : ''}${style}</span><span class="small">${when}</span></div>
    <div class="vs"><div>${av(a)}<b style="font-size:14px;overflow-wrap:anywhere">${a}</b></div><span class="x">VS</span><div style="text-align:right"><span style="display:flex;justify-content:flex-end">${av(b)}</span><b style="font-size:14px;overflow-wrap:anywhere">${b}</b></div></div>
    <button class="btn ghost sm full" disabled>Remind me</button></div>`;
  const res = (style, a, av1, b, av2, when) => { const w = av1 >= av2; return `<div class="card" style="gap:8px"><div class="between"><span class="tag">${style}</span><span class="small">${when}</span></div>
    <div class="vs"><div>${av(a, w)}<b style="font-size:14px">${a}</b><br><span class="big${w ? ' tlime' : ''}" style="font-size:24px">${av1}</span> <span class="small">votes${w ? ' · WIN' : ''}</span></div><span class="x">VS</span>
    <div style="text-align:right">${`<span style="display:flex;justify-content:flex-end">${av(b, !w)}</span>`}<b style="font-size:14px">${b}</b><br><span class="big${!w ? ' tlime' : ''}" style="font-size:24px">${av2}</span> <span class="small">votes${!w ? ' · WIN' : ''}</span></div></div>
    <div class="bar"><i class="w" style="width:${Math.round(av1 / (av1 + av2) * 100)}%"></i></div></div>`; };
  return `<div class="card dash" style="gap:6px"><p class="lbl lime">Sample battles</p><p class="small" style="margin:0">A quick look at how battles will show up here. Names are samples.</p><a class="btn ghost sm full" href="#/example/battle">See a live battle example</a></div>
  <div class="testzone">
  <p class="lbl">Upcoming</p>
  ${up('Streetwear', '@true', '@denimdre', 'Sat 7:00 PM', true)}
  <p class="lbl">Just finished</p>
  ${res('Avant-garde', '@inksilk', 74, '@brutal.drape', 81, 'Last night')}
  <p class="lbl">Missed it? Watch the recap</p>
  <p class="small" style="margin:0">Rewatch any battle, and clip your favorite moment to share.</p>
  <div class="testmark" aria-hidden="true"><span>SAMPLE</span><span>SAMPLE</span><span>SAMPLE</span><span>SAMPLE</span></div></div>`;
}

function viewBattles() {
  const up = S.battles.filter(b => stageOf(b) !== 'done'), done = S.battles.filter(b => stageOf(b) === 'done').reverse();
  const sample = !up.length && !done.length;
  return `<h1>BATTLES</h1>${sample ? sampleRecap() : ''}<p class="small">Each designer gets up to 20 minutes live. Voting stays open for 1 hour after, so people who missed it can still vote.</p>
  ${!up.length && !done.length ? sampleBattles() : `${up.map(schedRow).join('') || '<p class="small">Nothing scheduled.</p>'}
  ${done.length ? `<p class="lbl">Finished</p>${done.map(schedRow).join('')}` : ''}`}`;
}

async function viewBattle(id) {
  const b = S.battles.find(x => x.id === id);
  if (!b) return '<a class="back" href="#/battles">← Battles</a><p class="body">Battle not found.</p>';
  return `<a class="back" href="#/battles">← Battles</a>
  <div class="between"><h1>${esc(b.style.toUpperCase())}</h1><span id="b-tag"></span></div>
  <p class="small">${esc(handleOf(b.designer_a))} vs ${esc(handleOf(b.designer_b))} · 4 looks each · ${esc(day(b.starts_at))}, ${esc(tz(b.starts_at))}</p>
  <div class="steps" id="b-steps"></div>
  <div id="b-stage"></div>
  <div class="card"><div class="between"><p class="lbl">Chat</p><button class="back small" style="min-height:32px" data-act="rules">Chat rules</button></div>
  <div class="chat" id="chat"><p class="small">Loading chat…</p></div><div id="say"></div></div>
  <div class="wrap">${[b.designer_a, b.designer_b].map(d => `<a class="btn ghost sm" href="#/d/${encodeURIComponent(handleOf(d))}">${esc(handleOf(d))}'s page</a>`).join('')}</div>`;
}

let lastStage = null, lastResultKey = null;
async function renderBattleStage(id, force) {
  const b = S.battles.find(x => x.id === id); if (!b) return;
  const st = stageOf(b);
  const el = document.getElementById('b-stage'); if (!el) return;
  const steps = ['flip', 'live1', 'live2', 'voting', 'done'], si = steps.indexOf(st);
  document.getElementById('b-steps').innerHTML = steps.map((s, i) => `<span class="${si >= i ? 'on' : ''}"></span>`).join('');
  document.getElementById('b-tag').innerHTML = tagFor(b, st);
  if (isShow(b)) { const ss = showStageOf(b); if (SHOW_LIVE.includes(ss)) { document.getElementById('b-tag').innerHTML = ss === 'greenroom' ? '<span class="tag main">Checking in</span>' : '<span class="tag live">Live</span>'; renderShow(b); return; } if (document.getElementById('show')) { force = true; lkLeave(); fsBody(false); } }
  if (!force && st === lastStage && !['voting', 'done'].includes(st)) return;
  lastStage = st;
  const [[f, fy], [s2, sy]] = order(b);
  const paused = b.status === 'paused' ? '<div class="paused">Paused by Battle of Designrs<br><span class="small">Back shortly</span></div>' : '';
  if (st === 'upcoming') {
    let on = false;
    if (S.user) { const { data } = await sb.from('alerts').select('battle_id').eq('battle_id', id).maybeSingle(); on = !!data; }
    el.innerHTML = `<div class="card lime" style="text-align:center;align-items:center"><p class="lbl">Starts in</p><div class="clock" style="font-size:52px" data-end="${new Date(b.starts_at).getTime()}">${fmt(new Date(b.starts_at) - Date.now())}</div><p class="body">${esc(tz(b.starts_at))}</p>
    <div class="vs" style="width:100%"><div class="pc">${photo(S.byId[b.designer_a])}</div><span class="x">VS</span><div class="pc">${photo(S.byId[b.designer_b])}</div></div>
    <button class="btn ${on ? 'ghost' : ''} full" data-act="alert" data-id="${id}" data-on="${on ? 1 : 0}">${on ? 'Reminder set ✓' : 'Remind me'}</button></div>`;
  } else if (st === 'flip') {
    el.innerHTML = `<div class="card" style="text-align:center"><p class="lbl">Coin flip</p><div class="coin">${ini(S.byId[f])}</div><p class="body"><b>${esc(handleOf(f))}</b> goes first.</p><p class="small">Live in <span class="clock" data-end="${stageEnd(b, st)}">${fmt(stageEnd(b, st) - Date.now())}</span></p></div>`;
  } else if (st === 'live1' || st === 'live2') {
    const [d, y] = st === 'live1' ? [f, fy] : [s2, sy], vid = ytId(y), inApp = isAppStream(y);
    el.innerHTML = `${inApp ? '<div id="lkbox"></div>' : `<div class="sframe"><div class="stage">${vid ? `<iframe src="https://www.youtube.com/embed/${encodeURIComponent(vid)}?autoplay=1&mute=1&playsinline=1" title="Live stream" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>` : `<div class="wait">${esc(handleOf(d))}'s stream link isn't in yet.<br>Hang tight.</div>`}${paused}</div><a class="sbar" ${sponsorHref(b)}>${sponsorBar(b)}</a></div>`}
    <div class="between"><span class="badge" style="background:var(--red);color:#fff"><span class="dot" style="background:#fff"></span>LIVE · ${esc(handleOf(d))} · ${st === 'live1' ? '1st' : '2nd'}</span><span class="clock" style="font-size:22px" data-end="${stageEnd(b, st)}">${fmt(stageEnd(b, st) - Date.now())}</span></div>
    <p class="small">Up to 20 minutes for 4 looks. Tap the video for sound. ${st === 'live1' ? 'Then ' + esc(handleOf(s2)) + '.' : 'Then voting opens for 1 hour.'}</p>`;
    if (inApp) lkJoin('battle-' + id, document.getElementById('lkbox'), 'd:' + d); else lkLeave();
  } else {
    if (LK.room) lkLeave();
    const { data: rs } = await sb.rpc('battle_result', { bid: id });
    const r = rs?.[0] || {};
    let mine = null;
    if (S.user) { const { data } = await sb.from('votes').select('choice').eq('battle_id', id).maybeSingle(); mine = data?.choice ?? null; }
    const { data: tot } = await sb.rpc('vote_total', { bid: id });
    const key = JSON.stringify([st, r, mine, tot, b.status]);
    if (!force && key === lastResultKey) return; lastResultKey = key;
    if (st === 'voting' || r.outcome === 'sudden_death') {
      const sd = r.outcome === 'sudden_death', end = sd ? new Date(r.sudden_death_until).getTime() : stageEnd(b, 'voting');
      el.innerHTML = `<div class="card lime">${paused ? '<p class="err">Voting is paused for a moment.</p>' : ''}<div class="between"><p class="lbl lime">${sd ? 'Tie! Sudden death: 10 more minutes' : 'Voting open'}</p><span class="clock" style="font-size:26px" data-end="${end}">${fmt(end - Date.now())}</span></div>
      <div class="vs">${[b.designer_a, b.designer_b].map((d, i) => `<div style="display:flex;flex-direction:column;gap:8px"><div class="pc ${mine === i ? 'on' : ''}">${photo(S.byId[d])}</div><span class="handle">${esc(handleOf(d))}</span>${mine == null ? `<button class="btn sm" data-act="vote" data-id="${id}" data-i="${i}">Vote</button>` : mine === i ? '<span class="tag vote" style="text-align:center">Your vote</span>' : ''}</div>`).join('<span class="x">VS</span>')}</div>
      <p class="small">${mine == null ? 'One vote per person. Results show when voting closes.' : 'Your vote is in. Results show when voting closes.'} ${tot ?? 0} votes so far.</p></div>`;
    } else {
      const t = (r.votes_a ?? 0) + (r.votes_b ?? 0);
      if (r.outcome === 'no_contest') el.innerHTML = `<div class="card"><p class="lbl">No contest</p><p class="body">Only ${t} votes came in, under the 10 needed. No win, no loss, no points.</p></div>`;
      else if (r.outcome === 'no_show') { const W = r.winner_slot === 0 ? b.designer_a : b.designer_b; el.innerHTML = `<div class="card"><p class="lbl">No-show</p><p class="body">${esc(handleOf(b.no_show))} didn't show. ${esc(handleOf(W))} takes the win (+3), ${esc(handleOf(b.no_show))} gets −2.</p></div>`; }
      else {
        const w = r.winner_slot, W = w === 0 ? b.designer_a : b.designer_b, L = w === 0 ? b.designer_b : b.designer_a;
        el.innerHTML = `<div class="card lime"><div class="winner"><p class="lbl lime">Winner · ${esc(b.style)}</p><div class="pc" style="width:150px">${photo(S.byId[W])}</div><div class="big">${esc(handleOf(W))}</div><p class="small">${t} votes${r.outcome === 'coin_flip' ? ' · tied, decided by coin flip' : ''}</p></div>
        ${[b.designer_a, b.designer_b].map((d, i) => { const v = i ? r.votes_b : r.votes_a, p = t ? Math.round(v / t * 100) : 0; return `<div class="between"><span class="handle">${esc(handleOf(d))}</span><span class="bold">${p}% · ${v}</span></div><div class="bar"><i class="${i === w ? 'w' : ''}" style="width:${p}%"></i></div>`; }).join('')}
        <p class="lbl" style="margin-top:6px">Points</p><div class="pts"><span>${esc(handleOf(W))} win</span><b>+3</b><span>${esc(handleOf(L))} showed up</span><b>+1</b></div></div>`;
      }
    }
  }
}

async function loadChat(id) {
  const { data } = await sb.from('chat_messages').select('*').eq('battle_id', id).order('created_at').limit(200);
  S.chat = data || []; drawChat(id);
  S.chatSub = sb.channel('chat-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages', filter: 'battle_id=eq.' + id }, p => {
      if (p.eventType === 'INSERT' && !S.chat.find(m => m.id === p.new.id)) S.chat.push(p.new);
      if (p.eventType === 'UPDATE') { const i = S.chat.findIndex(m => m.id === p.new.id); if (i >= 0) S.chat[i] = p.new; }
      drawChat(id);
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'battles', filter: 'id=eq.' + id }, p => {
      const i = S.battles.findIndex(x => x.id === id); if (i >= 0) S.battles[i] = p.new; renderBattleStage(id, true);
    }).subscribe();
}
function msgMenu(id) {
  const m = S.chat.find(x => String(x.id) === String(id)); if (!m) return;
  sheet(`<p class="lbl">Message from ${esc(m.display_name)}</p><p class="body" style="margin:0">"${esc(m.body)}"</p>
    <button class="btn red full" data-act="reportmsg" data-id="${m.id}">Report this message</button>
    <button class="btn ghost full" data-act="blockuser" data-id="${m.id}">Block ${esc(m.display_name)} (hide their messages)</button>
    <button class="btn ghost full" data-act="close">Cancel</button>`);
}

function drawChat(id) {
  const c = document.getElementById('chat'); if (!c) return;
  let blocked = []; try { blocked = JSON.parse(localStorage.getItem('bod-blocked') || '[]'); } catch {}
  const list = S.chat.filter(m => (!m.removed || isAdmin()) && !blocked.includes(m.user_id));
  c.innerHTML = list.length ? list.map(m => `<div class="msg"${S.user && !isAdmin() && m.user_id !== S.user.id ? ` data-act="msgmenu" data-id="${m.id}" style="cursor:pointer"` : ''}><b>${esc(m.display_name)}</b><span style="${m.removed ? 'opacity:.4;text-decoration:line-through' : ''}">${esc(m.body)}</span>${isAdmin() && !m.removed ? `<button class="rm" data-act="rmchat" data-id="${m.id}">Remove</button>` : ''}</div>`).join('') : '<p class="small">No messages yet. Say something.</p>';
  c.scrollTop = c.scrollHeight; fsChat();
  const say = document.getElementById('say');
  say.innerHTML = S.user ? `<form class="say" id="sayf"><input id="say-t" maxlength="200" placeholder="Chat as ${esc(S.profile?.display_name || 'fan')}" autocomplete="off"><button class="btn sm">Send</button></form>` : '<a class="btn ghost full sm" href="#/me">Sign in to chat and vote</a>';
  const f = document.getElementById('sayf');
  if (f) f.onsubmit = async e => {
    e.preventDefault(); const inp = document.getElementById('say-t'), v = inp.value.trim(); if (!v) return;
    inp.value = '';
    const { error } = await sb.from('chat_messages').insert({ battle_id: id, display_name: S.profile?.display_name || 'fan', body: v });
    if (error) toast(error.message);
  };
}

const SAMPLE_RANKS = {
  'Streetwear': [['@true', 'Los Angeles', 11, 1, '6 win streak'], ['@denimdre', 'Oakland', 9, 3], ['@northside.threads', 'Minneapolis', 8, 3], ['@lowkey.lux', 'Fresno', 7, 4], ['@zay.made.it', 'San Diego', 5, 5], ['@crwn.studio', 'Sacramento', 3, 6]],
  'Avant-garde': [['@maison.vela', 'Los Angeles', 10, 2, '4 win streak'], ['@odd.form', 'San Francisco', 8, 3], ['@inksilk', 'Long Beach', 7, 3], ['@brutal.drape', 'Minneapolis', 6, 5], ['@sculpt.wear', 'Oakland', 4, 5], ['@neon.hem', 'San Jose', 2, 7]],
  'Vintage / Thrift': [['@rerun.supply', 'Oakland', 12, 2, '5 win streak'], ['@thriftgod.tay', 'Los Angeles', 9, 4], ['@second.wind', 'St. Paul', 8, 4], ['@patchwork.pete', 'Fresno', 6, 5], ['@flip.vintage', 'San Diego', 5, 6], ['@goodwill.hunter', 'Sacramento', 2, 7]]
};
const RANK_PIC = { '@true': 'img/av-true.jpg', '@denimdre': 'img/av-denimdre.jpg', '@northside.threads': 'img/av-brutal.jpg', '@inksilk': 'img/av-inksilk.jpg' };
function rankChartCard(top3) {
  if (top3.length < 2) return '';
  const max = Math.ceil(Math.max(...top3.map(x => x.pts)) / 10) * 10 || 10;
  const ticks = []; for (let v = max; v >= 0; v -= 10) ticks.push(v);
  const bars = top3.map((x, i) => `<div class="rbcol" title="${esc(x.h)}: ${x.pts} points (${x.w}–${x.lo})"><div class="rbtrack"><div class="rbbar${i ? '' : ' first'}" style="height:${x.pts / max * 100}%"><span class="rbv">${x.pts}</span></div></div></div>`).join('');
  const names = top3.map((x, i) => `<div class="rbname">${RANK_PIC[x.h] ? `<img src="${RANK_PIC[x.h]}?v=2" alt="">` : ''}<span><b>#${i + 1}</b> ${esc(x.h)}</span></div>`).join('');
  return `<div class="card rchart"><div class="between" style="align-items:flex-end"><span><p class="lbl lime" style="margin:0">Points race</p><b style="font-size:16px">Top 3 · total points</b></span><span class="small">Season 1</span></div>
  <div class="rbplot" role="img" aria-label="Bar chart of total points. ${top3.map(x => esc(x.h) + ' ' + x.pts).join(', ')}."><div class="rbaxis">${ticks.map(v => `<span>${v}</span>`).join('')}</div><div class="rbarea" style="--rows:${ticks.length - 1}">${bars}</div></div>
  <div class="rbnames">${names}</div></div>`;
}
function sampleRanks(style) {
  const l = (SAMPLE_RANKS[style] || []).map(([h, c, w, lo, streak]) => ({ h, c, w, lo, streak, pts: w * 3 + lo }));
  if (!l.length) return '';
  const [top, ...rest] = l.slice(0, 3);
  const ini2 = h => RANK_PIC[h] ? `<img src="${RANK_PIC[h]}?v=2" alt="" style="width:100%;height:100%;object-fit:cover">` : h.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase();
  return `<div class="card dash" style="gap:6px"><p class="lbl lime">Sample rankings</p><p class="small" style="margin:0">A quick look at the top 3. Real designers show up here once battles start.</p><a class="btn ghost sm full" href="#/me">Apply as a designer</a></div>
  <div class="testzone">${rankChartCard([top, ...rest])}<div class="title">Best ${esc(style)} Designer: ${top.h}</div>
  <div class="card lime" style="flex-direction:row;align-items:center;gap:14px"><span class="av top" style="width:64px;height:64px;font-size:24px">${ini2(top.h)}</span><span style="flex:1;min-width:0"><b style="font-size:17px">${top.h}</b><br><span class="small">${top.w}–${top.lo} · ${top.c} · ${top.streak}</span></span><span class="big tlime" style="font-size:30px;text-align:right">${top.pts}<small class="small" style="display:block;font-family:Inter">pts</small></span></div>
  ${rest.map((x, i) => `<div class="rk"><span class="n">${i + 2}</span><span class="av">${ini2(x.h)}</span><span><span class="handle">${x.h}</span><br><span class="small">${x.w}–${x.lo} · ${x.c}</span></span><span class="p">${x.pts}<small>pts</small></span></div>`).join('')}
  <div class="testmark" aria-hidden="true"><span>SAMPLE</span><span>SAMPLE</span></div></div>`;
}

async function viewRankings() {
  const { data } = await sb.rpc('standings');
  const st = Object.fromEntries((data || []).map(r => [r.designer_id, r]));
  const list = S.designers.filter(d => d.style === S.rstyle).map(d => ({ d, s: st[d.id] || { wins: 0, losses: 0, points: 0 } })).sort((a, b) => b.s.points - a.s.points || b.s.wins - a.s.wins);
  return `<h1>RANKINGS</h1><p class="small">Season 1 · points reset every 3 months</p>
  <div class="wrap">${STYLES.map(s => `<button class="pill" data-act="rstyle" data-s="${esc(s)}" aria-pressed="${S.rstyle === s}">${esc(s)}${TEST_STYLES[s] ? '' : ' <span class="soon">Coming soon</span>'}</button>`).join('')}</div>
  ${list.length ? `${list[0].s.points > 0 ? `<div class="title">Best ${esc(S.rstyle)} Designer: ${esc(list[0].d.name)}</div>` : ''}
  ${list.map((x, i) => `<a class="rk" href="#/d/${encodeURIComponent(x.d.handle)}"><span class="n">${i + 1}</span><span class="av ${i || !x.s.points ? '' : 'top'}">${S.posts[x.d.id]?.[0] ? `<img src="${esc(S.posts[x.d.id][0].image_url)}" alt="">` : ini(x.d)}</span><span><span class="handle">${esc(x.d.name)}</span><br><span class="small">${x.s.wins}–${x.s.losses} · ${esc(x.d.city)}</span></span><span class="p">${x.s.points}<small>pts</small></span></a>`).join('')}`
    : !TEST_STYLES[S.rstyle] ? `<div class="card dash"><p class="lbl lime">Coming soon</p><p class="body" style="margin:0">${esc(S.rstyle)} battles open after the test. The test is Streetwear only.</p></div>` : sampleRanks(S.rstyle)}
  <details class="card help"><summary><b>How points work</b></summary><div class="pts"><span>Win</span><b>+3</b><span>Loss (you showed up)</span><b>+1</b><span>Beat someone ranked higher</span><b>+2</b><span>No-show</span><b>−2</b></div><p class="small">Battling the same designer counts once a month. Under 10 votes is a no contest. Ties get 10 more minutes, then a coin flip. The upset bonus and once-a-month rule switch on after the test.</p></details>`;
}

function viewDesigners() {
  const groups = STYLES.map(s => [s, S.designers.filter(d => d.style === s)]).filter(([, l]) => l.length);
  return `<div class="seg"><a class="on" href="#/designers">Designers</a><a class="sw" href="#/host" aria-label="Switch to Hosts">⇄ Switch</a><a href="#/host">Hosts</a></div><h1>DESIGNERS</h1><p class="small">Approved designers only. Tap one to see their page.</p>
  ${groups.length ? '' : viewProfilePreview('embed')}
  ${groups.length ? '' : '<div class="card dash"><p class="body" style="margin:0">No approved designers yet. The first 2 get picked for test day.</p><a class="btn full" href="#/me">Apply as a designer</a></div>'}
  ${groups.map(([s, l]) => `<p class="lbl">${esc(s)}</p>${l.map(d => `<a class="rk np" href="#/d/${encodeURIComponent(d.handle)}"><span class="av">${S.posts[d.id]?.[0] ? `<img src="${esc(S.posts[d.id][0].image_url)}" alt="">` : ini(d)}</span><span><span class="handle">${esc(d.name)}</span><br><span class="small">${esc(d.handle)} · ${esc(d.city)}</span></span><span></span></a>`).join('')}`).join('') || '<div class="card dash"><p class="body">No approved designers yet.</p></div>'}
  <div class="card" style="gap:4px"><p class="lbl lime">Coming after the test</p>
  ${[['#/challenge', '⚔', 'Challenge a designer', '1v1 battles in your style'], ['#/profile', '👤', 'Designer &amp; host pages', 'See what profiles will look like']].map(([h, i, t, d]) => `<a class="mrow" href="${h}"><span class="mi">${icon(i)}</span><span><b>${t}</b><br><span class="small">${d}</span></span><span class="tlime">›</span></a>`).join('')}</div>`;
}

async function viewDesigner(handle) {
  const d = S.designers.find(x => x.handle === handle);
  if (!d) return '<a class="back" href="#/designers">← Designers</a><p class="body">Designer not found.</p>';
  const [{ data: st }, { data: fc }] = await Promise.all([sb.rpc('standings'), sb.rpc('follower_count', { did: d.id })]);
  const all = (st || []); const me = all.find(r => r.designer_id === d.id) || { wins: 0, losses: 0, points: 0 };
  const same = S.designers.filter(x => x.style === d.style).map(x => ({ x, p: (all.find(r => r.designer_id === x.id) || { points: 0 }).points })).sort((a, b) => b.p - a.p);
  const rank = same.findIndex(y => y.x.id === d.id) + 1;
  let following = false;
  if (S.user) { const { data } = await sb.from('follows').select('designer_id').eq('designer_id', d.id).maybeSingle(); following = !!data; }
  const mine = S.myDesigner?.id === d.id, posts = S.posts[d.id] || [];
  const social = d.social ? (/^https?:\/\//.test(d.social) ? d.social : null) : null;
  return `<a class="back" href="#/designers">← Designers</a>
  <div class="prof"><div class="av ${rank === 1 && me.points > 0 ? 'top' : ''}">${posts[0] ? `<img src="${esc(posts[0].image_url)}" alt="">` : ini(d)}</div><div><h1 style="font-size:28px">${esc(d.name.toUpperCase())}</h1><p class="small">${esc(d.handle)} · ${esc(d.city)}</p><div class="wrap" style="margin-top:8px"><span class="tag main">${esc(d.style)}</span><span class="tag">${fc ?? 0} viewers</span></div></div></div>
  <div class="stats"><div><b>${me.wins}–${me.losses}</b><span>Record</span></div><div><b>${me.points}</b><span>Points</span></div><div><b>#${rank}</b><span>${esc(d.style)}</span></div></div>
  ${mine ? `<label class="btn full" for="newpost">Add an outfit</label><input type="file" id="newpost" accept="image/*" hidden>` : `<div class="wrap"><button class="btn ${following ? 'ghost' : ''}" style="flex:1" data-act="follow" data-id="${d.id}" data-on="${following ? 1 : 0}">${following ? 'Updates on ✓' : 'Get updates'}</button><button class="btn ghost" style="flex:1" disabled>Challenge</button></div><p class="small">Challenges open after the test.</p>`}
  ${d.social ? `<div class="wrap">${social ? `<a class="tag" href="${esc(social)}" target="_blank" rel="noopener">Socials</a>` : `<span class="tag">${esc(d.social)}</span>`}</div>` : ''}
  <div class="grid">${posts.map(p => `<div class="pc"><img src="${esc(p.image_url)}" alt="" loading="lazy">${p.is_battle ? '<span class="bb">Battle</span>' : ''}</div>`).join('') || '<p class="small">No posts yet.</p>'}</div>`;
}

const SPAM_TIP = `<div class="card" style="border-color:#F5C542;gap:6px"><p class="lbl" style="color:#F5C542">Check your spam folder</p><p class="small" style="margin:0;color:var(--soft)">Our sign-in email sometimes lands in <b>Spam</b> or <b>Junk</b>. If it does, open it and tap <b>"Not spam"</b> (Gmail) or <b>"Move to Inbox"</b> (iPhone Mail) first. Then the sign-in link and code will work, and our next emails will go to your inbox.</p></div>`;
function spamPop(em) {
  document.querySelector('.pop')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="pop" data-act="popclose" data-overlay="1" role="dialog" aria-modal="true" aria-label="Check your email"><div class="box">
    <button class="x" data-act="popclose" aria-label="Close">×</button>
    <div class="in" style="padding-top:26px;text-align:left"><h2 style="font-size:30px;text-align:center">CHECK YOUR EMAIL</h2>
    <p class="body" style="text-align:center">We sent a sign-in link and code to <b>${esc(em)}</b>.</p>
    <ol class="body" style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:8px">
    <li>Open your email. Not there? Check <b>Spam</b> or <b>Junk</b>.</li>
    <li>If it's in spam, tap <b>"Not spam"</b> or <b>"Move to Inbox"</b> first, so the link works.</li>
    <li>Tap the link, or type the 6-digit code back here.</li></ol>
    <button class="btn full" data-act="popclose">Got it</button></div></div></div>`);
}
const moreList = () => `<div class="card" style="gap:4px"><p class="lbl">More</p>
  ${[['#/help', 'How to use the app', 'Quick guide and support'], ['#/about', 'About Battle of Designrs', 'The platform and the rules'], ['#/partner', 'Sponsors &amp; investors', 'Get in touch'], ['#/terms', 'Terms', ''], ['#/privacy', 'Privacy', '']].map(([h, t, d]) => `<a class="mrow" href="${h}"><span><b>${t}</b>${d ? `<br><span class="small">${d}</span>` : ''}</span><span class="tlime">›</span></a>`).join('')}</div>`;
const FOUNDING_BONUS = 500;
const FRIEND_REWARD = 50, FRIEND_BONUS = 25, FRIEND_CAP = 20;
async function claimRef() {
  if (!S.user) return; let code = null; try { code = localStorage.getItem('bod-ref'); } catch {} if (!code) return;
  const { data, error } = await sb.rpc('claim_referral', { p_code: code });
  if (error || data === 'unconfirmed') return; // try again after they confirm
  try { localStorage.removeItem('bod-ref'); } catch {}
  if (data === 'ok') setTimeout(() => toast(`You joined with an invite. ◎ ${FRIEND_BONUS} bonus tokens are waiting for you.`), 800);
}
async function inviteCard() {
  const [{ data: code }, { data: st }] = await Promise.all([sb.rpc('my_ref_code'), sb.rpc('my_referral_stats')]);
  if (!code) return '';
  const s2 = st?.[0] || { friends: 0, earned: 0, tokens: 0 }, link = `battleofdesignrs.com/#/r/${code}`;
  const pend = S.wallet?.balance ?? s2.tokens;
  return `<div class="card invite"><p class="lbl lime" style="margin:0">Invite friends, earn tokens</p>
  <p class="body" style="margin:0">Share your link. You get <b class="tlime">◎ ${FRIEND_REWARD}</b> for every friend who signs up and confirms their email (up to ${FRIEND_CAP} friends). They get <b class="tlime">◎ ${FRIEND_BONUS}</b> too.</p>
  <div class="invlink"><span>${esc(link)}</span></div>
  <div style="display:flex;gap:8px"><button class="btn sm" style="flex:1" data-act="copyref" data-link="https://${esc(link)}">Copy link</button><button class="btn sm ghost" style="flex:1" data-act="shareref" data-link="https://${esc(link)}">Share</button></div>
  <div class="invstats"><span><b>${s2.friends}</b><br><span class="small">friend${s2.friends === 1 ? '' : 's'} joined</span></span><span><b class="tlime">◎ ${s2.earned}</b><br><span class="small">earned from invites</span></span><span><b>◎ ${pend}</b><br><span class="small">your tokens</span></span></div>
  <p class="small" style="margin:0">Tokens land in your account when the Viewer Store opens.</p></div>`;
}
const foundingPitch = () => `<div class="fpitch"><span class="fcrest sm" aria-hidden="true">♛</span><span><b>Be a Founding Viewer.</b> The first ${FAN_GOAL.toLocaleString()} to sign up get the Founding badge forever, plus <b class="tlime">◎ ${FOUNDING_BONUS} bonus tokens</b> when the Viewer Store opens.</span></div>`;
function foundingCard() {
  const n = S.founding; if (!n || n > FAN_GOAL) return '';
  return `<div class="card fbadge"><span class="fcrest" aria-hidden="true">♛</span><span style="flex:1;min-width:0"><p class="lbl lime" style="margin:0">Founding Viewer</p><span class="big" style="font-size:34px;line-height:1">#${String(n).padStart(3, '0')}<span style="font-size:16px;color:var(--muted)"> of ${FAN_GOAL.toLocaleString()}</span></span><br><span class="small">Your badge is yours forever. <b class="tlime">◎ ${FOUNDING_BONUS} bonus tokens</b> land in your account when the Viewer Store opens.</span></span></div>`;
}
async function viewMe() {
  if (!S.user) return `<h1>SIGN UP OR SIGN IN</h1><p class="body"><b>Viewers:</b> sign up to watch, vote and chat on battle day.<br><b>Designers:</b> sign up first, then the application form shows up right here.</p><p class="small">We'll email you a sign-in link. No password.</p>
  ${S.signup?.full_now ? '' : foundingPitch()}
  ${SPAM_TIP}
  <form id="signin" class="card"><div class="field"><label for="em">Email</label><input id="em" type="email" required autocomplete="email" placeholder="you@email.com"></div><label class="small" style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="optin" style="width:22px;height:22px;accent-color:var(--lime);flex:none"> Email me battle updates (test day, designers, results). Unsubscribe anytime.</label>
  ${S.signup?.full_now ? `<div class="card" style="border-color:var(--red);gap:6px;margin:0"><p class="lbl red">Sign-ups are full</p><p class="small" style="margin:0;color:var(--soft)">All ${FAN_GOAL} spots for test day are taken. <b>Already signed up?</b> Just enter your email to sign in. <b>Got an invite code?</b> Enter it below.</p></div>
  <div class="field"><label for="inv">Invite code (only if you're new)</label><input id="inv" autocapitalize="characters" maxlength="20" placeholder="ABC123"></div>` : ''}
  <label class="small" style="display:flex;gap:10px;align-items:flex-start;min-height:44px"><input type="checkbox" id="agree" required style="width:22px;height:22px;accent-color:var(--lime);flex:none;margin-top:1px"> <span>I'm 13 or older and I agree to the <a href="#/terms">Terms</a> and <a href="#/privacy">Privacy Policy</a>.</span></label>
  <button class="btn full">Email me a sign-in link</button>
  <div id="ts-box"></div><p class="small" id="sent"></p></form>
  <form id="codef" class="card" style="display:none"><p class="body">Using the app from your home screen? Type the 6-digit code from the email here instead of tapping the link.</p>
  <div class="field"><label for="code">Code from the email</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></div>
  <button class="btn full">Sign in with code</button><p class="err" id="code-err"></p></form>
  <div class="card" style="gap:8px"><p class="small" style="margin:0;text-align:center">or</p><button class="btn full" data-act="gsignin" style="background:#fff;color:#111">${GOOGLE_G} Continue with Google</button><p class="small" style="margin:0;text-align:center">By continuing, you confirm you're 13 or older and agree to the <a href="#/terms">Terms</a> and <a href="#/privacy">Privacy Policy</a>.</p></div>${moreList()}`;
  const { data: apps } = await sb.from('applications').select('*').eq('user_id', S.user.id).order('created_at', { ascending: false }).limit(1);
  const app = apps?.[0];
  const { data: fl } = await sb.from('follows').select('designer_id');
  let designerBlock = '';
  if (S.myDesigner) designerBlock = `<div class="card lime"><p class="lbl lime">You're an approved designer</p><a class="btn full" href="#/d/${encodeURIComponent(S.myDesigner.handle)}">View my page</a></div>`;
  else if (app && app.status === 'pending') designerBlock = myVoteCard(app) + `<div class="card"><p class="lbl">Submission sent</p><p class="body">We review every application and will get back to you if you made it. Check back here for the result.</p></div>`;
  else designerBlock = `${app?.status === 'declined' ? '<div class="card"><p class="lbl">Not this time</p><p class="body">Your last submission wasn\'t approved. You can apply again with new pieces.</p></div>' : ''}${applyForm()}`;
  return `${isAdmin() ? '<a class="btn full" href="#/admin">Open admin panel</a>' : ''}
  <h1>${esc((S.profile?.display_name || 'You').toUpperCase())}</h1><p class="small">${esc(S.user.email)}</p>
  <form id="namef" class="say"><input id="dn" maxlength="24" value="${esc(S.profile?.display_name || '')}" aria-label="Display name"><button class="btn sm">Save name</button></form>
  <p class="small">This is the name people see in chat.</p>
  ${foundingCard()}
  ${await inviteCard()}
  <div class="card"><div class="between"><div><p class="bold">Battle updates by email</p><p class="small">Test day, the designers, results.</p></div><button class="btn sm ${S.profile?.wants_updates ? 'ghost' : ''}" data-act="updates" data-on="${S.profile?.wants_updates ? 1 : 0}">${S.profile?.wants_updates ? 'On ✓' : 'Turn on'}</button></div></div>
  <div class="card"><p class="lbl">Your updates</p>${(fl || []).length ? fl.map(f => S.byId[f.designer_id]).filter(Boolean).map(d => `<a class="rk np" href="#/d/${encodeURIComponent(d.handle)}"><span class="av">${ini(d)}</span><span class="handle">${esc(d.name)}</span><span></span></a>`).join('') : '<p class="small">Tap Get updates on a designer page to keep up with their battles.</p>'}</div>
  ${designerBlock}
  ${isStandalone() ? '' : '<button class="btn full" data-act="getapp">Get the app on your phone</button>'}
  ${moreList()}
  <button class="btn ghost full" data-act="signout">Sign out</button>`;
}
function applyForm() {
  return `<h1 style="font-size:26px">APPLY AS A DESIGNER</h1><p class="body">We're picking 2 designers for the test. Send 4 pieces you've made. We review every application and will get back to you if you made it.</p>
  <form id="af" style="display:flex;flex-direction:column;gap:14px">
  <div class="field"><span class="l">4 pieces</span><div class="slots">${S.photos.map((p, i) => `<label class="slot" for="ph${i}">${p ? `<img src="${esc(p.preview)}" alt="">` : '+'}</label><input type="file" accept="image/*" id="ph${i}" data-i="${i}" hidden>`).join('')}</div></div>
  <div class="field"><label for="a-name">Designer or brand name</label><input id="a-name" required maxlength="40"></div>
  <div class="field"><label for="a-h">Handle</label><input id="a-h" required maxlength="30" placeholder="@yourbrand"></div>
  <div class="field"><label for="a-social">Instagram or TikTok link</label><input id="a-social" required maxlength="120" placeholder="https://instagram.com/yourbrand"></div>
  <div class="field"><label for="a-city">City</label><input id="a-city" required maxlength="40"></div>
  <div class="field"><label for="a-style">Style</label><select id="a-style">${STYLES.map(s => TEST_STYLES[s] ? `<option>${s}</option>` : `<option disabled>${s} (coming soon)</option>`).join('')}</select></div>
  <label class="small" style="display:flex;gap:10px;align-items:flex-start;min-height:44px"><input type="checkbox" id="a-agree" required style="width:22px;height:22px;accent-color:var(--lime);flex:none;margin-top:1px"> <span>I'm 18 or older, these are my own original pieces, and I agree to the <a href="#/designer-agreement">Designer Agreement</a>.</span></label>
  <button class="btn full" id="af-btn">Send submission</button><p class="err" id="af-err"></p></form>`;
}

async function viewAdmin() {
  if (!isAdmin()) return '<p class="body">Admins only.</p>';
  const { data: apps } = await sb.from('applications').select('*').eq('status', 'pending').order('created_at');
  const { data: inq } = await sb.from('inquiries').select('*').order('created_at', { ascending: false }).limit(50);
  const { data: set } = await sb.from('app_settings').select('*').eq('id', 1).maybeSingle();
  const { data: spikesRaw } = await sb.rpc('vote_spikes'); const spikes = spikesRaw || [];
  const { data: reps } = await sb.from('chat_reports').select('message_id, created_at, chat_messages(id, body, display_name, removed, battle_id)').order('created_at', { ascending: false }).limit(100);
  const repList = Object.values((reps || []).reduce((o, r) => { if (r.chat_messages && !r.chat_messages.removed) { (o[r.message_id] ||= { m: r.chat_messages, n: 0 }).n++; } return o; }, {}));
  const stats = {}; await Promise.all(S.battles.filter(b => b.live_at).map(async b => { const { data } = await sb.rpc('battle_stats', { bid: b.id }); stats[b.id] = data?.[0]; }));
  const opts = S.designers.map(d => `<option value="${d.id}">${esc(d.handle)} · ${esc(d.style)}</option>`).join('');
  const local = iso => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  return `<a class="back" href="#/me">← Me</a><h1>ADMIN</h1><p class="small">Behind the scenes. Only you see this.</p>
  <div class="card"><div class="between"><p class="lbl lime">Activity · live</p><span class="small">updates every 15s</span></div><div id="activity"><p class="small">Loading…</p></div></div>
  <div class="card"><div class="between"><p class="lbl lime">Game stats · Threads of Deception</p><span class="small">your plays aren't counted</span></div><div id="gamestats"><p class="small">Loading…</p></div></div>
  <a class="btn ghost full" href="#/golive">Go live (only you)</a>
  <div class="stats"><div><b>${S.counts?.fans ?? 0}/${FAN_GOAL}</b><span>Viewers signed up</span></div><div><b>${S.counts?.designers ?? 0}/2</b><span>Designers</span></div><div><b>${(apps || []).length}</b><span>To review</span></div></div>
  <div class="card"><p class="lbl lime">Email updates</p><p class="body">Copy the emails of everyone who said yes to battle updates, then paste them into your newsletter tool (Mailchimp, Brevo or Kit). Only email people on this list.</p><button class="btn full" data-act="copylist">Copy update list</button></div>
  <p class="lbl">Battles</p>
  ${S.battles.map(b => { const st = stageOf(b); return `<div class="card"><div class="between"><span class="bold">${esc(b.style)} · ${esc(day(b.starts_at))} ${esc(time(b.starts_at))}</span>${tagFor(b, st)}</div>
    ${stats[b.id] ? `<p class="small" style="margin:0;color:var(--lime)">Viewers: ${stats[b.id].viewers} · watching now: ${stats[b.id].watching_now} · avg ${stats[b.id].avg_minutes} min</p>` : ''}
    <p class="small">${esc(handleOf(b.designer_a))} vs ${esc(handleOf(b.designer_b))} · first: ${esc(handleOf(b.first_slot ? b.designer_b : b.designer_a))}${(b.extra_live1 || b.extra_live2 || b.extra_vote) ? ` · extra time: +${b.extra_live1 + b.extra_live2 + b.extra_vote} min` : ''}${b.status === 'paused' ? ' · <b style="color:var(--red)">Paused</b>' : ''}</p>
    <div class="field"><label for="st-${b.id}">Start time</label><input id="st-${b.id}" type="datetime-local" value="${local(b.starts_at)}"></div>
    <div class="field"><label for="sp-${b.id}">Sponsor on the red stream frame</label><input id="sp-${b.id}" value="${esc(b.sponsor)}" maxlength="60" placeholder="e.g. EXPENSIVE PARADISE · @expensiveparadise"></div>
    ${isShow(b) ? `<p class="small" style="margin:0">In-app show · ready: ${b.ready_a ? '✓' : '…'} ${esc(handleOf(b.designer_a))}, ${b.ready_b ? '✓' : '…'} ${esc(handleOf(b.designer_b))}${b.live_at ? ' · started' : ''}</p>` : ''}
    <div class="wrap"><button class="btn sm" data-act="savebattle" data-id="${b.id}">Save</button><a class="btn ghost sm" href="#/battle/${b.id}">Watch</a>${isShow(b) && st !== 'done' ? `${b.live_at ? '' : `<button class="btn sm" data-act="shstart" data-id="${b.id}">Start show now</button>`}<button class="btn ghost sm" data-act="shreset" data-id="${b.id}">Reset show</button>` : ''}
    ${['live1', 'live2', 'voting'].includes(st) ? `<button class="btn sm" data-act="plus5" data-id="${b.id}" data-st="${st}">+5 min ${st === 'voting' ? 'voting' : 'for ' + esc(handleOf((st === 'live1' ? order(b)[0] : order(b)[1])[0]))}</button>` : ''}
    ${st !== 'done' && st !== 'upcoming' ? `<button class="btn ghost sm" data-act="pause" data-id="${b.id}">${b.status === 'paused' ? 'Resume' : 'Pause'}</button><button class="btn red sm" data-act="endb" data-id="${b.id}">End battle</button>` : ''}
    ${st !== 'done' ? `<button class="btn ghost sm" data-act="noshow" data-id="${b.id}" data-d="${b.designer_a}">${esc(handleOf(b.designer_a))} no-show</button><button class="btn ghost sm" data-act="noshow" data-id="${b.id}" data-d="${b.designer_b}">${esc(handleOf(b.designer_b))} no-show</button>` : ''}
    ${st === 'upcoming' ? `<button class="btn ghost sm" data-act="delb" data-id="${b.id}">Delete</button>` : ''}</div></div>`; }).join('') || '<p class="small">No battles yet.</p>'}
  <form class="card" id="newb"><p class="lbl lime">New battle</p>
  ${S.designers.length < 2 ? '<p class="small">Approve at least 2 designers first.</p>' : `
  <div class="field"><label for="nb-a">Designer 1</label><select id="nb-a">${opts}</select></div>
  <div class="field"><label for="nb-b">Designer 2</label><select id="nb-b">${opts}</select></div>
  <div class="field"><label for="nb-t">Start time (your time zone)</label><input id="nb-t" type="datetime-local" required></div>
  <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="nb-main" style="width:20px;height:20px;accent-color:var(--lime)"> Main event</label>
  <button class="btn full">Create battle</button><p class="small">The coin flip is decided when the battle is created and revealed when it starts.</p>`}</form>
  ${set ? `<div class="card"><p class="lbl lime">Test day sign-ups</p>
    <p class="small" style="margin:0">Real sign-ups: <b style="color:var(--ink)">${S.counts?.fans ?? 0}</b>. Public sign-ups close at <b style="color:var(--ink)">${set.signup_cap ?? 'no limit'}</b>, and then the app shows ${FAN_GOAL}/${FAN_GOAL}. Battles are members only.</p>
    <p class="small" style="margin:0">Friends &amp; family code: <b style="color:var(--lime);font-size:16px">${esc(set.invite_code || '')}</b> · used ${set.invite_used}/${set.invite_max}</p>
    <div class="field"><label for="set-cap">Close public sign-ups at (leave empty for no limit)</label><input id="set-cap" type="number" min="0" value="${set.signup_cap ?? ''}"></div>
    <div class="field"><label for="set-code">Friends &amp; family code</label><input id="set-code" maxlength="20" value="${esc(set.invite_code || '')}"></div>
    <label class="small" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="set-vote" ${set.voting_open !== false ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--lime)"> Fan voting open</label>
    <button class="btn sm" data-act="savesettings">Save</button></div>` : ''}
  ${spikes.length ? `<div class="card"><p class="lbl lime">Fan vote · watch for spikes</p>${spikes.map(r => `<div class="between"><span>${esc(r.name)} <span class="small">(${esc(r.code)})</span></span><span class="small" style="color:${r.last10 >= 20 ? 'var(--red)' : 'var(--soft)'}"><b>${r.total}</b> total · ${r.last10} in last 10 min${r.last10 >= 20 ? ' ⚠' : ''}</span></div>`).join('')}<p class="small" style="margin:0">Red means a lot of votes came in fast. Check them before you pick finalists.</p></div>` : ''}
  <p class="lbl">Reported chat messages · ${repList.length}</p>
  ${repList.map(({ m, n }) => `<div class="card"><div class="between"><b>${esc(m.display_name)}</b><span class="tag live">${n} report${n > 1 ? 's' : ''}</span></div><p class="body" style="margin:0">"${esc(m.body)}"</p><div class="wrap"><button class="btn red sm" data-act="rmrep" data-id="${m.id}">Remove message</button><button class="btn ghost sm" data-act="dismissrep" data-id="${m.id}">Dismiss</button></div></div>`).join('') || '<p class="small">No reports.</p>'}
  <p class="lbl">Sponsor &amp; investor messages · ${(inq || []).length}</p>
  ${(inq || []).map(q => `<div class="card"><div class="between"><span class="bold">${esc(q.name)}${q.company ? ' · ' + esc(q.company) : ''}</span><span class="tag main">${esc(q.kind)}</span></div><p class="small">${esc(day(q.created_at))} · <a href="mailto:${encodeURIComponent(q.email)}">${esc(q.email)}</a></p><p class="body" style="white-space:pre-wrap">${esc(q.message)}</p></div>`).join('') || '<p class="small">No messages yet.</p>'}
  <p class="lbl">Submissions · ${(apps || []).length} waiting</p>
  ${(apps || []).map(a => `<div class="card"><div class="between"><div><div class="bold">${esc(a.name)}</div><div class="small">${esc(a.handle)} · ${esc(a.city)}</div></div><span class="tag main">${esc(a.style)}</span></div>
    <div class="slots">${a.photos.map(p => `<a class="pc" style="aspect-ratio:1" href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt=""></a>`).join('')}</div>
    <p class="small">${esc(a.social)}</p>
    <div class="wrap"><button class="btn sm" data-act="decide" data-id="${a.id}" data-ok="1">Approve</button><button class="btn ghost sm" data-act="decide" data-id="${a.id}" data-ok="0">Decline</button></div></div>`).join('') || '<p class="small">All caught up.</p>'}
  <p class="small">Chat: open a battle and tap Remove on a message.</p>`;
}

// ---------- release plan (phases) ----------
const PHASES = [
  ['Phase 1', 'Reach 1,000 viewers', 'Sign up free and claim your spot. When we hit 1,000 viewers, we unlock the test run: 2 Streetwear designers, 1 live 1v1 battle.'],
  ['Test 1', 'The first 1v1 battle', 'Our first live 1v1 battle, so everyone can see how 1v1 battles work. Members only: only the 1,000 viewers who signed up can watch, chat and vote.'],
  ['Phase 2', 'Open to viewers · Invite only for creators', 'After the test run, viewers can keep signing up free. Designers and hosts (brands, boutiques and stores) join by invitation. Sign up for an invitation to be next in line.'],
];
function phaseNow() { return S.signup?.full_now ? 1 : 0; } // 0 = Phase 1 now, 1 = Phase 2 next
const phaseRows = () => `${PHASES.map(([n, t, d], i) => { const st = i < phaseNow() ? 'done' : i === phaseNow() ? 'now' : 'next'; return `<div class="phase ${st}"><span class="pdot">${st === 'done' ? '✓' : i + 1}</span><div><p class="small" style="margin:0;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:${st === 'now' ? 'var(--lime)' : 'var(--muted)'}">${n}${st === 'now' ? ' · We are here' : ''}</p><b style="font-size:16px">${t}</b><p class="small" style="margin:2px 0 0;color:var(--soft)">${d}</p></div></div>`; }).join('')}`;
const phasesCard = () => `<div class="card" style="gap:12px"><p class="lbl lime">How we're releasing the app</p>
  ${phaseRows()}
  </div>`;

function viewAbout() {
  return `<a class="back" href="#/">← Home</a><h1>WHAT IS BATTLE OF DESIGNRS?</h1>
  <a class="btn ghost full" href="#/help">How to use the app ›</a>
  <p class="slogan"><span>Not everyone makes the cut.</span></p>
  <p class="body">Battle of Designrs is a platform for live fashion design battles. Designers face off 1v1 and show their work live, viewers watch, chat and vote, and the winners climb the rankings for the title of best designer in their style.</p>
  ${phasesCard()}
  <div class="card"><p class="lbl lime">The platform</p>
  <ul class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li><b>For designers:</b> challenge another designer to a face-off, build your page, earn points and grow your following.</li>
  <li><b>For clothing brands, boutiques and stores:</b> host your own designer battles, online or as a live event, including full tournament brackets. Find new talent, bring a crowd and give your winner whatever prize you choose, like a spot in your shop, cash or gear. <a href="#/host">See hosting plans</a></li>
  <li><b>For viewers:</b> watch live, chat, vote and follow the designers you believe in.</li></ul></div>
  <div class="card dash"><p class="lbl lime">The test: our first example</p><p class="body">Before the platform opens, we're running a test: 2 Streetwear designers, 1 live 1v1 battle, one day. It shows exactly how a battle on the platform works, from the coin flip to the final vote. Once it's done, the same tools open up for designers to set up their own face-offs and for brands and stores to host their own events.</p>
  <p class="small">Test day unlocks at ${FAN_GOAL} viewers and 2 designers.</p></div>
  <h2 style="font-size:26px;margin-top:6px">HOW THE TEST WORKS</h2>
  <p class="small" style="border:1px dashed #444;border-radius:10px;padding:8px 12px">Rules are subject to change as we work out the testing phase. We'll post any updates here.</p>
  <div class="card"><p class="lbl lime">A battle, start to finish</p>
  <ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>Battles are scheduled ahead of time, so set a reminder.</li>
  <li>Both designers check in and tap READY, then a 20-second countdown starts the show.</li>
  <li>Each designer introduces themselves and their brand (90 seconds each).</li>
  <li>A coin flip, and the winner picks whether to go first or second.</li>
  <li>Each designer takes the full screen for up to 20 minutes to show 4 pieces they made, with a 2-minute break in between.</li>
  <li>Both come back for a 30-second final word each.</li>
  <li>Voting stays open for 1 hour after the battle, so people who missed it live can still vote.</li>
  <li>The winner is revealed and points are added to the rankings.</li></ol></div>
  <div class="card"><p class="lbl lime">Voting rules</p>
  <ul class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>Sign in to vote. One vote per person per battle.</li>
  <li>Under 10 votes, it's a no contest: no win, no loss.</li>
  <li>A tie gets 10 more minutes of voting, then a coin flip decides it.</li></ul></div>
  <div class="card"><p class="lbl lime">Points</p><div class="pts"><span>Win</span><b>+3</b><span>Loss (you showed up)</span><b>+1</b><span>No-show</span><b>−2</b></div>
  <p class="small">Each style has its own ranking: Streetwear, Avant-garde, Vintage / Thrift, and Luxury after the test. Seasons reset every 3 months, and the #1 designer in each style holds the title.</p></div>
  <div class="card"><p class="lbl lime">Designer rules</p>
  <ul class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>Apply with 4 pieces you made yourself. We review every application and will get back to you if you made it.</li>
  <li>Your pieces must be your own original work.</li>
  <li>Show up on time, check in with your camera on, and tap READY. Missing your battle costs 2 points.</li>
  <li>Pick the style you design in when you apply, so we can match you with an opponent in the same style. For example, a Streetwear designer battles another Streetwear designer, and a Vintage / Thrift designer battles another Vintage / Thrift designer.</li></ul></div>
  <div class="card"><p class="lbl lime">Chat rules</p>
  <ul class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>No hate or harassment: no racism, threats or attacks on a designer.</li>
  <li>No spam or links.</li>
  <li>Hype and trash talk about the clothes are fine. Nothing about the person.</li>
  <li>First break: removed from that battle's chat. Second: banned.</li></ul></div>
  <a class="btn ghost full" href="#/help">How to use the app</a>
  <a class="btn full" href="#/me">Sign up</a>`;
}

function viewPartner() {
  return `<a class="back" href="#/">← Home</a><h1>SPONSORS &amp; INVESTORS</h1>
  <p class="body">Battle of Designrs is building a home for live designer battles, where fans pick the winner. We're open to working with sponsors, brands and investors ahead of our first test day.</p>
  <div class="card" style="gap:8px"><p class="lbl lime">Sponsor options</p><ul class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li><b>National:</b> your brand on the sponsor banner and battle frames everywhere.</li>
  <li><b>Regional:</b> own a city or region, and your brand shows on every battle there.</li>
  <li><b>Single event:</b> sponsor one battle or tournament.</li></ul></div>
  <form id="pf" class="card" style="display:flex;flex-direction:column;gap:14px">
  <div class="field"><label for="p-kind">I'm interested as a</label><select id="p-kind"><option>Sponsor</option><option>Investor</option><option>Brand or store</option><option>Other</option></select></div>
  <div class="field"><label for="p-name">Your name</label><input id="p-name" required maxlength="80" autocomplete="name"></div>
  <div class="field"><label for="p-email">Email</label><input id="p-email" type="email" required maxlength="120" autocomplete="email"></div>
  <div class="field"><label for="p-co">Company (optional)</label><input id="p-co" maxlength="120" autocomplete="organization"></div>
  <div class="field"><label for="p-msg">Message</label><textarea id="p-msg" required maxlength="2000" rows="5" style="background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;font-size:16px;color:var(--ink);font:inherit"></textarea></div>
  <button class="btn full" id="pf-btn">Send</button><p class="small" id="pf-msg"></p></form>
  <p class="small">Or email us directly: <a href="mailto:battleofdesignrs@gmail.com">battleofdesignrs@gmail.com</a></p>`;
}

const PREVIEW_NOTE_HTML = () => `<div class="card lime" style="gap:8px"><p class="lbl lime">Coming after the test</p><p class="small" style="margin:0;color:var(--soft)">Here's a first look at designer pages, host pages and the host admin panel. These open up after our testing phase.</p>${S.user ? '' : `<p class="small" style="margin:0;color:var(--soft)">You can sign up today. Viewers don't get a profile of their own. Sign in to watch battles, vote and chat live, and view designers' looks or share them to Instagram and other social media. Designers can apply now for the first test battles.</p><a class="btn sm full" href="#/me">Sign up free</a>`}</div>`;
// Put the back link first, then the note, then the page.
const withNote = b => { const m = b.match(/^\s*(<a class="back"[^>]*>[^<]*<\/a>|<div class="seg">.*?<\/div>)/); return m ? m[1] + PREVIEW_NOTE_HTML() + b.slice(m[0].length) : PREVIEW_NOTE_HTML() + b; };

// Small bracket drawing for n designers (4, 8 or 16).
function bkSvg(n) {
  const R = Math.log2(n), W = 70, H = 54, dx = W / (R + 1); let d = '', ys = Array.from({ length: n }, (_, i) => (i + .5) * H / n);
  for (let r = 0; r < R; r++) { const x0 = r * dx, x1 = x0 + dx / 2, x2 = (r + 1) * dx, ny = [];
    for (let k = 0; k < ys.length; k += 2) { const a = ys[k], b = ys[k + 1], m = (a + b) / 2; d += `M${x0} ${a}H${x1}V${b}H${x0}M${x1} ${m}H${x2}`; ny.push(m); } ys = ny; }
  return `<svg width="${W + 8}" height="${H}" viewBox="0 0 ${W + 8} ${H}" aria-hidden="true"><path d="${d}" fill="none" stroke="#C8F031" stroke-width="1.6"/><circle cx="${W + 3}" cy="${ys[0]}" r="3.5" fill="#C8F031"/></svg>`;
}

// Viewer boosts for free 1v1 battles (shown in previews)
const boostCard = () => `<div class="card" style="gap:12px"><p class="lbl lime">Viewer boosts for 1v1 battles</p>
  <p class="small" style="margin:0;color:var(--soft)">Free battles hold up to <b>100 viewers at a time</b>. Expecting a bigger crowd? Boost your battle.</p>
  ${[['Free', '100 viewers', '$0'], ['Boost 250', 'up to 250 viewers', 'Unavailable'], ['Boost 500', 'up to 500 viewers', 'Unavailable'], ['Boost 1,000', 'up to 1,000 viewers', 'Unavailable']].map(([n, v, p], i) => `<div class="boost${i ? '' : ' free'}"><span><b>${n}</b><br><span class="small">${v} · per battle</span></span><b class="${p === 'Unavailable' ? 'na' : ''}" style="font-size:${p === 'Unavailable' ? 13 : 18}px">${p}</b></div>`).join('')}
  <ul class="small" style="margin:0;padding-left:18px;color:var(--soft);display:flex;flex-direction:column;gap:4px">
  <li>Either designer can buy the boost, or <b>split it</b> with your opponent. For hosted battles, the host buys it.</li>
  <li>The limit counts people watching at the same time. If someone leaves, someone new can join.</li>
  <li>When a battle is full, extra viewers can join the waitlist or watch the replay.</li></ul></div>`;

// How hosted (in-person) battles and the sponsor frame work (shown on the hosting page)
const hostedCard = () => `<div class="card" style="gap:12px"><p class="lbl lime">How hosted battles work</p>
  <p class="body" style="margin:0">Designer 1v1s happen online. <b>Hosted battles happen in person</b> at your store or venue, with two designers from your city, and stream live in the app for everyone else.</p>
  <ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px">
  <li><b>Set up the event:</b> date, time, address and prize.</li>
  <li><b>Pick your designers:</b> invite local designers, and the app also suggests designers in your city.</li>
  <li><b>Go live with one camera:</b> a phone or camera on a tripod pointed at your runway or stage.</li>
  <li><b>Same show:</b> countdown, intros, coin flip, 20 minutes each, a break and a final word.</li>
  <li><b>Everyone votes in the app:</b> your crowd scans a QR code at the door, one vote per person, the same as online viewers.</li>
  <li><b>Points count:</b> wins at hosted battles count toward the rankings, the same as online battles.</li></ol>
  <ul class="small" style="margin:0;padding-left:18px;color:var(--soft);display:flex;flex-direction:column;gap:4px">
  <li>The 100-viewer limit is for online viewers only. Your in-person crowd is up to your venue.</li>
  <li>Free plan: in person at your store only. Paid plans can host anywhere, and brackets can be online, so you can bring in designers from anywhere.</li>
  <li>A hosted battle doesn't use up the designers' own 2 free battles.</li>
  <li>Hosts are verified and approved before they can host.</li></ul></div>`;
const frameCard = () => `<div class="card" style="gap:12px"><p class="lbl lime">The sponsor frame on your battle</p>
  <p class="small" style="margin:0;color:var(--soft)">Every battle streams inside a red sponsor frame. Here's who appears on it:</p>
  <ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li><b>You,</b> if you add the sponsor frame to your event (extra).</li>
  <li>Otherwise, <b>a regional sponsor</b> for your city.</li>
  <li>Otherwise, <b>a national sponsor.</b></li>
  <li>If no one has the spot, it shows our house sponsor.</li></ol></div>`;

const whoHostCard = () => `<div class="card" style="gap:12px"><p class="lbl lime">Who can host</p>
  <div class="boost"><span><b>Free plan</b><br><span class="small">For verified stores with a physical location. Battles happen at your store.</span></span></div>
  <div class="boost"><span><b>Paid plans</b><br><span class="small">Host anywhere: your store, a pop-up, an event space, a studio or your home. Brackets can also be online.</span></span></div>
  <ul class="small" style="margin:0;padding-left:18px;color:var(--soft);display:flex;flex-direction:column;gap:4px">
  <li><b>Every host is verified</b> (business info for stores, ID for everyone else).</li>
  <li><b>Venue addresses are shared only with confirmed designers,</b> never publicly.</li>
  <li><b>Designers see the venue type</b> (store, event space or private home) before accepting, and can always decline.</li>
  <li><b>Hosts agree to the host code of conduct:</b> a safe space, no harassment, and the prize gets delivered.</li>
  <li><b>"Verified store"</b> means a shop open to the public, confirmed by a business license, Google Business listing, or website and Instagram showing the location.</li></ul></div>`;

function viewHost(step) {
  const plan = (n, price, txt, hot) => `<div class="card${hot ? ' lime' : ''}" style="gap:4px"><div class="between"><b style="font-size:17px${hot ? ';color:var(--lime)' : ''}">${n}</b><b class="${price === 'Unavailable' ? 'na' : ''}">${price}</b></div><div class="small" style="margin:0">${txt}</div></div>`;
  const f = (l, ph) => `<div class="field"><label>${l}</label><input placeholder="${ph}"></div>`;
  const pills = (a, on) => `<div class="wrap">${a.map(x => `<button type="button" class="pill" aria-pressed="${x === on}" onclick="this.parentNode.querySelectorAll('.pill').forEach(b=>b.setAttribute('aria-pressed',b===this))">${x}</button>`).join('')}</div>`;
  const back = (h, t) => `<a class="back" href="#/host${h}">← ${t}</a>`;
  let b;
  if (step === 'apply') b = `${back('', 'Plans')}<h1>APPLY TO HOST</h1><p class="small">We review every host.</p>
  ${f('Business name', 'e.g. Your Boutique')}<div class="field"><span class="l">What are you?</span>${pills(['Boutique', 'Brand', 'Store', 'Event'], 'Boutique')}</div>
  <div class="field"><span class="l">Do you have a physical store?</span>${pills(['Yes, a store', 'No (paid plans only)'], 'Yes, a store')}</div>
  ${f('City', 'Los Angeles')}${f('Instagram', '@yourstore')}${f('Website (optional)', 'yourstore.com')}
  <div class="field"><span class="l">Plan you're interested in</span>${pills(['Free', 'Starter', 'Pro', 'Elite'], 'Starter')}</div>
  ${f('What prize would you offer?', 'A spot in our shop, cash, gear…')}<button class="btn full" disabled>Send application · Not yet available</button>
  <a class="btn ghost full" href="#/host/admin">Preview the host admin →</a>`;
  else if (step === 'sent') b = `<div class="card lime" style="align-items:center;text-align:center;padding:28px 16px"><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#C8F031" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>
  <h1>APPLICATION SENT</h1><p class="body">Thanks for applying to host on Battle of Designrs. We review every host and will get back to you if you're approved.</p><p class="small">Status: <b class="tlime">Under review</b></p></div>
  <a class="btn ghost full" href="#/host/admin">Preview: once you're approved →</a>`;
  else if (step === 'admin') b = `${back('', 'Plans')}<p class="lbl lime">Host admin</p><h1>YOUR BOUTIQUE</h1>
  <div class="card"><div class="between small"><b style="color:var(--ink)">Starter plan</b><span>1 of 1 tournament used</span></div><div class="bar"><i class="w" style="width:100%"></i></div><p class="small" style="margin:0">8 and 16-designer brackets come with Pro.</p></div>
  <a class="btn full" href="#/host/new">+ Create tournament</a><p class="lbl">Your tournaments</p>
  <a class="card hot" href="#/host/bracket" style="text-decoration:none;color:inherit"><div class="between"><span><b>Winter Streetwear Cup</b><br><span class="small">4 designers · Semifinal 2</span></span><b class="lbl red">● Live</b></div></a>
  <div class="card"><div class="between"><span><b>Vintage Showdown</b><br><span class="small">4 designers · Sat, Jan 10</span></span><span class="small">3 of 4 signed up</span></div></div>
  <p class="lbl">Designers who applied</p>
  ${['@designer_one · Oakland', '@designer_two · Fresno'].map(d => `<div class="card"><div class="between"><span><b>${d.split(' · ')[0]}</b><br><span class="small">Vintage / Thrift · ${d.split(' · ')[1]}</span></span><span class="wrap"><button class="btn sm">Accept</button><button class="btn ghost sm">Decline</button></span></div></div>`).join('')}
  <p class="small" style="text-align:center">Battle of Designrs staff can step in if anything goes wrong.</p>`;
  else if (step === 'new') b = `${back('/admin', 'Host admin')}<h1>NEW TOURNAMENT</h1>${f('Tournament name', 'Winter Streetwear Cup')}
  <div class="field"><span class="l">Style</span>${pills(['Streetwear', 'Avant-garde', 'Vintage / Thrift'], 'Streetwear')}</div>
  <div class="field"><span class="l">Bracket size</span><div class="wrap"><button class="pill" aria-pressed="true">4 designers</button><button class="pill" disabled style="opacity:.45">8 · Pro</button><button class="pill" disabled style="opacity:.45">16 · Pro</button></div></div>
  ${f('Date', 'Sat, Jan 10')}${f('First battle', '6:00 PM')}${f('Prize', 'A spot in our shop for a month + $200')}
  <div class="field"><span class="l">How designers join</span>${pills(['Open applications', 'Invite only'], 'Open applications')}</div>
  <p class="small">Uses your 1 tournament this month. Voting, points and rules work the same as every battle.</p><a class="btn full" href="#/host/bracket">Create tournament</a>`;
  else if (step === 'bracket') {
    const box = (n, x) => `<div class="card" style="padding:9px 10px;flex-direction:row;justify-content:space-between;${x || ''}">${n}</div>`;
    b = `${back('/admin', 'Host admin')}<h1>WINTER STREETWEAR CUP</h1><p class="small">4 designers · Prize: a spot in our shop for a month + $200</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:center"><div style="display:flex;flex-direction:column;gap:14px">
    <div style="display:flex;flex-direction:column;gap:4px"><p class="lbl">Semifinal 1 · done</p>${box('<b>Designer A</b><b class="tlime">W 41</b>', 'border-color:var(--lime)')}${box('<span class="small">Designer B</span><span class="small">27</span>')}</div>
    <div style="display:flex;flex-direction:column;gap:4px"><p class="lbl red">Semifinal 2 · ● live</p>${box('<b>Designer C</b>', 'border-color:var(--red)')}${box('<b>Designer D</b>', 'border-color:var(--red)')}</div></div>
    <div style="display:flex;flex-direction:column;gap:4px"><p class="lbl">Final · Sat 8:30 PM</p>${box('<b>Designer A</b>')}${box('<span class="small">Winner of SF2</span>', 'border-style:dashed')}</div></div>
    <div class="card"><div class="between"><b>Live now: Designer D</b><span class="big tlime" id="hclock" style="font-size:26px">8:41</span></div><p class="small" id="hstat" style="margin:0">Voting opens for 1 hour when time runs out.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn sm" onclick="const c=document.getElementById('hclock');c.textContent=(parseInt(c.textContent)+5)+':41';document.getElementById('hstat').textContent='Added 5 more minutes.'">+5 min</button>
    <button class="btn ghost sm" onclick="const p=this.textContent==='Pause';this.textContent=p?'Resume':'Pause';document.getElementById('hstat').textContent=p?'Paused. Viewers see Battle paused until you resume.':'Back live.'">Pause</button>
    <button class="btn ghost sm">Mark no-show</button><button class="btn ghost sm" style="color:var(--red);border-color:var(--red)">End battle</button></div></div>
    <p class="small" style="text-align:center">Winners move to the next round on their own after voting closes.</p>`;
  } else b = `<div class="seg"><a href="#/designers">Designers</a><a class="sw" href="#/designers" aria-label="Switch to Designers">⇄ Switch</a><a class="on" href="#/host">Hosts</a></div><h1>HOST YOUR OWN BATTLES</h1>
  ${viewProfilePreview('embedhost')}<!--NOTE-->
  <p class="body">Run designer battles and tournaments under your name. You pick the prize, the style and the designers, and you run it from your own admin panel.</p>
  <p class="small" style="border:1px dashed #444;border-radius:10px;padding:8px 12px">Hosting plans start after the testing phase. Take a look at how it will work.</p>
  ${plan('Free', '$0', '<div class="freesplit"><div><b>Designers</b><span>2 free online 1v1 battles a month</span></div><div><b>Hosts</b><span>2 free in-person 1v1 battles a month</span></div></div><span>Up to 100 online viewers each. Need more viewers? Add a boost.</span>')}${plan('Starter', 'Unavailable', '1 tournament a month, 4 designers')}
  ${plan('Pro', 'Unavailable', '4 tournaments a month: two with 4 designers, one with 8, one with 16', true)}
  ${plan('Elite', 'Unavailable', 'Unlimited tournaments (4, 8 or 16), a branded host page, and your ad in the sponsor box twice a month for 12 hours on your event day.')}
  <div class="card" style="gap:14px"><p class="lbl lime">How the brackets work</p>
  <p class="body" style="margin:0">Every tournament is a knockout bracket. Win and you move on, lose and you're out. Each battle follows the normal rules, and winners move to the next round on their own.</p>
  <svg viewBox="0 0 320 168" width="100%" style="display:block;font-family:Inter,sans-serif" role="img" aria-label="Example 4-designer bracket: two semifinals, then a final, then a champion"><text x="50" y="10" text-anchor="middle" font-size="9" font-weight="800" fill="#8A8A8A" letter-spacing="1">SEMIFINALS</text><text x="180" y="10" text-anchor="middle" font-size="9" font-weight="800" fill="#8A8A8A" letter-spacing="1">FINAL</text><text x="285" y="10" text-anchor="middle" font-size="9" font-weight="800" fill="#8A8A8A" letter-spacing="1">CHAMPION</text><rect x="0" y="22" width="100" height="24" rx="6" fill="#1E1E1E" stroke="#3A3A3A"/><text x="50.0" y="38" text-anchor="middle" font-size="11" font-weight="700" fill="#F2F2F2">Designer A</text><rect x="0" y="50" width="100" height="24" rx="6" fill="#1E1E1E" stroke="#3A3A3A"/><text x="50.0" y="66" text-anchor="middle" font-size="11" font-weight="700" fill="#F2F2F2">Designer B</text><rect x="0" y="106" width="100" height="24" rx="6" fill="#1E1E1E" stroke="#3A3A3A"/><text x="50.0" y="122" text-anchor="middle" font-size="11" font-weight="700" fill="#F2F2F2">Designer C</text><rect x="0" y="134" width="100" height="24" rx="6" fill="#1E1E1E" stroke="#3A3A3A"/><text x="50.0" y="150" text-anchor="middle" font-size="11" font-weight="700" fill="#F2F2F2">Designer D</text><rect x="130" y="64" width="100" height="24" rx="6" fill="#1E1E1E" stroke="#3A3A3A"/><text x="180.0" y="80" text-anchor="middle" font-size="11" font-weight="700" fill="#F2F2F2">Winner of SF1</text><rect x="130" y="92" width="100" height="24" rx="6" fill="#1E1E1E" stroke="#3A3A3A"/><text x="180.0" y="108" text-anchor="middle" font-size="11" font-weight="700" fill="#F2F2F2">Winner of SF2</text><rect x="250" y="78" width="70" height="24" rx="6" fill="#1E1E1E" stroke="#C8F031"/><text x="285.0" y="94" text-anchor="middle" font-size="11" font-weight="700" fill="#C8F031">🏆 Winner</text><path d="M100 34H112V62H100M112 48H120V76H130M100 118H112V146H100M112 132H120V104H130M230 76H240V104H230M240 90H250" fill="none" stroke="#C8F031" stroke-width="2"/></svg>
  <p class="small" style="margin:0;text-align:center">Example: a 4-designer bracket</p>
  <div class="bk"><b>4 designers · 3 battles</b><span>2 semifinals → 1 final. A quick one-night event.</span></div>
  <div class="bk"><b>8 designers · 7 battles</b><span>4 quarterfinals → 2 semifinals → 1 final. A full weekend event.</span></div>
  <div class="bk"><b>16 designers · 15 battles</b><span>8 first-round battles → quarterfinals → semifinals → final. The big championship.</span></div></div>
  <div class="card" style="gap:14px"><p class="lbl lime">What you get each month</p>
  ${[['Free', '$0', [], '<div class="freesplit"><div><b>Designers</b><span>2 free online 1v1 battles a month</span></div><div><b>Hosts</b><span>2 free in-person 1v1 battles a month</span></div></div><span>Up to 100 online viewers each. Need more viewers? Add a boost.</span>'], ['Starter', 'Unavailable', [[4, 1]], ''], ['Pro', 'Unavailable', [[4, 2], [8, 1], [16, 1]], ''], ['Elite', 'Unavailable', [], 'Unlimited brackets of any size (4, 8 or 16), plus a branded host page and the sponsor box on your event days.']].map(([n, p, items, txt]) => `<div class="plan2"><div class="between"><b style="font-size:17px">${n}</b><b class="${p === 'Unavailable' ? 'na' : 'tlime'}">${p}</b></div>
    ${items.length ? `<div class="bkrow">${items.map(([size, count]) => `<div class="bkchip">${bkSvg(size)}<b>${count}×</b><span>${size}-designer</span></div>`).join('')}</div>` : ''}
    ${txt ? `<div class="small" style="margin:0;color:var(--soft)">${txt}</div>` : ''}</div>`).join('')}
  </div>
  ${whoHostCard()}
  ${hostedCard()}
  ${frameCard()}
  ${boostCard()}
  <a class="btn full" href="#/host/apply">Apply to host</a><a class="btn ghost full" href="#/profile/host">Preview a host profile</a>`;
  return `<div class="testzone">${b.includes('<!--NOTE-->') ? b.replace('<!--NOTE-->', PREVIEW_NOTE_HTML()) : withNote(b)}<div class="testmark" aria-hidden="true"><span>BETA</span><span>BETA</span><span>BETA</span></div></div>`;
}

function viewChallenge(step) {
  const f = (l, ph) => `<div class="field"><label>${l}</label><input placeholder="${ph}"></div>`;
  const pills = (a, on) => `<div class="wrap">${a.map(x => `<button type="button" class="pill" aria-pressed="${x === on}" onclick="this.parentNode.querySelectorAll('.pill').forEach(b=>b.setAttribute('aria-pressed',b===this))">${x}</button>`).join('')}</div>`;
  const back = (h, t) => `<a class="back" href="#/challenge${h}">← ${t}</a>`;
  const pieces = (lbl) => `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px">${[1, 2, 3, 4].map(n => `<div class="slot" style="font-size:12px">${lbl} ${n}</div>`).join('')}</div>`;
  const na = (t) => `<button class="btn full" disabled>${t} · Not yet available</button>`;
  let b;
  if (step === 'new') b = `${back('', 'How it works')}<h1>NEW CHALLENGE</h1>
  <div class="field"><span class="l">Your style</span>${pills(['Streetwear', 'Avant-garde', 'Vintage / Thrift'], 'Streetwear')}</div>
  <div class="field"><span class="l">Who do you want to battle?</span>${pills(['Pick a designer', 'Random match'], 'Pick a designer')}</div>
  ${f('Designer', '@their_handle')}
  <p class="small" style="margin:0">Random match pairs you with a designer in the same style.</p>
  ${f('Battle date', 'Sat, Jan 17')}${f('Start time', '7:00 PM')}
  <p class="small" style="margin:0">Battles must be set at least 48 hours ahead so fans can plan to watch.</p>
  <div class="field"><span class="l">Your 4 pieces</span>${pieces('Piece')}<p class="small" style="margin:0">Pieces you already made. You show these live on battle day.</p></div>
  ${f('Message (optional)', "Let's see what you got")}
  ${na('Send challenge')}<a class="btn ghost full" href="#/challenge/incoming">Preview: what your opponent sees →</a>`;
  else if (step === 'incoming') b = `${back('/new', 'New challenge')}<p class="lbl lime">Challenge received</p><h1>@DESIGNER_ONE WANTS TO BATTLE</h1>
  <div class="card"><div class="between"><span class="small">Style</span><b>Streetwear</b></div><div class="between"><span class="small">When</span><b>Sat, Jan 17 · 7:00 PM</b></div><div class="between"><span class="small">Message</span><b>"Let's see what you got"</b></div></div>
  <div class="card dash"><div class="between"><b>Respond within</b><b class="tlime">23:41:08</b></div><p class="small" style="margin:0">No answer in 24 hours and the challenge expires. No points lost.</p></div>
  <div class="field"><span class="l">If you accept, pick your 4 pieces</span>${pieces('Piece')}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn" disabled>Accept</button><button class="btn ghost" disabled>Decline</button></div>
  <p class="small" style="text-align:center;margin:0">Not yet available</p>
  <a class="btn ghost full" href="#/challenge/set">Preview: once it's accepted →</a>`;
  else if (step === 'set') b = `${back('/incoming', 'Challenge')}<p class="lbl lime">Battle locked in</p>
  <div class="card lime" style="align-items:center;text-align:center"><div class="between" style="width:100%"><b style="font-size:17px">@designer_one</b><span class="big tlime" style="font-size:30px">VS</span><b style="font-size:17px">@you</b></div>
  <p class="small" style="margin:0">Streetwear · Sat, Jan 17 · 7:00 PM</p><p class="big" style="font-size:34px">12:06:41:08</p><p class="small" style="margin:0">days · hours · minutes · seconds</p></div>
  <div class="card"><p class="lbl lime">Before battle day</p>
  <ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>Test your camera and mic in the app the day before.</li>
  <li>Your 4 pieces are locked in. You can't swap them after accepting.</li>
  <li>Your viewers get a reminder 24 hours and 15 minutes before.</li>
  <li>Be ready on time. A no-show costs 2 points.</li></ol></div>
  <div class="card"><p class="lbl lime">On battle day</p>
  <ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>The app flips a coin to decide who goes first.</li>
  <li>Each designer gets up to 20 minutes live to show their 4 pieces.</li>
  <li>Fans vote for 1 hour after, one vote per person.</li>
  <li>Win +3, loss +1. Under 10 votes is a no contest.</li></ol></div>
  <a class="btn full" href="#/challenge/youtube">Stream setup →</a>`;
  else if (step === 'youtube') b = `${back('/set', 'Battle locked in')}<p class="lbl lime">Get ready to go live</p><h1>YOUR STREAM SETUP</h1>
  <p class="body">Battles stream right inside the Battle of Designrs app. No YouTube or other apps needed: you go live from your phone in the battle itself.</p>
  <div class="card"><div class="between"><b>Test your camera</b><span class="small">Not checked yet</span></div><p class="small" style="margin:0">Check your camera and mic here before battle day.</p><button class="btn ghost full" disabled>Run a test · Not yet available</button></div>
  <div class="card"><p class="lbl lime">What you need to do on your end</p>
  <ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px">
  <li><b>Use the app on your phone</b>, signed in with your designer account.</li>
  <li><b>Allow camera and microphone</b> when the app asks.</li>
  <li><b>Use strong Wi-Fi</b> and keep your phone plugged in.</li>
  <li><b>Set up a tripod and good lighting</b> so your pieces look their best.</li>
  <li><b>Join the green room 10 minutes early</b> and tap READY.</li>
  <li><b>Stay on the battle screen</b> for the whole show. Leaving the app stops your video.</li>
  <li><b>Use Flip camera</b> to switch between your face and your pieces.</li></ol></div>`;
  else b = `<a class="back" href="#/designers">← Designers</a><h1>CHALLENGE A DESIGNER</h1>
  <p class="body">After the test, approved designers can challenge each other to a 1v1 battle any time. Here's how it will work.</p>
  <p class="small" style="border:1px dashed #444;border-radius:10px;padding:8px 12px">Challenges open after the testing phase. Rules may change as we test.</p>
  <div class="card"><p class="lbl lime">The protocol</p>
  <ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li><b>Pick your style.</b> You battle designers in the same style.</li>
  <li><b>Pick your opponent.</b> Challenge a designer by name, or get a random match.</li>
  <li><b>Set the date.</b> At least 48 hours ahead, so fans can plan to watch.</li>
  <li><b>Choose your 4 pieces.</b> Pieces you already made.</li>
  <li><b>Get your setup ready.</b> Phone, tripod, good lighting and strong Wi-Fi. You go live right in the app.</li>
  <li><b>They accept or decline</b> within 24 hours. No answer and it expires, no points lost.</li>
  <li><b>Battle day.</b> Coin flip, 20 minutes each live, 1 hour of voting, points to the rankings.</li></ol></div>
  <div class="card"><p class="lbl lime">The fine print</p>
  <ul class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>Free for approved designers: 2 battles a month, up to 100 viewers each.</li>
  <li>Need more viewers? Boost your battle (see below).</li>
  <li>You can battle the same designer once a month.</li>
  <li>Beat a higher-ranked designer for an upset bonus.</li>
  <li>Declining a challenge never costs points.</li></ul></div>
  ${boostCard()}
  <a class="btn full" href="#/challenge/new">Start a challenge</a>`;
  return `<div class="testzone">${withNote(b)}<div class="testmark" aria-hidden="true"><span>BETA</span><span>BETA</span><span>BETA</span><span>BETA</span></div></div>`;
}

function viewProfilePreview(step) {
  const host = step === 'host' || step === 'embedhost', embed = step === 'embed' || step === 'embedhost';
  const tb = (on, h, t) => `<a class="pill" aria-pressed="${on}" href="${h}" style="display:inline-flex;align-items:center;text-decoration:none;color:${on ? '#0B0B0B' : 'var(--ink)'}">${t}</a>`;
  const tabs = embed ? '' : `<div class="wrap">${tb(!host, '#/profile', 'Designer profile')}${tb(host, '#/profile/host', 'Host profile')}</div>`;
  const stat = (n, l) => `<div style="text-align:center"><b style="font-size:18px">${n}</b><br><span class="small">${l}</span></div>`;
  const hl = (l) => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;width:64px"><div style="width:58px;height:58px;border-radius:50%;border:2px solid #444;display:grid;place-items:center;background:var(--card);font-size:11px;font-weight:700;color:var(--lime);text-align:center;line-height:1.1">${l.split('|')[0]}</div><span class="small" style="font-size:11px">${l.split('|')[1]}</span></div>`;
  const shades = ['#1d1d1d', '#262626', '#1a1f12', '#2a1a17', '#202020', '#17191f', '#242424', '#1e1e16', '#1b1b1b'];
  const grid = (labels, pics = []) => `<div class="grid">${labels.map((t, n) => pics.length && !pics[n] ? '' : `<div class="pc" role="button" tabindex="0" data-cap="${esc(t)}" data-img="${pics[n] || ''}" data-views="${['2.1K', '1.8K', '3.4K', '960', '5.1K', '1.5K', '730', '2.2K', '1.4K'][n]}" onclick="openReel(this)" style="cursor:pointer;background:${shades[n % 9]}${pics[n] ? ` url(${pics[n]}) 50% 22%/cover;color:transparent` : ''};font-size:11px">${t}<span style="position:absolute;left:6px;bottom:5px;font-size:11px;font-weight:700;color:#fff;background:rgba(0,0,0,.6);border-radius:999px;padding:2px 7px;display:flex;align-items:center;gap:3px"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#C8F031" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="views"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>${['2.1K', '1.8K', '3.4K', '960', '5.1K', '1.5K', '730', '2.2K', '1.4K'][n]}</span></div>`).join('')}</div>`;
  const icons = `<div style="display:grid;grid-template-columns:repeat(3,1fr);padding:10px 0 8px;text-align:center;background:rgba(11,11,11,.9);border-radius:12px" class="small"><b style="color:var(--ink);border-bottom:2px solid var(--lime);padding-bottom:6px">${host ? 'Posts' : 'Looks'}</b><span>${host ? 'Tournaments' : 'Battles'}</span><span>${host ? 'Winners' : 'Wins'}</span></div>`;
  const nab = (t, cls) => `<button class="btn sm ${cls || ''}" disabled style="flex:1">${t}</button>`;
  let b;
  if (host) b = `${tabs}
  <div class="plate"><div style="display:flex;align-items:center;gap:18px"><div style="width:84px;height:84px;flex:none;border-radius:50%;border:3px solid var(--lime);display:grid;place-items:center;background:#161616;font-family:Anton,Impact,sans-serif;font-size:22px;overflow:hidden"><img src="img/host.jpg" alt="Battle of Designrs event" style="width:100%;height:100%;object-fit:cover"></div>
  <div style="flex:1;display:flex;justify-content:space-around">${stat('6', 'Tournaments')}${stat('48', 'Designers')}${stat('3.2K', 'Viewers')}</div></div>
  <div><b>Your Boutique</b> <span class="small">· Host</span><p class="body" style="margin:4px 0 0">Boutique · Los Angeles<br>Hosting monthly Streetwear battles. Winner gets a spot in our shop.<br><a href="#/profile/host">yourboutique.com</a></p></div>
  <div style="display:flex;gap:8px"><button class="btn sm" style="flex:1" onclick="const on=this.dataset.on!=='1';this.dataset.on=on?'1':'';this.textContent=on?'Updates on ✓':'Get updates';this.classList.toggle('ghost',on)">Get updates</button>${nab('Visit shop', 'ghost')}${nab('Share', 'ghost')}</div><p class="small" style="margin:-4px 0 0">You'll get a notification in the app when this host has a new tournament, event, or winner.</p>
  <div style="display:flex;gap:10px;overflow-x:auto">${['NEXT|Upcoming', 'WIN|Past winners', '$|Prizes', 'LIVE|Events', 'SHOP|Our shop'].map(hl).join('')}</div></div>
  <div class="card hot" style="padding:12px"><div class="between"><span><b>Winter Streetwear Cup</b><br><span class="small">4 designers · Sat, Jan 10 · Prize: shop spot + $200</span></span><b class="lbl red">Soon</b></div></div>
  ${icons}${grid(['Winner: @designer_one', 'Event recap', 'Prize reveal', 'Bracket', 'Shop spot', 'Behind the scenes', 'Finalists', 'Crowd', 'Next event'], ['img/host1.jpg', 'img/host2.jpg', 'img/host3.jpg', 'img/host4.jpg'])}`;
  else b = `${tabs}
  <div class="plate"><div style="display:flex;align-items:center;gap:18px"><div style="width:84px;height:84px;flex:none;border-radius:50%;border:3px solid var(--lime);display:grid;place-items:center;background:#161616;overflow:hidden"><img src="img/true-face.jpg?v=1" alt="True" style="width:100%;height:100%;object-fit:cover"></div>
  <div style="flex:1;display:flex;justify-content:space-around">${stat('12', 'Battles')}${stat('9-3', 'Record')}${stat('1.4K', 'Viewers')}</div></div>
  <div><b>@true</b> <span class="small">· True · THINKING · Streetwear</span><p class="body" style="margin:4px 0 0">#2 Streetwear · Season 1 · 30 pts<br>Designer behind <b style="color:var(--lime)">THINKING</b>. Heavyweight tees and graphic streetwear.<br><a href="#/profile">instagram.com/thinking</a></p></div>
  <div style="display:flex;gap:8px"><button class="btn sm" style="flex:1" onclick="const on=this.dataset.on!=='1';this.dataset.on=on?'1':'';this.textContent=on?'Updates on ✓':'Get updates';this.classList.toggle('ghost',on)">Get updates</button>${nab('Challenge', 'ghost')}${nab('Share', 'ghost')}</div><p class="small" style="margin:-4px 0 0">You'll get a notification in the app when this designer has a new battle, look, or win.</p>
  <div style="display:flex;gap:10px;overflow-x:auto">${['#2|Ranking', 'W|Wins', 'NEW|New drop', 'BTS|Process', 'LIVE|Battles'].map(hl).join('')}</div></div>
  <div class="card" style="padding:12px"><div class="between"><span><b>Next battle: vs @undertheinfluence</b><br><span class="small">Streetwear · Sat, Jan 17 · 7:00 PM</span></span><button class="btn sm" disabled>Remind me</button></div></div>
  ${icons}<p class="small" style="margin:0">Tap a look to see it up close, or share it to Instagram and other social media. The number shows how many people viewed it.</p>${grid(['The black THINKING tee', 'Live: round 1', 'The setup'], ['img/true1.jpg?v=1', 'img/true2.jpg?v=2', 'img/true3.jpg?v=1'])}`;
  if (embed && host) return `<p class="lbl lime" style="margin:0">Sample host page</p>${b}`;
  if (embed) return `<div class="testzone"><p class="lbl lime" style="margin:0">Sample designer page</p>${b}<div class="testmark" aria-hidden="true"><span>BETA</span><span>BETA</span><span>BETA</span></div></div>`;
  return `<div class="testzone"><a class="back" href="#/designers">← Designers</a><h1>PROFILES</h1>${withNote(b)}<div class="testmark" aria-hidden="true"><span>BETA</span><span>BETA</span><span>BETA</span><span>BETA</span></div></div>`;
}

function viewExample(step) {
  const note = (t) => `<div class="card lime" style="gap:6px;margin-top:56px"><p class="lbl lime">Example</p><p class="small" style="margin:0;color:var(--soft)">${t} Names and numbers are samples.</p></div>`;
  let b;
  if (step === 'battle') {
    const msg = (n, t) => `<div class="msg"><b>${n}</b><span>${t}</span><span></span></div>`;
    b = `${note('This is what a battle looks like once test day starts.')}<a class="back" href="#/battles">← Battles</a>
    <div class="between"><span class="tag main">Main event · Streetwear</span><span class="tag live"><span class="dot" style="background:#fff"></span>LIVE</span></div>
    <div class="vs"><div><span class="av top" style="width:52px;height:52px">D1</span><b>@designer_one</b><br><span class="small">9–3 · #2 Streetwear</span></div><span class="x">VS</span><div style="text-align:right"><span class="av" style="width:52px;height:52px;margin-left:auto">D2</span><b>@designer_two</b><br><span class="small">7–4 · #4 Streetwear</span></div></div>
    <p class="small" style="margin:0">Coin flip: <b style="color:var(--ink)">@designer_one</b> goes first.</p>
    <div class="stage"><div class="wait"><span><b style="color:var(--ink);font-size:16px">@designer_one is live here</b><br>Showing piece 2 of 4</span></div></div>
    <div class="card"><div class="between"><b>Round 1 · @designer_one</b><span class="big tlime" style="font-size:28px">08:41</span></div><div class="bar"><i class="w" style="width:42%"></i></div><p class="small" style="margin:0">Up next: @designer_two for 15 minutes. Voting opens right after.</p></div>
    <div class="card"><p class="lbl lime">Then: voting (1 hour)</p><p class="small" style="margin:0">Once both designers have shown their 4 pieces, everyone signed in gets one vote. Results stay hidden until voting closes.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn" disabled>Vote @designer_one</button><button class="btn" disabled>Vote @designer_two</button></div><p class="small" style="margin:0;text-align:center">Voting closes in 59:12</p></div>
    <div class="card lime" style="align-items:center;text-align:center"><p class="lbl lime">Then: the winner</p><p class="big tlime" style="font-size:32px">@DESIGNER_ONE</p><p class="small" style="margin:0">Wins 142–98 · +3 points · now 9–3 → 10–3</p></div>
    <div class="card"><p class="lbl">Live chat</p><div class="chat">${msg('Fan 4821', 'that denim jacket is crazy')}${msg('Fan 1307', 'piece 2 >>> piece 1')}${msg('mia_k', 'colorway on that hoodie though')}${msg('Fan 9055', "designer_two got something coming, watch")}${msg('jaylen', 'the stitching on that 🔥')}</div>
    <div class="say"><input placeholder="Say something…" disabled><button class="btn sm" disabled>Send</button></div><p class="small" style="margin:0">Sign in to chat and vote.</p></div>`;
  } else {
    const row = (n, i, h, rec, city, pts, top) => `<div class="rk"><span class="n">${n}</span><span class="av${top ? ' top' : ''}">${i}</span><span><span class="handle">${h}</span><br><span class="small">${rec} · ${city}</span></span><span class="p">${pts}<small>pts</small></span></div>`;
    b = `${note('This is what rankings look like once battles start.')}<a class="back" href="#/rankings">← Rankings</a><h1>RANKINGS</h1><p class="small" style="margin:0">Season 1 · ends Mar 31 · points reset every 3 months</p>
    <div class="wrap"><button class="pill" aria-pressed="true">Streetwear</button><button class="pill">Avant-garde</button><button class="pill">Vintage / Thrift</button></div>
    <div class="title">Best Streetwear Designer: @designer_three</div>
    <div class="card lime" style="flex-direction:row;align-items:center;gap:14px"><span class="av top" style="width:64px;height:64px;font-size:24px">D3</span><span style="flex:1"><b style="font-size:17px">@designer_three</b><br><span class="small">11–1 · Los Angeles · 6 win streak</span></span><span class="big tlime" style="font-size:30px;text-align:right">35<small class="small" style="display:block;font-family:Inter">pts</small></span></div>
    ${row(2, 'D1', '@designer_one', '9–3', 'Oakland', 30)}${row(3, 'D5', '@designer_five', '8–3', 'Minneapolis', 27)}${row(4, 'D2', '@designer_two', '7–4', 'Fresno', 25)}${row(5, 'D6', '@designer_six', '5–5', 'San Diego', 20)}${row(6, 'D7', '@designer_seven', '3–6', 'Sacramento', 13)}
    <div class="card"><p class="lbl">How points work</p><div class="pts"><span>Win</span><b>+3</b><span>Loss (you showed up)</span><b>+1</b><span>Beat someone ranked higher</span><b>+2</b><span>No-show</span><b>−2</b></div><p class="small" style="margin:0">The #1 designer in each style holds the title when the season ends.</p></div>`;
  }
  return `<div class="testzone">${b}<div class="testmark" aria-hidden="true"><span>BETA</span><span>BETA</span><span>BETA</span><span>BETA</span></div></div>`;
}

// ---------- in-app streaming (LiveKit) ----------
const LK = { room: null, local: null, facing: 'environment' };
const isAppStream = y => /^app$/i.test(String(y || '').trim());
function loadLK() {
  if (window.LivekitClient) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/livekit-client@2/dist/livekit-client.umd.min.js'; s.onload = ok; s.onerror = () => no(new Error('Could not load the video player. Check your connection.')); document.head.appendChild(s); });
}
async function lkToken(room) {
  const { data } = await sb.auth.getSession();
  const r = await fetch(SUPABASE_URL + '/functions/v1/livekit-token', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + (data.session?.access_token || SUPABASE_KEY) }, body: JSON.stringify({ room }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not connect to the stream.'); return j;
}
async function lkStopLocal() { const r = LK.room; for (const t of LK.local || []) { try { await r?.localParticipant.unpublishTrack(t); } catch {} t.stop(); } LK.local = null; }
async function lkLeave() { await lkStopLocal(); const r = LK.room; LK.room = null; LK.roomName = null; LK.sound = false; if (r) try { await r.disconnect(); } catch {} }
function lkControls() {
  const ctl = document.getElementById('lkctl'); if (!ctl) return;
  const mine = LK.canPublish && (!LK.want || LK.want === LK.identity);
  ctl.innerHTML = LK.local ? `<button class="btn ghost sm" data-act="lkflip">Flip camera</button><button class="btn red sm" data-act="lkstop">End my stream</button>`
    : `<button class="btn ghost sm" data-act="lksound">Tap for sound</button>${mine ? '<button class="btn red sm" data-act="lkgo">Go live</button>' : (LK.roomName === 'practice' || !LK.want) ? '<button class="btn sm" disabled>Go live · Not available at the moment</button>' : ''}`;
}
function lkPick() {
  const room = LK.room, v = document.getElementById('lkv'), w = document.getElementById('lkw'), box = document.getElementById('lkbox');
  if (!room || !v || LK.local) return;
  let vt = null; const at = [];
  room.remoteParticipants.forEach(p => { if (LK.want && p.identity !== LK.want) return; p.trackPublications.forEach(pub => { if (!pub.track) return; if (pub.kind === 'video' && !vt) vt = pub.track; if (pub.kind === 'audio') at.push(pub.track); }); });
  const pr = document.getElementById('lkpromo');
  if (vt) { vt.attach(v); v.style.display = ''; if (pr) { pr.style.display = 'none'; pr.pause(); } at.forEach(a => { if (!a.attachedElements.length) { const el = a.attach(); el.hidden = true; box.appendChild(el); } }); w.style.display = 'none'; }
  else { v.srcObject = null; v.style.display = 'none'; if (pr) { pr.style.display = ''; pr.play().catch(() => {}); } w.style.display = ''; w.textContent = LK.roomName === 'practice' ? 'Going live soon · Check back' : 'Waiting for the designer to go live…'; }
}
async function lkJoin(roomName, box, want) {
  await lkLeave();
  box.innerHTML = `<div class="sframe"><div class="stage"><video id="lkpromo" src="promo.mp4" playsinline autoplay muted loop preload="auto" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video><video id="lkv" playsinline autoplay muted style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;display:none"></video><div id="lkw" class="lkpill">Connecting…</div></div><a class="sbar" ${HOUSE_LINK}>${houseBar()}</a></div><div class="wrap" id="lkctl" style="margin-top:10px"></div>`;
  try {
    await loadLK(); const t = await lkToken(roomName);
    if (!document.body.contains(box)) return;
    const { Room, RoomEvent } = LivekitClient;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    Object.assign(LK, { room, roomName, canPublish: t.canPublish, identity: t.identity, want });
    room.on(RoomEvent.TrackSubscribed, lkPick).on(RoomEvent.TrackUnsubscribed, lkPick).on(RoomEvent.ParticipantDisconnected, lkPick)
      .on(RoomEvent.Disconnected, () => { const w = document.getElementById('lkw'); if (w && LK.room === null) return; if (w) { w.style.display = ''; w.textContent = 'Disconnected. Pull down to refresh.'; } });
    await room.connect(t.url, t.token); lkPick(); lkControls();
  } catch (e) { const w = document.getElementById('lkw'); if (w) w.textContent = e.message; }
}
async function lkAct(a) {
  const { createLocalTracks, VideoPresets } = window.LivekitClient || {};
  if (a === 'lksound') { try { await LK.room?.startAudio(); } catch {} const v = document.getElementById('lkv'); if (v) v.muted = false; document.querySelectorAll('#lkbox audio').forEach(x => x.play().catch(() => {})); toast('Sound on'); return; }
  if (a === 'lkgo') {
    if (!LK.room) return;
    try {
      const tracks = await createLocalTracks({ audio: true, video: { facingMode: LK.facing, resolution: VideoPresets.h720.resolution } });
      for (const t of tracks) await LK.room.localParticipant.publishTrack(t);
      LK.local = tracks; const lv = document.getElementById('lkv'); lv.style.display = ''; tracks.find(t => t.kind === 'video')?.attach(lv); const pr = document.getElementById('lkpromo'); if (pr) { pr.style.display = 'none'; pr.pause(); }
      document.getElementById('lkw').style.display = 'none'; lkControls(); toast("You're live! Keep the app open.");
    } catch (e) { toast('Could not start your camera. Allow camera and microphone access, then try again.'); }
    return;
  }
  if (a === 'lkflip') { LK.facing = LK.facing === 'environment' ? 'user' : 'environment'; const v = (LK.local || []).find(t => t.kind === 'video'); try { await v?.restartTrack({ facingMode: LK.facing }); } catch {} return; }
  if (a === 'lkstop') { await lkStopLocal(); lkPick(); lkControls(); toast('Your stream ended.'); }
}
// Sample chat on the Live page (just for show)
const FAKE_CHAT = [['Fan 4821', 'yooo we live 🔥'], ['mia_k', 'that jacket is crazy'], ['Fan 1307', 'who designed that??'], ['jaylen', 'the stitching on that is clean'], ['Fan 9055', 'colorway goes hard'], ['dre.fits', 'need that in a size L asap'], ['Fan 2210', 'streetwear really going up rn'], ['nia.styles', 'drop the link!!'], ['Fan 7734', 'first time here, this is fire'], ['kev', 'who y\'all voting for?'], ['Fan 3318', 'that fit is a 10/10'], ['lex', 'Battle of Designrs on top 🏆']];
const fakeChatCard = () => `<div class="card"><div class="between"><p class="lbl">Live chat</p><span class="tag">Sample</span></div><div class="chat" id="fakechat" style="max-height:240px"></div>
  <div class="say"><input placeholder="Chat opens when we're live" disabled><button class="btn sm" disabled>Send</button></div><p class="small" style="margin:0">This is an example of how chat will look.</p></div>`;
function startFakeChat() {
  const box = document.getElementById('fakechat'); if (!box) return;
  let i = 0;
  const add = () => { const c = document.getElementById('fakechat'); if (!c) return; const [n, m] = FAKE_CHAT[i++ % FAKE_CHAT.length];
    c.insertAdjacentHTML('beforeend', `<div class="msg" style="animation:fade .3s ease"><b>${esc(n)}</b><span>${esc(m)}</span><span></span></div>`);
    while (c.children.length > 8) c.firstElementChild.remove(); c.scrollTop = c.scrollHeight; };
  for (let k = 0; k < 4; k++) add();
  S.timers.push(setInterval(add, 2500));
}

function viewGoLive() {
  if (!isAdmin()) return `<a class="back" href="#/">← Home</a><h1>LIVE</h1>
  <p class="body">Watch Battle of Designrs live right here when we're on.</p>
  <div id="lkbox"></div>
  <p class="small">Going live yourself isn't available at the moment. Designers go live inside their battles.</p>
  ${fakeChatCard()}`;
  return `<a class="back" href="#/">← Home</a><h1>LIVE</h1>
  <p class="body">Only you can go live here. Everyone else can watch, and their Go live button says "Not available at the moment."</p>
  <div id="lkbox"></div>
  <div class="card"><p class="lbl lime">How to test</p><ol class="body" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
  <li>On your phone, sign in and tap <b>Go live</b>. Allow the camera and microphone.</li>
  <li>To watch, open this page on a second phone (anyone can watch).</li>
  <li>They tap <b>Tap for sound</b> to hear you.</li>
  <li>Tap <b>End my stream</b> when you're done. Free plan: 5,000 viewer-minutes a month.</li></ol></div>
  ${fakeChatCard()}`;
}

// ---------- in-app live show ----------
// Both stream boxes set to "app" in Admin = the full in-app show:
// green room (READY) → 20s countdown → split-screen intros (90s each) → coin flip (winner picks order)
// → round 1 full screen → 2-min intermission (sponsor) → round 2 full screen → 60s split face-off → voting.
const isShow = () => true; // all battles stream in the app now (no YouTube)
const SHOW_LIVE = ['greenroom', 'countdown', 'introA', 'introB', 'flip', 'round1', 'intermission', 'round2', 'faceoff'];
const SHOW_MAP = { greenroom: 'upcoming', countdown: 'flip', introA: 'flip', introB: 'flip', flip: 'flip', round1: 'live1', intermission: 'live1', round2: 'live2', faceoff: 'live2' };
// House sponsor: fills every open ad spot (top sign, stream frames, intermission, game billboards) until a paid sponsor takes it
const HOUSE = { name: 'Gear Locker LA', where: 'West Hollywood, CA', logo: 'img/gearlocker.jpg', url: 'https://www.google.com/maps/search/?api=1&query=Gear+Locker+LA+West+Hollywood' };
const HOUSE_LINK = `href="${HOUSE.url}" target="_blank" rel="noopener"`;
const houseBar = () => `<img class="slogo" src="${HOUSE.logo}" alt=""><span>Sponsored by</span> <b>${HOUSE.name}</b>`;
function showTimes(b) {
  const L = new Date(b.live_at || b.starts_at).getTime(), s = x => L + x * 1e3;
  const r1e = s(215) + (20 + (b.extra_live1 || 0)) * MIN, im = r1e + 120e3, r2e = im + (20 + (b.extra_live2 || 0)) * MIN;
  return { L, cd: s(20), ia: s(110), ib: s(200), flip: s(215), r1e, im, r2e, fo1: r2e + 30e3, fo: r2e + 60e3 };
}
function showStageOf(b, now = Date.now()) {
  if (b.no_show || b.status === 'ended') return 'done';
  if (!b.live_at || now < new Date(b.live_at).getTime()) return now >= new Date(b.starts_at).getTime() - 15 * MIN ? 'greenroom' : 'upcoming';
  const t = showTimes(b);
  for (const [k, v] of [['countdown', t.cd], ['introA', t.ia], ['introB', t.ib], ['flip', t.flip], ['round1', t.r1e], ['intermission', t.im], ['round2', t.r2e], ['faceoff', t.fo]]) if (now < v) return k;
  return now < new Date(b.vote_closes_at).getTime() ? 'voting' : 'done';
}
function sponsorBar(b) {
  return b.sponsor ? `<span>Sponsored by</span> <b>${esc(b.sponsor)}</b>` : houseBar();
}
const sponsorHref = b => b.sponsor ? '' : HOUSE_LINK;
function showSlotIdx(b, id) { return id === b.designer_a ? 0 : id === b.designer_b ? 1 : -1; }
function showActive(b, st, now = Date.now()) {
  const fi = b.first_slot === 1 ? 1 : 0, t = showTimes(b);
  return { introA: 0, introB: 1, round1: fi, round2: 1 - fi, faceoff: now < t.fo1 ? fi : 1 - fi }[st] ?? -1;
}
async function showConnect(b, publish) {
  const name = 'battle-' + b.id;
  if (LK.room && LK.roomName === name) { if (publish && !LK.local) await showPublish(b); return; }
  if (LK.connecting === name || (LK.failName === name && Date.now() - LK.failAt < 10000)) return; LK.connecting = name;
  try {
    await lkLeave(); await loadLK();
    const t = await lkToken(name);
    const { Room, RoomEvent } = LivekitClient;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    room.on(RoomEvent.Disconnected, () => { if (LK.room === room) { LK.room = null; LK.local = null; LK.roomName = null; } });
    Object.assign(LK, { room, roomName: name, canPublish: t.canPublish, identity: t.identity });
    const re = () => showAttach(b.id);
    room.on(RoomEvent.TrackSubscribed, re).on(RoomEvent.TrackUnsubscribed, re).on(RoomEvent.ParticipantDisconnected, re).on(RoomEvent.ParticipantConnected, re);
    await room.connect(t.url, t.token); showAttach(b.id);
    if (publish && t.canPublish) await showPublish(b);
  } catch (e) { if (LK.failName !== name) toast(e.message || 'Could not connect to the stream.'); LK.failName = name; LK.failAt = Date.now(); }
  finally { LK.connecting = null; }
}
async function showPublish(b) {
  if (!LK.room || LK.local) return;
  const { createLocalTracks, VideoPresets } = LivekitClient;
  const tracks = await createLocalTracks({ audio: true, video: { facingMode: LK.facing === 'environment' ? 'environment' : 'user', resolution: VideoPresets.h720.resolution } });
  for (const t of tracks) await LK.room.localParticipant.publishTrack(t);
  LK.local = tracks; showAttach(b.id);
  // Came back after dropping during your own round? Add 2 minutes (max twice per battle).
  const key = 'bod-live-' + b.id, st = showStageOf(b), act = showActive(b, st), mine = showSlotIdx(b, S.myDesigner?.id);
  let was = false; try { was = !!localStorage.getItem(key); localStorage.setItem(key, '1'); } catch {}
  if (was && (st === 'round1' || st === 'round2') && act === mine) { const { data } = await sb.rpc('show_reconnect', { bid: b.id }); if (data === 'added') toast('Welcome back! 3 minutes were added to your round.'); }
}
function showAttach(id) {
  const b = S.battles.find(x => x.id === id), show = document.getElementById('show'); if (!b || !show || !LK.room) return;
  const have = [false, false];
  LK.room.remoteParticipants.forEach(p => {
    const idx = p.identity === 'd:' + b.designer_a ? 0 : p.identity === 'd:' + b.designer_b ? 1 : -1; if (idx < 0) return;
    p.trackPublications.forEach(pub => {
      const tr = pub.track; if (!tr) return;
      if (pub.kind === 'video') { have[idx] = true; const v = document.getElementById('v-' + idx); if (v && !tr.attachedElements.includes(v)) tr.attach(v); }
      if (pub.kind === 'audio') { let a = document.getElementById('a-' + idx); if (!a) { a = document.createElement('audio'); a.id = 'a-' + idx; a.autoplay = true; show.appendChild(a); } if (!tr.attachedElements.includes(a)) tr.attach(a); }
    });
  });
  const mine = showSlotIdx(b, S.myDesigner?.id);
  if (mine >= 0 && LK.local) { const lv = LK.local.find(t => t.kind === 'video'), v = document.getElementById('v-' + mine); if (lv && v && !lv.attachedElements.includes(v)) lv.attach(v); have[mine] = true; }
  [0, 1].forEach(i => { const o = document.getElementById('off-' + i); if (o) o.style.display = have[i] ? 'none' : ''; });
  showAudio(b);
}
function showAudio(b) {
  const act = showActive(b, showStageOf(b));
  [0, 1].forEach(i => { const a = document.getElementById('a-' + i); if (a) { a.muted = !(LK.sound && i === act); if (!a.muted) a.play().catch(() => {}); } });
}
function fsBody(on) { document.body.classList.toggle('fsopen', !!on); }
function fsChat() {
  const c = document.getElementById('fschat'); if (!c) return;
  let blocked = []; try { blocked = JSON.parse(localStorage.getItem('bod-blocked') || '[]'); } catch {}
  const list = (S.chat || []).filter(m => !m.removed && !blocked.includes(m.user_id)).slice(-6);
  c.innerHTML = list.map(m => `<div class="fsmsg"><b>${esc(m.display_name)}</b> ${esc(m.body)}</div>`).join('');
}
function renderShow(b) {
  const el = document.getElementById('b-stage'); if (!el) return;
  if (!S.user) { if (!document.getElementById('membersonly')) el.innerHTML = `<div id="membersonly" class="sframe"><div class="card" style="border:0;border-radius:12px 12px 0 0;text-align:center;align-items:center;padding:28px 16px"><p class="lbl lime">Members only</p><h2 style="font-size:28px">SIGN IN TO WATCH</h2><p class="body">This battle is only for people who signed up. Sign in with your email to watch, chat and vote.</p><a class="btn full" href="#/me">Sign in</a></div><a class="sbar" ${sponsorHref(b)}>${sponsorBar(b)}</a></div>`; return; }
  const st = showStageOf(b), now = Date.now(), t = showTimes(b), id = b.id;
  const mine = showSlotIdx(b, S.myDesigner?.id), fi = b.first_slot === 1 ? 1 : 0;
  const hA = esc(handleOf(b.designer_a)), hB = esc(handleOf(b.designer_b)), H = i => i === 0 ? hA : hB;
  if (!document.getElementById('show')) {
    el.innerHTML = `<div id="show"><div class="sframe"><div class="sstage" id="sstage">
      ${[0, 1].map(i => `<div class="vbox" id="vb-${i}"><video id="v-${i}" playsinline autoplay muted></video><div class="off" id="off-${i}">${H(i)}<br><span class="small">Waiting for video…</span></div><span class="nm">${H(i)}</span><span class="look" id="look-${i}"></span></div>`).join('')}
      <div class="sover" id="sover"></div>
      <div class="fshud" id="fshud">
        <div class="fstop"><span class="fslive"><span>LIVE</span></span><div class="fsinfo"><b id="fslabel"></b><span class="fsclock" id="fsclock"></span></div><span class="fseye" id="fseye"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><span id="fseyen">0</span></span><button class="fsx" data-act="shfsoff" data-id="${id}" aria-label="Exit full screen">✕</button></div>
        <div class="fsup" id="fsup"></div>
        <div class="fsbot"><div class="fschat" id="fschat"></div><div class="fsctl" id="fsctl"></div>${mine < 0 ? `<form class="fssay" id="fssay"><input id="fssay-t" maxlength="200" placeholder="Say something…" autocomplete="off"><button class="btn sm">Send</button></form>` : ''}</div>
      </div></div><a class="sbar" id="sbar"></a></div>
      <div class="between" style="margin-top:10px"><b id="slabel"></b><span class="clock" id="sclock" style="font-size:22px"></span></div>
      <div class="wrap" id="sctl" style="margin-top:8px"></div><p class="small" id="snote" style="margin:6px 0 0"></p></div>`;
  }
  const bar = document.getElementById('sbar'), bk = b.sponsor || '';
  if (bar.dataset.k !== bk || !bar.innerHTML) { bar.dataset.k = bk; bar.innerHTML = sponsorBar(b); if (b.sponsor) { bar.removeAttribute('href'); bar.removeAttribute('target'); } else { bar.setAttribute('href', HOUSE.url); bar.setAttribute('target', '_blank'); bar.setAttribute('rel', 'noopener'); } }
  // layout
  const act = showActive(b, st, now);
  const layout = ['round1', 'round2'].includes(st) ? 'full-' + act : st === 'intermission' ? 'none' : 'split';
  document.getElementById('sstage').className = 'sstage ' + layout + (act >= 0 && layout === 'split' ? ' act-' + act : '');
  [0, 1].forEach(i => { const l = document.getElementById('look-' + i); l.textContent = ''; l.style.display = 'none'; });
  // overlay, label, clock
  const end = { greenroom: b.live_at ? new Date(b.live_at).getTime() : new Date(b.starts_at).getTime(), countdown: t.cd, introA: t.ia, introB: t.ib, flip: t.flip, round1: t.r1e, intermission: t.im, round2: t.r2e, faceoff: t.fo }[st];
  const left = Math.max(0, end - now), secs = Math.ceil(left / 1e3);
  const fw = b.flip_winner, chip = (i, r) => `<span class="schip ${r ? 'on' : ''}">${r ? '✓' : '…'} ${H(i)}</span>`;
  let over = '', label = '';
  if (st === 'greenroom') {
    label = b.live_at ? 'Both ready · starting soon' : 'Green room';
    over = `<div class="sbox"><p class="lbl lime">${b.live_at ? 'Both designers are ready' : 'Designers checking in'}</p><div class="wrap" style="justify-content:center">${chip(0, b.ready_a)}${chip(1, b.ready_b)}</div><p class="small" style="margin:6px 0 0">${b.live_at ? 'The show starts at the scheduled time.' : 'The show starts when both are ready.'}</p></div>`;
  } else if (st === 'countdown') { label = 'Starting'; over = `<div class="scount">${secs}</div>`; }
  else if (st === 'introA' || st === 'introB') label = `Intro · ${H(act)}`;
  else if (st === 'flip') {
    label = 'Coin flip';
    const into = now - t.ib, chose = b.first_slot !== fw;
    over = into < 5000 ? `<div class="sbox"><div class="coin2">${H(fw).replace('@', '').slice(0, 2).toUpperCase()}</div><p class="lbl lime" style="margin:8px 0 0">Flipping…</p></div>`
      : `<div class="sbox"><p class="lbl lime">${H(fw)} wins the flip!</p><p class="body" style="margin:4px 0 0">${chose || now - t.ib > 14000 ? `<b>${H(fi)}</b> goes first.` : `${H(fw)} is choosing to go first or second…`}</p></div>`;
  } else if (st === 'round1' || st === 'round2') label = `${st === 'round1' ? 'Round 1' : 'Round 2'} · ${H(act)}`;
  else if (st === 'intermission') {
    label = 'Intermission';
    over = `<div class="sbox wide"><p class="lbl">Up next</p><p class="big" style="font-size:30px;margin:2px 0">${H(1 - fi)}</p><p class="small" style="margin:0 0 10px">20 minutes</p><div class="spon">${b.sponsor ? `<span class="small">Brought to you by</span><b>${esc(b.sponsor)}</b>` : `<span class="small">Brought to you by</span><span class="sponrow"><img class="slogo lg" src="${HOUSE.logo}" alt=""><b>${HOUSE.name}</b></span>`}</div></div>`;
  } else if (st === 'faceoff') label = `Final word · ${H(act)}`;
  const so = document.getElementById('sover'); if (so.dataset.k !== over) { so.dataset.k = over; so.innerHTML = over; }
  document.getElementById('slabel').innerHTML = `<span class="dot"></span>${label}`;
  const ck = document.getElementById('sclock'); ck.textContent = st === 'countdown' ? '' : fmt(left);
  ck.style.color = (st === 'round1' || st === 'round2') ? (left <= 30e3 ? 'var(--red)' : left <= 120e3 ? '#F5C542' : '') : '';
  // controls
  let ctl = '', note = '';
  if (mine >= 0) {
    if (st === 'greenroom' && !b.live_at) ctl = (mine === 0 ? b.ready_a : b.ready_b) ? '<span class="tag vote">You\'re ready ✓</span>' : '<button class="btn sm" data-act="shready" data-id="' + id + '">Camera on + I\'m READY</button>';
    if (st === 'flip' && mine === fw && now - t.ib >= 5000) ctl = `<button class="btn sm" data-act="shfirst" data-id="${id}" data-v="1">I'll go first</button><button class="btn ghost sm" data-act="shfirst" data-id="${id}" data-v="0">I'll go second</button>`;
    if (LK.local) ctl += '<button class="btn ghost sm" data-act="lkflip">Flip camera</button>';
    else if (st !== 'greenroom' || b.live_at) ctl += `<button class="btn ghost sm" data-act="shcam" data-id="${id}">Turn camera on</button>`;
    note = { greenroom: 'Test your camera and mic, then tap READY. Stay on this screen for the whole show.', introA: mine === 0 ? 'You\'re on: introduce yourself and your brand (90 seconds).' : 'Your intro is next.', introB: mine === 1 ? 'You\'re on: introduce yourself and your brand (90 seconds).' : 'You\'re done with your intro.', round1: mine === act ? 'Your round: show your pieces your way. You have 20 minutes.' : 'Your opponent\'s round. Stay ready.', round2: mine === act ? 'Your round: show your pieces your way. You have 20 minutes.' : 'You\'re done. Stay on for the final word.', faceoff: mine === act ? 'Final word: 30 seconds. Make it count.' : 'Final word: you\'re up next or done.' }[st] || '';
  } else {
    ctl = st === 'greenroom' ? '' : LK.sound ? '<span class="tag">Sound on</span>' : `<button class="btn sm" data-act="shsound" data-id="${id}">Tap for sound</button>`;
    note = st === 'greenroom' ? 'Get comfortable. The show starts soon.' : st === 'faceoff' ? 'Voting opens right after this. One vote per person.' : 'Chat is open below.';
  }
  const sc = document.getElementById('sctl'); if (sc.dataset.k !== ctl) { sc.dataset.k = ctl; sc.innerHTML = ctl; }
  document.getElementById('snote').textContent = note;
  // full screen
  const fs = !(S.fsOff || {})[id];
  document.getElementById('show').classList.toggle('fs', fs); fsBody(fs);
  if (!fs) ctl += `<button class="btn ghost sm" data-act="shfson" data-id="${id}">Full screen</button>`;
  const sc2 = document.getElementById('sctl'); if (sc2.dataset.k !== ctl) { sc2.dataset.k = ctl; sc2.innerHTML = ctl; }
  const fc = document.getElementById('fsctl'), fctl = fs ? ctl : ''; if (fc.dataset.k !== fctl) { fc.dataset.k = fctl; fc.innerHTML = fctl; }
  document.getElementById('fslabel').textContent = label;
  const fck = document.getElementById('fsclock'); fck.textContent = st === 'countdown' ? '' : fmt(left); fck.style.color = ck.style.color;
  let eye = 0; if (LK.room) { eye = LK.room.numParticipants || (LK.room.remoteParticipants.size + 1); LK.room.remoteParticipants.forEach(p => { if (String(p.identity).startsWith('d:')) eye--; }); if (mine >= 0) eye--; }
  document.getElementById('fseyen').textContent = Math.max(0, eye).toLocaleString();
  const up = st === 'introA' ? H(1) : st === 'round1' ? H(1 - fi) : st === 'round2' ? 'Final word' : st === 'faceoff' ? 'Voting' : '';
  const upEl = document.getElementById('fsup'), upH = up ? `<span class="small">Up next</span> <b>${up}</b>` : '';
  if (upEl.dataset.k !== upH) { upEl.dataset.k = upH; upEl.innerHTML = upH; upEl.style.display = up ? '' : 'none'; }
  const ff = document.getElementById('fssay');
  if (ff && !ff.onsubmit) ff.onsubmit = async e => { e.preventDefault(); const inp = document.getElementById('fssay-t'), v = inp.value.trim(); if (!v) return; inp.value = ''; inp.blur(); const { error } = await sb.from('chat_messages').insert({ battle_id: id, display_name: S.profile?.display_name || 'fan', body: v }); if (error) toast(error.message); };
  if (!document.getElementById('fschat').dataset.on) { document.getElementById('fschat').dataset.on = '1'; fsChat(); }
  // stream connection: designers from the green room, viewers from the countdown
  if (mine >= 0 && (b.live_at || (st === 'greenroom' && (mine === 0 ? b.ready_a : b.ready_b)))) showConnect(b, true);
  else if (mine < 0 && st !== 'greenroom') showConnect(b, false);
  if (LK.room) showAudio(b);
  let notrack = false; try { notrack = !!localStorage.getItem('bod-notrack'); } catch {}
  if (st !== 'greenroom' && mine < 0 && !isAdmin() && !notrack && now - (S.viewPing || 0) > 60e3) { S.viewPing = now; let k = ''; try { k = localStorage.getItem('bod-vk') || ''; if (!k) { k = crypto.randomUUID(); localStorage.setItem('bod-vk', k); } } catch { k = 'x' + Math.random().toString(36).slice(2, 12); } sb.rpc('track_view', { bid: id, vkey: k }).then(() => {}, () => {}); }
}
async function showAct(a, id, el) {
  const b = S.battles.find(x => x.id === id); if (!b) return;
  if (a === 'shfsoff' || a === 'shfson') { S.fsOff = S.fsOff || {}; S.fsOff[id] = a === 'shfsoff'; renderShow(b); if (a === 'shfson') document.getElementById('show')?.scrollIntoView(); return; }
  if (a === 'shsound') { LK.sound = true; try { await LK.room?.startAudio(); } catch {} showAudio(b); renderShow(b); return; }
  if (a === 'shcam') { await showConnect(b, true); renderShow(b); return; }
  if (a === 'shready') {
    try { await showConnect(b, true); if (!LK.local) throw new Error('Allow camera and microphone access, then try again.');
      const { data, error } = await sb.rpc('show_ready', { bid: id }); if (error) throw error;
      toast(data === 'starting' ? 'Both ready! Starting…' : 'You\'re ready. Waiting for your opponent.'); } catch (e) { toast(e.message); }
    return;
  }
  if (a === 'shfirst') { const { error } = await sb.rpc('show_choose', { bid: id, go_first: el.dataset.v === '1' }); if (error) toast(error.message); return; }
  if (a === 'shlook') { const { error } = await sb.rpc('show_next_look', { bid: id }); if (error) toast(error.message); }
}

// ---------- Terms, Privacy, Designer Agreement (plain-language; have a lawyer review) ----------
const LEGAL_UPDATED = 'December 4, 2026';
const legalPage = (title, intro, parts) => `<a class="back" href="#/help">← Help</a><h1>${title}</h1><p class="small">Last updated ${LEGAL_UPDATED}</p><p class="body">${intro}</p>
  ${parts.map(([h, b]) => `<div class="card"><p class="lbl lime">${h}</p><div class="body" style="display:flex;flex-direction:column;gap:8px">${b}</div></div>`).join('')}
  <p class="small">Questions? Email <a href="mailto:battleofdesignrs@gmail.com">battleofdesignrs@gmail.com</a>.</p>`;
function viewTerms() {
  return legalPage('TERMS OF USE', 'Battle of Designrs is run by Contagious Enterprise LLC ("we"). By using the app, you agree to these terms.', [
    ['Who can use it', '<p>You must be 13 or older to sign up. Designers must be 18 or older.</p>'],
    ['Your account', '<p>You sign in with your email. Keep access to your email safe. One account per person.</p>'],
    ['Voting and chat', '<p>One vote per person per battle. No fake accounts, bots or vote buying. Chat rules apply: no hate, harassment, threats, spam or links. We can remove messages and remove or ban accounts that break the rules.</p>'],
    ['Battles, points and prizes', '<p>We run the battles, count votes and keep the rankings. Rules can change, especially during the testing phase, and we post changes in the app. Prizes are set by us or by the host of a battle and are only given as described for that battle.</p>'],
    ['Streams and content', '<p>Battles are streamed live and may be recorded, replayed and clipped. Don\'t post anything that isn\'t yours or that breaks the law.</p>'],
    ['No guarantees', '<p>The app is in testing and is provided "as is." It may have bugs or downtime. To the extent the law allows, we aren\'t liable for losses from using the app.</p>'],
    ['Changes', '<p>We may update these terms. If you keep using the app after an update, you accept the new terms.</p>'],
  ]);
}
function viewPrivacy() {
  return legalPage('PRIVACY POLICY', 'This explains what Battle of Designrs (Contagious Enterprise LLC) collects and how we use it.', [
    ['What we collect', '<p><b>Everyone:</b> your email (to sign you in), the name shown in chat, your votes, chat messages, follows and reminders.</p><p><b>Designers:</b> what you put in your application (name, handle, city, socials, style and photos) and your live video during battles.</p><p><b>Basic usage:</b> which pages of the app are visited and how long battles are watched, so we can improve the app and share total viewer numbers with sponsors.</p>'],
    ['How we use it', '<p>To run the app: sign you in, count votes, show chat, send battle reminders and, if you opt in, battle updates. We share total viewer numbers with sponsors, never your email.</p>'],
    ['What we don\'t do', '<p>We don\'t sell your personal information.</p>'],
    ['Services we use', '<p>Supabase (accounts and data), LiveKit (live video), Gmail (emails) and GitHub Pages (hosting the app). They handle data only to provide their service.</p>'],
    ['Your choices', '<p>Turn battle updates on or off on the Me page. To delete your account and data, email us and we\'ll take care of it.</p>'],
    ['Kids', '<p>The app isn\'t for children under 13, and we don\'t knowingly collect their information.</p>'],
  ]);
}
function viewDesignerAgreement() {
  return legalPage('DESIGNER AGREEMENT', 'If you apply or battle as a designer, you agree to the following.', [
    ['Eligibility', '<p>You are 18 or older, and the pieces you submit and show are your own original work.</p>'],
    ['Streaming and promotion', '<p>You allow Battle of Designrs to stream your battle live and to record, replay, clip and share it, including your name, handle, likeness and pieces, to promote you, the battle and the platform. You keep ownership of your designs.</p>'],
    ['Showing up', '<p>Be on time, check in, and follow the battle and chat rules. A no-show costs 2 points.</p>'],
    ['Prizes', '<p>Prizes are only what is announced for that battle, given by us or the battle\'s host, and may need you to share basic info (like how to send it).</p>'],
    ['Conduct', '<p>No hate, harassment or cheating (like fake votes). We can remove designers who break the rules.</p>'],
    ['Changes', '<p>Rules may change during testing. We\'ll post updates in the app.</p>'],
  ]);
}

// ---------- How to use the app ----------
// ---------- games ----------
function viewGames() {
  return `<div class="card" style="padding:0;overflow:hidden">
  <img src="game/cover.jpg?v=3" alt="Threads of Deception, Level 1. Ethan and Mia stand together on a split blue and pink background." style="width:100%;display:block;aspect-ratio:1">
  <div style="padding:16px;display:flex;flex-direction:column;gap:10px">
  <p class="lbl lime" style="margin:0">New game · Preview</p>
  <h2 style="font-size:32px">THREADS OF DECEPTION</h2>
  <p class="body" style="margin:0">Veneer House stole Ethan's designs. Sneak through Santee Alley with Mia to get them back. Stay out of the light.</p>
  <p class="small" style="margin:0">Sneak past the guards or fight them. Take them down from behind, tie them up, and save Mia's Super Punch for when you're cornered.</p>
  <p class="small" style="margin:0"><b class="tlime">Free to play.</b> Your run saves at every checkpoint.</p>
  <p class="small" style="margin:0">◎ <b style="color:var(--ink)">Beat goals, earn coins.</b> ${S.user ? 'Coins turn into Viewer Store tokens (10 coins = 1 token, up to 100 tokens a day). Out of lives? Spend 5 tokens to keep going.' : '<a href="#/me">Sign in</a> so your coins turn into Viewer Store tokens.'}</p>
  <p class="small" style="margin:0">We keep anonymous play stats (time played, how far you got) to improve the game.</p>
  <p class="small" style="margin:0">📱 Turn your phone sideways to play.</p>
  <button class="btn full" onclick="playTOD(this)">▶ Play Level 1</button>
  </div></div>`;
}
// game saves + tokens: signed in = saved on the server (any device), signed out = saved on this device
const TOD_KEY = 'tod_l1_save';
function todApi() {
  const local = { get: () => { try { return JSON.parse(localStorage.getItem(TOD_KEY)); } catch { return null; } }, set: v => { try { v ? localStorage.setItem(TOD_KEY, JSON.stringify(v)) : localStorage.removeItem(TOD_KEY); } catch {} } };
  if (!S.user) return { signedIn: false, load: async () => local.get(), save: async v => local.set(v), onExit: () => {} };
  const api = {
    signedIn: true, wallet: null,
    load: async () => { const { data, error } = await sb.from('game_progress').select('save').eq('level', 1).maybeSingle(); if (error) return local.get(); return data?.save || null; },
    save: async v => { local.set(v); await sb.rpc('game_save', { p_level: 1, p_save: v }); },
    // coins: the server pays goals (once each) and the daily challenge, then turns coins into store tokens (10 coins = 1 token, max 100 a day)
    claimCoins: async c => { const { data, error } = await sb.rpc('game_claim', { p_goals: c.goals, p_daily: !!c.daily, p_secs: c.secs }); if (error) return null; await api.refresh(); return data; },
    streak: async () => { const { data } = await sb.rpc('game_streak'); if (data?.paid) await api.refresh(); return data; },
    continueRun: async () => { const { data, error } = await sb.rpc('game_continue'); if (error || !data?.ok) { toast('Not enough tokens to continue'); return false; } if (api.wallet) api.wallet.tokens = data.balance; return true; },
    refresh: async () => { const { data } = await sb.rpc('game_wallet'); if (data) api.wallet = data; return data; },
    onExit: () => { loadWallet().catch(() => {}); },
  };
  return api;
}
function todTrack(d) {
  try { if (isAdmin() || localStorage.getItem('bod-notrack')) return; } catch {}
  const ua = navigator.userAgent, device = /iPhone|iPad|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Computer';
  return sb.rpc('log_play', { pid: d.pid, vkey: visitorKey(), src: 'app', mode: d.mode, device, secs: d.secs, part: d.part, furthest: d.furthest, deaths: d.deaths, tries: d.tries, finished: d.finished, stars: d.stars }).then(() => {}, () => {});
}
function playTOD(btn) {
  const go = async () => { const api = Object.assign(todApi(), { track: todTrack }); if (api.refresh) { try { await api.refresh(); } catch {} if (!api.wallet) delete api.claimCoins; } window.TOD.start('game/', api); };
  if (window.TOD) return go();
  if (btn) { btn.disabled = true; btn.textContent = 'Loading…'; }
  const s = document.createElement('script'); s.src = 'game/tod.js?v=75';
  s.onload = () => { if (btn) { btn.disabled = false; btn.textContent = '▶ Play Level 1'; } go(); };
  s.onerror = () => { if (btn) { btn.disabled = false; btn.textContent = '▶ Play Level 1'; } toast('Could not load the game. Check your connection.'); };
  document.head.appendChild(s);
}

function viewHelp() {
  const sec = (title, items) => `<details class="help"><summary>${title}</summary><ol class="body">${items.map(i => `<li>${i}</li>`).join('')}</ol></details>`;
  return `<a class="back" href="#/">← Home</a><h1>HOW TO USE THE APP</h1>
  <p class="body">Tap a topic to open it.</p>
  ${sec('Get the app on your phone', ['Open the link in <b>Safari</b> (iPhone) or <b>Chrome</b> (Android).', 'iPhone: tap <b>Share</b>, then <b>Add to Home Screen</b>, then <b>Add</b>.', 'Android: tap <b>Install app</b> or the ⋮ menu, then <b>Add to Home screen</b>.', 'Opened it from Instagram or TikTok? Tap ••• and <b>Open in browser</b> first.', '<a href="#" data-act="getapp">Show me the steps</a>'])}
  ${sec('Sign up and sign in', ['Go to the <b>Me</b> tab and enter your email. No password needed.', 'We email you a sign-in link and a 6-digit code.', 'Not in your inbox? Check <b>Spam</b> or <b>Junk</b>, and tap <b>"Not spam"</b> so the link works.', 'Using the app from your home screen? Type the <b>code</b> instead of tapping the link.'])}
  ${sec('Watch a battle', ['Open the <b>Battles</b> tab and tap a battle. Tap <b>Remind me</b> and we\'ll email you 24 hours and 15 minutes before it starts.', 'The show: designers check in, a 20-second countdown, intros, a coin flip, then each designer takes the full screen for up to 20 minutes, with a 2-minute break between.', 'Tap <b>Tap for sound</b> to hear the designers.', 'Chat is under the video. Keep it about the clothes, not the person.'])}
  ${sec('Vote', ['Voting opens for <b>1 hour</b> after both designers finish, so you can vote even if you missed it live.', 'Sign in to vote. One vote per person per battle.', 'Results show when voting closes. Under 10 votes is a no contest, and a tie gets 10 more minutes.'])}
  ${sec('Rankings and points', ['Win <b>+3</b>, loss <b>+1</b>, no-show <b>−2</b>.', 'Each style has its own rankings: Streetwear, Avant-garde and Vintage / Thrift.', 'Seasons last 3 months. The #1 designer in each style holds the title.'])}
  ${sec('For designers', ['Sign up on the <b>Me</b> tab, then fill out the application with 4 pieces you made, your style, socials and city.', 'We review every application and will get back to you if you made it.', 'Once approved, you get your own page where you can post outfits.', 'Battle day: open your battle 15 minutes early, tap <b>Camera on + I\'m READY</b>, and stay on the screen for the whole show.', 'Use a tripod, good lighting and strong Wi-Fi. Use <b>Flip camera</b> to switch between your face and your pieces, and <b>Next look</b> as you show each piece.'])}
  ${sec('For brands, sponsors and investors', ['Want to host battles, sponsor the stream or invest? <a href="#/partner">Get in touch here</a>.', 'See how hosting will work: <a href="#/host">hosting plans</a>.'])}
  ${sec('Something not working?', ['<b>Page looks old or stuck:</b> close the app all the way and open it again.', '<b>No sign-in email:</b> check Spam or Junk, and wait a minute before asking for a new one.', '<b>No sound:</b> tap <b>Tap for sound</b> and turn your volume up.', '<b>Video won\'t load:</b> check your Wi-Fi, then pull down to refresh.', '<b>Camera blocked (designers):</b> on iPhone, go to Settings › Safari › Camera and Microphone, and set them to Allow.'])}
  <div class="card lime"><p class="lbl lime">Questions? Contact support</p>
  <p class="body" style="margin:0">We're here to help. Reach us anytime and we'll get back to you.</p>
  <a class="btn full" href="mailto:battleofdesignrs@gmail.com?subject=Battle%20of%20Designrs%20support">Email support</a>
  <a class="btn ghost full" href="${IG}" target="_blank" rel="noopener">DM us on Instagram</a>
  <p class="small" style="margin:0;text-align:center">battleofdesignrs@gmail.com</p></div>
  <p class="small" style="text-align:center"><a href="#/terms">Terms</a> · <a href="#/privacy">Privacy</a> · <a href="#/designer-agreement">Designer Agreement</a></p>`;
}

// ---------- visitor tracker (shows in Admin → Activity) ----------
function visitorKey() { let k = ''; try { k = localStorage.getItem('bod-vk') || ''; if (!k) { k = crypto.randomUUID(); localStorage.setItem('bod-vk', k); } } catch { k = 'x' + Math.random().toString(36).slice(2, 12); } return k; }
function pageLabel(p, arg) {
  const b = p === 'battle' ? S.battles.find(x => x.id === arg) : null;
  return ({ '': 'Home', battles: 'Battles', battle: b ? `Battle: ${b.style} (${handleOf(b.designer_a)} vs ${handleOf(b.designer_b)})` : 'Battle', rankings: `Rankings: ${S.rstyle}`, designers: 'Designers', d: `Designer page: ${arg || ''}`, me: S.user ? 'Me (signed in)' : 'Sign up page', admin: 'Admin', partner: 'Sponsors & investors', about: 'About & rules', host: 'Host preview', challenge: 'Challenge preview', profile: 'Profile preview', golive: 'Live', help: 'How to use the app', terms: 'Terms', privacy: 'Privacy', 'designer-agreement': 'Designer Agreement', example: `Example ${arg || ''}` })[p] || p;
}
function trackInstall() {
  if (!isStandalone() || isAdmin()) return;
  try { if (localStorage.getItem('bod-notrack')) return; } catch {}
  const ua = navigator.userAgent, plat = /iPhone|iPad|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Other';
  sb.rpc('track_install', { vkey: visitorKey(), platform: plat }).then(() => {}, () => {});
}
function trackPage(p, arg) {
  try { if (isAdmin() || /[?&]notrack=1/.test(location.search)) localStorage.setItem('bod-notrack', '1'); if (localStorage.getItem('bod-notrack')) return; } catch {}
  if (isAdmin()) return; sb.rpc('track_page', { vkey: visitorKey(), page: pageLabel(p, arg).slice(0, 80) }).then(() => {}, () => {}); }
async function drawGameStats() {
  const box = document.getElementById('gamestats'); if (!box) return;
  const { data: g } = await sb.rpc('admin_game_stats'); if (!g || !document.getElementById('gamestats')) return;
  const t = s => s >= 3600 ? Math.floor(s / 3600) + 'h ' + Math.round(s % 3600 / 60) + 'm' : Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's';
  const where = ['Alley', 'Loading dock', 'Sewing floor'];
  box.innerHTML = `<div class="stats"><div><b>${g.players}</b><span>Players</span></div><div><b>${g.plays}</b><span>Plays (${g.today} today)</span></div><div><b>${t(g.avg_secs)}</b><span>Avg time played</span></div></div>
  <div class="stats" style="margin-top:8px"><div><b>${g.finished}</b><span>Beat Level 1</span></div><div><b>${g.finished ? t(g.avg_finish_secs) : '–'}</b><span>Avg time to beat it</span></div><div><b>${g.reached.alley} / ${g.reached.dock} / ${g.reached.sew}</b><span>Stopped in alley / dock / factory</span></div></div>
  <p class="small" style="margin:6px 0 2px"><b style="color:var(--ink)">Modes:</b> ${Object.entries(g.modes).map(([m, n]) => esc(m) + ' (' + n + ')').join(' · ') || 'none yet'}</p>
  <div class="chat" style="max-height:320px">${g.recent.map(r => `<div class="msg"><b>${r.finished ? '\u2605'.repeat(r.stars) + ' Beat it' : 'Reached ' + where[Math.min(2, r.part)]}</b><span>${t(r.secs)} · ${esc(r.mode)} · ${r.deaths} deaths · ${esc(r.device || '')} · ${esc(r.src)}</span><span class="small">${new Date(r.started_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></div>`).join('') || '<p class="small">No plays yet.</p>'}</div>`;
}
async function drawActivity() {
  const box = document.getElementById('activity'); if (!box) return;
  const { data: a } = await sb.rpc('admin_activity'); if (!a || !document.getElementById('activity')) return;
  const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 60e3); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : Math.round(m / 60) + 'h ago'; };
  box.innerHTML = `<div class="stats"><div><b>${a.online_now}</b><span>On the app now</span></div><div><b>${a.visitors_today}</b><span>Visitors today</span></div><div><b>${a.views_today}</b><span>Page views today</span></div></div>
  <div class="stats" style="margin-top:8px"><div><b>${a.visitors_all}</b><span>Visitors all-time</span></div><div><b>${a.installs}</b><span>On home screens</span></div><div><b>${a.installs_iphone} / ${a.installs_android}</b><span>iPhone / Android</span></div></div>
  <p class="small" style="margin:6px 0 2px"><b style="color:var(--ink)">Top pages today:</b> ${a.top_pages.map(t => `${esc(t.page)} (${t.n})`).join(' · ') || 'none yet'}</p>
  <div class="chat" style="max-height:320px">${a.feed.map(f => `<div class="msg"><b>${esc(f.who)}</b><span>${esc(f.page)}</span><span class="small">${ago(f.created_at)}</span></div>`).join('') || '<p class="small">No visits yet.</p>'}</div>`;
}

// ---------- router ----------
// Viewer Store preview (TEST). Viewers earn free tokens by using the app and spend them on brand drops.
const STORE_ITEMS = [
  { id: 'ep-hoodie-black', brand: 'Expensive Paradise', name: 'Nocturnal Winter hoodie · Black', cost: 6000, stock: 25, img: 'img/ep-hoodie-black.jpg?v=3' },
  { id: 'ep-hoodie-gray', brand: 'Expensive Paradise', name: 'Nocturnal Winter hoodie · Dark gray', cost: 6000, stock: 25, img: 'img/ep-hoodie-gray.jpg?v=1' },
  { id: 'ep-hoodie-sage', brand: 'Expensive Paradise', name: 'Nocturnal Winter hoodie · Sage blue', cost: 6000, stock: 25, img: 'img/ep-hoodie-sage.jpg' }
];
async function loadWallet() { if (!S.user) { S.wallet = null; return; } const { data } = await sb.rpc('my_wallet'); S.wallet = data || null; setWho(); }
async function viewStore() {
  const { data: cnt } = await sb.rpc('store_save_counts'); const counts = Object.fromEntries((cnt || []).map(r => [r.item_id, r.n]));
  if (S.user) await loadWallet();
  const w = S.wallet, bal = w?.balance || 0, saves = new Set(w?.saves || []), tk = n => `<span class="tlime" style="font-weight:800">◎ ${n.toLocaleString()}</span>`;
  const wallet = S.user ? `<div class="card lime" style="gap:10px"><div style="display:flex;align-items:center;gap:14px"><span style="flex:1"><span class="small">Your tokens</span><br><span class="big tlime" style="font-size:40px">◎ ${bal.toLocaleString()}</span></span>${S.checkin?.earns ? `<span style="text-align:right"><b style="font-size:20px">🔥 ${S.checkin.streak || 1}</b><br><span class="small">day streak</span></span>` : ''}</div>
    ${S.checkin && !S.checkin.earns ? '<p class="small" style="margin:0">Designer accounts don\'t earn tokens. Only viewers do.</p>' : ''}
    ${(w?.history || []).length ? `<details class="phasebox"><summary>How you earned it <span>See all ›</span></summary><div class="pts" style="margin-top:8px">${w.history.map(h => `<span>${esc(h.reason)} <span class="small">· ${new Date(h.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span></span><b>+${h.amount}</b>`).join('')}</div></details>` : ''}</div>`
    : `<div class="card lime" style="gap:8px"><b style="font-size:17px">Start earning today</b><p class="small" style="margin:0;color:var(--soft)">Sign up free. The first ${FAN_GOAL.toLocaleString()} get ${tk(FOUNDING_BONUS)} to start, then earn more every day.</p><a class="btn full" href="#/me">Sign up free</a></div>`;
  const live = '<span class="tag" style="font-size:10px;padding:2px 7px;border-color:var(--lime);color:var(--lime)">Live now</span>', later = '<span class="tag" style="font-size:10px;padding:2px 7px">With battles</span>';
  const earn = `<div class="card"><p class="lbl lime">How to earn tokens</p><div class="pts">
    <span>Founding Viewer bonus (first ${FAN_GOAL.toLocaleString()}) ${live}</span><b>+${FOUNDING_BONUS}</b>
    <span>Open the app (once a day) ${live}</span><b>+10</b>
    <span>7-day streak bonus ${live}</span><b>+100</b>
    <span>Friend signs up with your link ${live}</span><b>+${FRIEND_REWARD}</b>
    <span>Vote in a battle ${later}</span><b>+25</b>
    <span>Watch a battle live ${later}</span><b>+50</b></div>
    ${S.user ? '<a class="small" href="#/me" style="color:var(--lime);font-weight:800">Get your invite link ›</a>' : ''}</div>`;
  const item = it => { const pct = Math.min(100, Math.round(bal / it.cost * 100)), on = saves.has(it.id), n = counts[it.id] || 0;
    return `<div class="card sitem"><div class="simg" style="background-image:url(${it.img})">${it.sample ? '<span class="tag" style="position:absolute;left:8px;top:8px;background:rgba(11,11,11,.85)">Sample</span>' : ''}</div>
    <div class="between"><span class="tag">${esc(it.brand)}</span>${tk(it.cost)}</div><b>${esc(it.name)}</b>
    <span class="small">${it.stock} available${n ? ` · <b style="color:var(--ink)">${n}</b> saving for it` : ''}</span>
    ${S.user ? `<div class="bar"><i class="w" style="width:${Math.max(2, pct)}%"></i></div><span class="small">${bal >= it.cost ? '<b class="tlime">You have enough tokens ✓</b>' : `◎ ${bal.toLocaleString()} of ${it.cost.toLocaleString()} · ${pct}%`}</span>
    <div style="display:flex;gap:8px"><button class="btn sm${on ? ' ghost' : ''}" style="flex:1" data-act="savefor" data-id="${it.id}" data-on="${on ? 1 : 0}">${on ? 'Saving ✓' : 'Save for it'}</button><button class="btn sm ghost" style="flex:1" disabled>After the test</button></div>`
    : '<a class="btn sm ghost full" href="#/me">Sign up to save for it</a>'}</div>`; };
  const ep = STORE_ITEMS.filter(x => !x.sample), drop = STORE_ITEMS.filter(x => x.sample);
  const b = `<a class="back" href="#/">← Home</a><h1>VIEWER STORE</h1>
  <p class="body" style="margin:0">Use the app, earn free tokens, and spend them on clothes from real brands. Only viewers can earn and shop.</p>
  <div class="card" style="gap:4px;border-color:var(--lime)"><b>Earning is live now.</b><span class="small">Getting items opens after the test. Start saving so you're ready.</span></div>
  ${wallet}${earn}
  <p class="lbl">Expensive Paradise</p><div class="sgrid">${ep.map(item).join('')}</div>
  ${drop.length ? `<div class="between"><p class="lbl">Sponsor drop</p></div><div class="sgrid">${drop.map(item).join('')}</div>` : '<p class="small" style="margin:0;text-align:center">Sponsor drops from other brands are coming soon.</p>'}
  <div class="card"><p class="lbl">Store rules</p><div class="small" style="display:flex;flex-direction:column;gap:6px;color:var(--soft)">
    <span>• Tokens are free. You can't buy them or cash them out.</span>
    <span>• One account per person. New accounts can spend after 7 days.</span>
    <span>• Only viewers earn tokens. Designers and hosts don't.</span>
    <span>• You can get 1 of each item, and up to 2 items a month.</span>
    <span>• Drops last 3 to 14 days. When they're gone, they're gone.</span>
    <span>• The brand ships your item to you, or you pick it up in the store.</span>
    <span>• We only share your info with a brand if you say yes.</span></div></div>
  <div class="card dash" style="gap:10px"><p class="lbl lime">For brands</p><p class="body" style="margin:0">Put your product in the Viewer Store.</p>
    <div class="card" style="gap:6px;margin:0;border-color:#444"><p class="lbl">How it works for brands</p><div class="small" style="display:flex;flex-direction:column;gap:6px;color:var(--soft)">
    <span>• You give the items for free. Viewers get them with tokens, not money.</span>
    <span>• You ship each item to the viewer who got it.</span>
    <span>• You give a discount code for viewers who miss out.</span>
    <span>• We put the details in a short agreement before your drop goes live.</span></div></div>
    <div class="card" style="gap:6px;margin:0;border-color:#444"><p class="lbl">What you can put in the store</p><div class="small" style="display:flex;flex-direction:column;gap:6px;color:var(--soft)">
    <span>• <b style="color:var(--ink)">Drops:</b> clothing, shoes, bags, hats, jewelry</span>
    <span>• <b style="color:var(--ink)">Perks:</b> discount codes, gift cards, free trials. Nothing to ship.</span>
    <span>• <b style="color:var(--ink)">Experiences:</b> VIP spots, meet a designer, event tickets, photoshoots</span>
    <span>• <b style="color:var(--ink)">Local pickup:</b> viewers pick up the item at your store</span></div></div>
    <div class="card" style="gap:6px;margin:0;border-color:#444"><p class="lbl">Limits</p><div class="small" style="display:flex;flex-direction:column;gap:6px;color:var(--soft)">
    <span>• Each drop has 10 to 500 items and lasts 3 to 14 days.</span>
    <span>• Up to 2 of your drops can be live at the same time.</span>
    <span>• We approve every drop and set the token price.</span>
    <span>• Not allowed: alcohol, vapes, weed, gambling, adult content, or fake products.</span></div></div>
    <div class="bk"><b>Daily eyes</b><span>Every viewer sees your drop, not just the winners.</span></div>
    <div class="bk"><b>New customers</b><span>Viewers who want to hear from you can share their contact info.</span></div>
    <div class="bk"><b>Real sales</b><span>Viewers who miss out get your discount code.</span></div>
    <div class="bk"><b>A report after every drop</b><span>How many saw it, saved for it, got it, and used your code.</span></div>
    <a class="btn ghost full" href="#/partner">Get in touch</a></div>`;
  return b;
}

// Full-screen reel viewer for profile posts: picture, caption on the picture, view count, share. No comments or likes.
let REEL = null;
function openReel(el) {
  const tiles = [...el.parentElement.querySelectorAll('.pc')];
  REEL = { items: tiles.map(x => ({ cap: x.dataset.cap, img: x.dataset.img, views: x.dataset.views })), i: tiles.indexOf(el) };
  let r = document.getElementById('reel');
  if (!r) { r = document.createElement('div'); r.id = 'reel'; document.body.appendChild(r);
    let y0 = null;
    r.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    r.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (Math.abs(dy) > 50) reelGo(dy < 0 ? 1 : -1); });
    r.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > 30 && !r.dataset.lock) { r.dataset.lock = 1; setTimeout(() => delete r.dataset.lock, 500); reelGo(e.deltaY > 0 ? 1 : -1); } }, { passive: true });
    document.addEventListener('keydown', e => { if (!REEL) return; if (e.key === 'Escape') closeReel(); if (e.key === 'ArrowDown') reelGo(1); if (e.key === 'ArrowUp') reelGo(-1); });
  }
  document.body.style.overflow = 'hidden'; drawReel();
}
function reelGo(d) { if (!REEL) return; const n = REEL.i + d; if (n < 0 || n >= REEL.items.length) return; REEL.i = n; drawReel(); }
function closeReel() { REEL = null; const r = document.getElementById('reel'); if (r) r.remove(); document.body.style.overflow = ''; }
function drawReel() {
  const r = document.getElementById('reel'), it = REEL.items[REEL.i];
  r.innerHTML = `<div class="reel-bg"${it.img ? ` style="background-image:url(${it.img})"` : ''}></div>
  ${it.img ? `<img class="reel-img" src="${it.img}" alt="${it.cap}">` : `<div class="reel-img reel-empty">${it.cap}</div>`}
  <button class="reel-x" onclick="closeReel()" aria-label="Close">✕</button>
  <div class="reel-dots">${REEL.items.map((_, k) => `<i${k === REEL.i ? ' class="on"' : ''}></i>`).join('')}</div>
  <button class="reel-share" onclick="shareReel()" aria-label="Share"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7 8l5-5 5 5"/></svg><span>Share</span></button>
  <div class="reel-cap"><b>${it.cap}</b><span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C8F031" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>${it.views} views</span></div>`;
}
async function shareReel() {
  const it = REEL && REEL.items[REEL.i]; if (!it) return;
  const url = location.origin + location.pathname + location.hash, text = `${it.cap} · Battle of Designrs`;
  try { if (navigator.share) { await navigator.share({ title: 'Battle of Designrs', text, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it anywhere to share.'); } catch (e) { toast('Copy this link to share: ' + url); }
}

// Live box: lime lightning that bounces around; each hit flips it between green and red.
function startZap() {
  const box = document.querySelector('.livebox'); const cv = box && box.querySelector('.zapcv'); if (!cv) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const G = '#C8F031', R = '#FF3B2E';
  let W = 0, H = 0, obs = [];
  const size = () => { const r = box.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    obs = [...box.querySelectorAll('.liveloop,.btn')].map(e => { const q = e.getBoundingClientRect(); return { x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height }; }); };
  size();
  const sparks = Array.from({ length: 3 }, (_, k) => { const a = Math.random() * 6.28, sp = 2.2 + Math.random() * 1.4;
    return { x: 20 + Math.random() * (W * .3), y: 15 + Math.random() * (H - 30), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: k % 2 ? R : G, trail: [], flash: 0 }; });
  const hit = (s, nx, ny) => { s.c = s.c === G ? R : G; s.flash = 1; };
  let last = performance.now();
  const step = now => {
    if (!cv.isConnected) return;
    const dt = Math.min(2, (now - last) / 16.7); last = now;
    if (Math.abs(box.getBoundingClientRect().width - W) > 1) size();
    ctx.clearRect(0, 0, W, H);
    for (const s of sparks) {
      let nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
      if (nx < 4 || nx > W - 4) { s.vx *= -1; nx = Math.max(4, Math.min(W - 4, nx)); hit(s); }
      if (ny < 4 || ny > H - 4) { s.vy *= -1; ny = Math.max(4, Math.min(H - 4, ny)); hit(s); }
      for (const o of obs) if (nx > o.x && nx < o.x + o.w && ny > o.y && ny < o.y + o.h) {
        const fromX = s.x <= o.x || s.x >= o.x + o.w; if (fromX) s.vx *= -1; else s.vy *= -1; nx = s.x; ny = s.y; hit(s); break; }
      s.x = nx; s.y = ny; s.trail.push([nx, ny]); if (s.trail.length > 14) s.trail.shift();
      // jagged bolt along the trail
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = s.c; ctx.shadowColor = s.c; ctx.shadowBlur = 12 + s.flash * 18;
      ctx.globalAlpha = .55 + s.flash * .45; ctx.lineWidth = 1.6 + s.flash * 1.4; ctx.beginPath();
      s.trail.forEach(([x, y], i) => { const j = i === s.trail.length - 1 ? 0 : (Math.random() - .5) * 9; i ? ctx.lineTo(x + j, y + j * .7) : ctx.moveTo(x, y); }); ctx.stroke();
      // little branches crackling off the head
      for (let b = 0; b < 2 + Math.round(s.flash * 4); b++) { ctx.beginPath(); ctx.moveTo(s.x, s.y); let bx = s.x, by = s.y;
        for (let t = 0; t < 3; t++) { bx += (Math.random() - .5) * (14 + s.flash * 20); by += (Math.random() - .5) * (14 + s.flash * 20); ctx.lineTo(bx, by); }
        ctx.globalAlpha = .35 + s.flash * .4; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(s.x, s.y, 1.8 + s.flash * 2, 0, 6.28); ctx.fill(); ctx.restore();
      s.flash = Math.max(0, s.flash - .06 * dt);
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// ---------- Fan vote: pick who battles in Test 1 ----------
const VOTE_URL = c => APP_URL + '#/vote/' + encodeURIComponent(c);
function qrSvg(text, size = 160) {
  if (!window.makeQR) return '';
  const m = makeQR(text, 'M'), n = m.length, q = 2, t = n + q * 2; let d = '';
  m.forEach((row, r) => row.forEach((on, c) => { if (on) d += `M${c + q} ${r + q}h1v1h-1z`; }));
  return `<svg class="qr" width="${size}" height="${size}" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="#0B0B0B"/></svg>`;
}
async function viewVote(code) {
  const [{ data: board }, { data: mine }, { data: set }] = await Promise.all([sb.rpc('vote_board'), S.user ? sb.rpc('my_vote') : Promise.resolve({ data: null }), sb.from('app_settings').select('voting_open').eq('id', 1).maybeSingle()]);
  const list = board || [], open = set?.voting_open !== false, myVote = mine || null;
  const pic = (x, sz) => x.photo ? `<img src="${esc(x.photo)}" alt="" style="width:${sz}px;height:${sz}px;object-fit:cover;border-radius:${sz > 60 ? 16 : 50}${sz > 60 ? 'px' : '%'}">` : `<span class="av" style="width:${sz}px;height:${sz}px">${esc((x.name || '?').slice(0, 2).toUpperCase())}</span>`;
  if (code) {
    const i = list.findIndex(x => x.code === code.toUpperCase()), x = list[i];
    if (!x) return `<a class="back" href="#/vote">← Fan vote</a><p class="body">We couldn't find that designer code. Check the spelling, or see everyone on the fan vote.</p>`;
    const voted = myVote === x.code, votedOther = myVote && !voted;
    return `<a class="back" href="#/vote">← Fan vote</a>
    <div class="plate" style="align-items:center;text-align:center">
      <p class="lbl lime" style="margin:0">Fan vote · Test 1</p>
      ${x.photo ? `<img src="${esc(x.photo)}" alt="A piece by ${esc(x.name)}" style="width:100%;max-width:340px;aspect-ratio:4/5;object-fit:cover;border-radius:16px;border:2px solid var(--lime)">` : ''}
      <h1 style="margin:0">${esc(x.name)}</h1><p class="small" style="margin:0">${esc(x.handle || '')}${x.city ? ' · ' + esc(x.city) : ''} · ${esc(x.style || 'Streetwear')}</p>
      <div style="display:flex;gap:22px;justify-content:center"><div><b class="big tlime" style="font-size:34px">${x.votes}</b><br><span class="small">votes</span></div><div><b class="big" style="font-size:34px">#${i + 1}</b><br><span class="small">of ${list.length}</span></div></div>
      ${x.pending ? `<p class="small" style="margin:0">+${x.pending} new ${x.pending === 1 ? 'vote counts' : 'votes count'} after 24 hours</p>` : ''}
      ${!open ? '<span class="tag">Voting is closed</span>' : voted ? '<span class="tag vote" style="text-align:center">You voted for this designer ✓</span>' : votedOther ? `<span class="tag">You already voted for another designer</span>` : `<button class="btn full" data-act="castvote" data-code="${esc(x.code)}">Vote for ${esc(x.name)}</button>`}
      <p class="small" style="margin:0">One vote per person. You'll connect Google so every vote is real.</p>
    </div>
    <div class="card" style="align-items:center;text-align:center;gap:10px"><p class="lbl lime" style="margin:0">Share this designer</p>${qrSvg(VOTE_URL(x.code), 170)}<p class="small" style="margin:0">Code: <b style="color:var(--ink)">${esc(x.code)}</b></p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%"><button class="btn sm" data-act="vshare" data-code="${esc(x.code)}" data-name="${esc(x.name)}">Share</button><button class="btn ghost sm" data-act="vcopy" data-code="${esc(x.code)}">Copy link</button></div></div>`;
  }
  return `<a class="back" href="#/">← Home</a><h1>FAN VOTE</h1>
  <p class="body">You pick who battles in Test 1. The top 6 become finalists, and we choose the 2 who go live. Streetwear only.</p>
  ${!open ? '<div class="card dash"><p class="body" style="margin:0">Voting is closed right now.</p></div>' : ''}
  ${myVote ? `<div class="card"><p class="small" style="margin:0">You voted for <b style="color:var(--lime)">${esc((list.find(x => x.code === myVote) || {}).name || myVote)}</b>. Thanks!</p></div>` : ''}
  ${list.length ? list.map((x, i) => `<a class="rk" href="#/vote/${encodeURIComponent(x.code)}"><span class="n">${i + 1}</span>${pic(x, 44)}<span><span class="handle">${esc(x.name)}</span><br><span class="small">${esc(x.handle || '')}${i < 6 ? ' · <b style="color:var(--lime)">Top 6</b>' : ''}</span></span><span class="p">${x.votes}<small>votes</small></span></a>`).join('')
    : `<div class="card dash"><p class="body" style="margin:0">No designers yet. Designers who apply show up here with their own vote code.</p><a class="btn full" href="#/me">Apply as a designer</a></div>`}`;
}
// Free bot check (Cloudflare Turnstile). Paste the site key here once it's set up in Cloudflare + Supabase.
const TURNSTILE_KEY = '';
let turnstileToken = '';
function mountTurnstile(id) {
  if (!TURNSTILE_KEY) return; const el = document.getElementById(id); if (!el) return;
  const go = () => window.turnstile && window.turnstile.render(el, { sitekey: TURNSTILE_KEY, theme: 'dark', callback: t => { turnstileToken = t; } });
  if (window.turnstile) return go();
  const sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = go; document.head.appendChild(sc);
}
// Google sign-in (free): used to make votes harder to fake.
async function googleSignIn(code) {
  try { if (code) localStorage.setItem('bod-vote', code); } catch {}
  const redirectTo = location.origin + location.pathname;
  let error;
  if (S.user && sb.auth.linkIdentity) ({ error } = await sb.auth.linkIdentity({ provider: 'google', options: { redirectTo } }));
  if (!S.user || error) ({ error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } }));
  if (error) toast(/provider is not enabled|unsupported provider/i.test(error.message) ? 'Google sign-in is being turned on. Voting will be ready soon.' : error.message);
}
function googleSheet(code) {
  sheet(`<h2 style="font-size:26px">ONE LAST STEP</h2><p class="body" style="margin:0">To keep every vote real, connect your Google account. It's free and takes a few seconds. One person = one vote.</p>
  <button class="btn full" data-act="gvote" data-code="${esc(code)}" style="background:#fff;color:#111">${GOOGLE_G} Continue with Google</button>
  <p class="small" style="margin:0">We only use it to check you're a real person. We never post anything. By continuing, you confirm you're 13 or older and agree to the <a href="#/terms">Terms</a> and <a href="#/privacy">Privacy Policy</a>.</p>`);
}
const GOOGLE_G = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" style="vertical-align:-3px;margin-right:6px"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
// Phone check (optional, paid): one phone number = one vote.
function phoneSheet(code) {
  sheet(`<h2 style="font-size:26px">VERIFY YOUR PHONE</h2><p class="body" style="margin:0">One phone = one vote. We'll text you a 6-digit code. We never show your number to anyone.</p>
  <form id="phf" style="display:flex;flex-direction:column;gap:10px"><div class="field"><label for="ph-n">Phone number</label><input id="ph-n" type="tel" inputmode="tel" autocomplete="tel" placeholder="(612) 555-0123" required></div>
  <button class="btn full">Text me a code</button><p class="small err" id="ph-msg"></p></form>
  <form id="phc" style="display:none;flex-direction:column;gap:10px"><div class="field"><label for="ph-c">Code from the text</label><input id="ph-c" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456" required></div>
  <button class="btn full">Verify and vote</button><p class="small err" id="phc-msg"></p></form>`);
  const toE164 = v => { const d = v.replace(/\D/g, ''); return d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : v.trim().startsWith('+') ? '+' + d : ''; };
  let phone = '';
  document.getElementById('phf').addEventListener('submit', async ev => { ev.preventDefault(); const m = document.getElementById('ph-msg'); phone = toE164(document.getElementById('ph-n').value);
    if (!phone) { m.textContent = 'Enter a US phone number, like (612) 555-0123.'; return; }
    m.textContent = 'Sending…'; const { error } = await sb.auth.updateUser({ phone });
    if (error) { m.textContent = /provider|sms|twilio|not enabled|unsupported/i.test(error.message) ? 'Phone check is being turned on. Your vote will be ready soon. Check back later.' : error.message; return; }
    m.textContent = ''; document.getElementById('phf').style.display = 'none'; document.getElementById('phc').style.display = 'flex'; });
  document.getElementById('phc').addEventListener('submit', async ev => { ev.preventDefault(); const m = document.getElementById('phc-msg'); m.textContent = 'Checking…';
    const { error } = await sb.auth.verifyOtp({ phone, token: document.getElementById('ph-c').value.trim(), type: 'phone_change' });
    if (error) { m.textContent = 'That code didn\'t work. Check it and try again.'; return; }
    sheet(''); castVote(code); });
}
async function castVote(code) {
  if (!S.user) { try { localStorage.setItem('bod-vote', code); } catch {} toast('Sign up or sign in first. Then you\'ll come right back to vote.'); location.hash = '#/me'; return; }
  const { data, error } = await sb.rpc('cast_vote', { code });
  if (error) return toast(error.message);
  const msg = { ok: 'Vote counted! Share this designer to help them get picked.', already: 'You already voted. One vote per person.', own: 'You can\'t vote for yourself. Share your code instead!', closed: 'Voting is closed right now.', not_found: 'We couldn\'t find that designer.' }[data];
  if (data === 'need_phone') return phoneSheet(code);
  if (data === 'need_google') return googleSheet(code);
  if (data === 'sign_in') { location.hash = '#/me'; return; }
  toast(msg || 'Done.'); route();
}
// Designer's own vote card (Me page) + flyer
function myVoteCard(app) {
  if (!app?.vote_code) return '';
  const url = VOTE_URL(app.vote_code);
  return `<div class="card lime" style="gap:10px;align-items:center;text-align:center"><p class="lbl lime" style="margin:0">Your fan vote code</p>
  <b class="big tlime" style="font-size:40px;letter-spacing:1px">${esc(app.vote_code)}</b>
  <p class="small" style="margin:0">Share your link or QR code. The more real fans who vote for you, the better your chance to make the top 6 and get picked for Test 1.</p>
  ${qrSvg(url, 170)}
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%"><button class="btn sm" data-act="vshare" data-code="${esc(app.vote_code)}" data-name="${esc(app.name)}">Share</button><button class="btn ghost sm" data-act="vcopy" data-code="${esc(app.vote_code)}">Copy link</button></div>
  <a class="btn full" href="#/flyer">Make my flyer</a><a class="small" href="#/vote/${encodeURIComponent(app.vote_code)}">See my vote page ›</a></div>`;
}
async function viewFlyer() {
  if (!S.user) return '<a class="back" href="#/me">← Me</a><p class="body">Sign in to make your flyer.</p>';
  const { data: apps } = await sb.from('applications').select('*').eq('user_id', S.user.id).order('created_at', { ascending: false }).limit(1);
  const app = apps?.[0];
  if (!app?.vote_code) return '<a class="back" href="#/me">← Me</a><p class="body">Apply as a designer first. Your flyer is made from your submission.</p><a class="btn full" href="#/me">Apply as a designer</a>';
  S.flyer = { app, pick: 0 };
  return `<a class="back" href="#/me">← Me</a><h1>YOUR FLYER</h1><p class="small">Pick a photo, then save it and post it everywhere.</p>
  <div class="wrap">${(app.photos || []).map((u, i) => `<button class="pill" data-act="flypick" data-i="${i}" aria-pressed="${i === 0}" style="padding:0;overflow:hidden;width:58px;height:58px;border-radius:12px"><img src="${esc(u)}" alt="Photo ${i + 1}" style="width:100%;height:100%;object-fit:cover"></button>`).join('')}</div>
  <canvas id="flycv" width="1080" height="1350" style="width:100%;border-radius:16px;background:#000"></canvas>
  <button class="btn full" data-act="flysave">Save flyer</button><p class="small" id="flymsg" style="text-align:center"></p>`;
}
async function drawFlyer() {
  const cv = document.getElementById('flycv'); if (!cv || !S.flyer) return;
  const { app, pick } = S.flyer, x = cv.getContext('2d'), W = 1080, H = 1350, L = '#C8F031';
  const load = src => new Promise(r => { const im = new Image(); if (/^https?:/.test(src) && !src.startsWith(location.origin)) im.crossOrigin = 'anonymous'; im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
  try { await document.fonts.load('80px Anton'); await document.fonts.load('800 40px Inter'); } catch {}
  const [photo, logo] = await Promise.all([load((app.photos || [])[pick] || ''), load('img/logo-e.png?v=3')]);
  x.fillStyle = '#0B0B0B'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W / 2, 560, 60, W / 2, 560, 700); g.addColorStop(0, 'rgba(200,240,49,.45)'); g.addColorStop(1, 'rgba(200,240,49,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (logo) { const lw = 250, lh = lw * logo.height / logo.width; x.drawImage(logo, (W - lw) / 2, 18, lw, lh); }
  // photo
  const px = 150, py = 300, pw = 780, ph = 560;
  x.save(); x.beginPath(); x.roundRect(px, py, pw, ph, 36); x.clip(); x.fillStyle = '#161616'; x.fillRect(px, py, pw, ph);
  if (photo) { const s = Math.max(pw / photo.width, ph / photo.height), w = photo.width * s, h = photo.height * s; x.drawImage(photo, px + (pw - w) / 2, py + (ph - h) / 2, w, h); }
  x.restore(); x.lineWidth = 8; x.strokeStyle = L; x.shadowColor = L; x.shadowBlur = 30; x.beginPath(); x.roundRect(px, py, pw, ph, 36); x.stroke(); x.shadowBlur = 0;
  // headline
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '64px Anton, Impact, sans-serif'; x.fillText('VOTE FOR', W / 2, 960);
  let nm = (app.handle || app.name || '').toUpperCase(), fs = 96; x.font = `${fs}px Anton, Impact, sans-serif`;
  while (x.measureText(nm).width > W - 120 && fs > 40) { fs -= 4; x.font = `${fs}px Anton, Impact, sans-serif`; }
  x.fillStyle = L; x.fillText(nm, W / 2, 960 + fs + 6);
  // QR + code
  const m = makeQR(VOTE_URL(app.vote_code), 'M'), n = m.length, qs = 210, cell = qs / (n + 4), qx = 70, qy = H - qs - 40;
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(qx - 6, qy - 6, qs + 12, qs + 12, 14); x.fill(); x.fillStyle = '#0B0B0B';
  m.forEach((row, r) => row.forEach((on, c) => { if (on) x.fillRect(qx + (c + 2) * cell, qy + (r + 2) * cell, Math.ceil(cell), Math.ceil(cell)); }));
  x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = '800 40px Inter, sans-serif'; x.fillText('Scan to vote', qx + qs + 36, qy + 60);
  x.fillStyle = L; x.font = '800 34px Inter, sans-serif'; x.fillText('Code: ' + app.vote_code, qx + qs + 36, qy + 110);
  x.fillStyle = '#bbb'; x.font = '600 28px Inter, sans-serif'; x.fillText('Battle of Designrs · Test 1', qx + qs + 36, qy + 155);
  x.fillStyle = L; x.font = '34px Anton, Impact, sans-serif'; x.fillText('NOT EVERYONE MAKES THE CUT.', qx + qs + 36, qy + 200);
}

async function route() {
  if (/access_token=|[?&]code=/.test(location.hash + location.search) && !S.oauthWait) { S.oauthWait = true; setTimeout(() => { S.oauthWait = false; if (/access_token=/.test(location.hash)) history.replaceState(null, '', location.pathname + '#/'); route(); }, 2500); return; }
  // Expired or already-used email link (often opened in a different browser or pre-opened by an email scanner)
  if (/error_code=|error=access_denied/.test(location.hash)) {
    const expired = /otp_expired|invalid|expired/i.test(decodeURIComponent(location.hash));
    history.replaceState(null, '', location.pathname + location.search + '#/me');
    setTimeout(() => sheet(`<p class="lbl red">${expired ? 'That sign-in link expired' : 'Sign-in didn\'t work'}</p><p class="body" style="margin:0">No problem. Enter your email again and use the <b>6-digit code</b> from the new email instead of the link. Codes work in any browser or the home-screen app.</p><button class="btn full" data-act="close">Got it</button>`), 300);
  }
  closeReel(); clearTimers(); lastStage = null; lastResultKey = null; lkLeave(); fsBody(false);
  { const m = location.hash.match(/^#\/r\/([A-Za-z0-9]{4,12})/); if (m) { try { localStorage.setItem('bod-ref', m[1].toUpperCase()); } catch {} history.replaceState(null, '', location.pathname + '#/'); if (S.user) await claimRef(); else setTimeout(() => sheet(`<p class="lbl lime">You got invited</p><h2>CLAIM YOUR SPOT</h2><p class="body" style="margin:0">A friend sent you to Battle of Designrs. Sign up free and get <b class="tlime">◎ ${FRIEND_BONUS} bonus tokens</b> for the Viewer Store.</p><a class="btn full" href="#/me" data-act="close">Sign up free</a>`), 400); } }
  const h = location.hash.replace(/^#\/?/, ''), [p, arg] = h.split('/');
  const tab = { '': 'home', battles: 'battles', battle: 'battles', rankings: 'rankings', designers: 'designers', d: 'designers', me: 'me', admin: 'me', partner: 'home', about: 'home', store: 'home', vote: 'designers', flyer: 'me', host: 'designers', challenge: 'designers', profile: 'designers', golive: 'home', help: 'home', terms: 'home', privacy: 'home', 'designer-agreement': 'home', games: 'home', example: arg === 'rankings' ? 'rankings' : 'battles' }[p] || 'home';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  let html; const myTurn = ++S.routeId;
  const slow = setTimeout(() => { if (S.routeId === myTurn) main.innerHTML = '<p class="body" style="padding:24px 0">Still loading… check your connection.</p><button class="btn full" onclick="location.reload()">Reload the app</button>'; }, 10000);
  try {
    if (p === 'battle') html = await viewBattle(arg);
    else if (p === 'battles') html = viewBattles();
    else if (p === 'rankings') html = await viewRankings();
    else if (p === 'designers') html = viewDesigners();
    else if (p === 'd') html = await viewDesigner(decodeURIComponent(arg || ''));
    else if (p === 'me') html = await viewMe();
    else if (p === 'admin') html = await viewAdmin();
    else if (p === 'partner') html = viewPartner();
    else if (p === 'about') html = viewAbout();
    else if (p === 'host') html = viewHost(arg);
    else if (p === 'challenge') html = viewChallenge(arg);
    else if (p === 'profile') html = viewProfilePreview(arg);
    else if (p === 'example') html = viewExample(arg);
    else if (p === 'golive') html = viewGoLive();
    else if (p === 'help') html = viewHelp();
    else if (p === 'games') html = viewGames();
    else if (p === 'store') html = await viewStore();
    else if (p === 'vote') html = await viewVote(arg ? decodeURIComponent(arg) : '');
    else if (p === 'flyer') html = await viewFlyer();
    else if (p === 'terms') html = viewTerms();
    else if (p === 'privacy') html = viewPrivacy();
    else if (p === 'designer-agreement') html = viewDesignerAgreement();
    else html = viewHome();
  } catch (e) { console.error(e); html = `<p class="err">Something went wrong loading this page. Pull down to refresh.</p>`; }
  clearTimeout(slow); if (S.routeId !== myTurn) return;
  document.body.dataset.page = p || 'home';
  main.innerHTML = (!p || p === 'golive' ? `<a class="adspot gl" ${HOUSE_LINK} aria-label="Sponsor: ${HOUSE.name}"><span class="glk">Sponsored by</span><img src="${HOUSE.logo}" alt="${HOUSE.name} logo"><b>${HOUSE.name}</b><small>${HOUSE.where}</small></a>` : '') + html; setWho();
  bindPage(p, arg);
  if (p === 'flyer') drawFlyer();
  if (p === 'me') mountTurnstile('ts-box');
  if (!p) startZap();
  if (!p) countUp();
  trackPage(p, arg);
  if (isAdmin() && Date.now() - (S.ipMark || 0) > 10 * 60e3) { S.ipMark = Date.now(); sb.rpc('mark_owner_ip').then(() => {}, () => {}); }
  if (p === 'admin') { drawActivity(); drawGameStats(); S.timers.push(setInterval(drawActivity, 15000), setInterval(drawGameStats, 30000)); }
  if (p === 'golive') { lkJoin('practice', document.getElementById('lkbox'), null); startFakeChat(); }
  S.timers.push(setInterval(tick, 1000));
  if (p === 'battle' && arg) {
    await renderBattleStage(arg, true); loadChat(arg);
    S.timers.push(setInterval(() => renderBattleStage(arg), 5000));
    S.timers.push(setInterval(() => { const sb2 = S.battles.find(x => x.id === arg); if (sb2 && isShow(sb2) && SHOW_LIVE.includes(showStageOf(sb2))) renderShow(sb2); }, 1000));
  }
}
function tick() { document.querySelectorAll('[data-end]').forEach(x => x.textContent = fmt(+x.dataset.end - Date.now())); }

function bindPage(p) {
  const si = document.getElementById('signin');
  if (si) si.onsubmit = async e => {
    e.preventDefault(); const em = document.getElementById('em').value.trim();
    try { localStorage.setItem('bod-optin', document.getElementById('optin').checked ? '1' : '0'); } catch {}
    const inv = (document.getElementById('inv')?.value || '').trim();
    const { error } = await sb.auth.signInWithOtp({ email: em, options: { emailRedirectTo: location.origin + location.pathname, data: inv ? { invite: inv } : undefined, captchaToken: turnstileToken || undefined } });
    const full = error && /database error|signups_full/i.test(error.message);
    document.getElementById('sent').textContent = full ? `Sign-ups are full (all ${FAN_GOAL} spots taken). If you have an invite code, enter it above and try again.` : error ? error.message : 'Sent! Check your inbox and Spam/Junk. If it\'s in spam, tap "Not spam" first. Then tap the link or type the code below.';
    if (!error) spamPop(em);
    if (!error) { S.pendingEmail = em; document.getElementById('codef').style.display = 'flex'; }
  };
  const cf = document.getElementById('codef');
  if (cf) cf.onsubmit = async e => {
    e.preventDefault(); const token = document.getElementById('code').value.replace(/\s/g, '');
    const email = S.pendingEmail || document.getElementById('em').value.trim();
    let { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
    if (error) ({ error } = await sb.auth.verifyOtp({ email, token, type: 'signup' }));
    if (error) document.getElementById('code-err').textContent = 'That code didn\'t work. Check it, or request a new email.';
  };
  const pf = document.getElementById('pf');
  if (pf) pf.onsubmit = async e => {
    e.preventDefault(); const v = id => document.getElementById(id).value.trim(), btn = document.getElementById('pf-btn'), m = document.getElementById('pf-msg');
    btn.disabled = true;
    const { error } = await sb.from('inquiries').insert({ kind: v('p-kind'), name: v('p-name'), email: v('p-email'), company: v('p-co'), message: v('p-msg') });
    btn.disabled = false;
    if (error) { m.textContent = 'That didn\'t send. Try again, or email battleofdesignrs@gmail.com.'; return; }
    pf.innerHTML = '<p class="lbl lime">Sent</p><p class="body">Thanks. We got your message and will reply by email.</p>';
  };
  const nf = document.getElementById('namef');
  if (nf) nf.onsubmit = async e => {
    e.preventDefault(); const v = document.getElementById('dn').value.trim(); if (!v) return;
    const { error } = await sb.from('profiles').update({ display_name: v }).eq('id', S.user.id);
    if (error) return toast(error.message); S.profile.display_name = v; toast('Name saved.'); route();
  };
  document.querySelectorAll('.slots input[type=file]').forEach(f => f.onchange = () => {
    const x = f.files[0]; if (!x) return; S.photos[+f.dataset.i] = { file: x, preview: URL.createObjectURL(x) };
    const lab = document.querySelector(`label[for=ph${f.dataset.i}]`); lab.innerHTML = `<img src="${S.photos[+f.dataset.i].preview}" alt="">`;
  });
  const af = document.getElementById('af');
  if (af) af.onsubmit = async e => {
    e.preventDefault(); const err = document.getElementById('af-err'), btn = document.getElementById('af-btn'); err.textContent = '';
    if (S.photos.some(x => !x)) { err.textContent = 'Add all 4 pieces first.'; return; }
    btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      const urls = [];
      for (const ph of S.photos) urls.push(await upload(ph.file));
      const v = id => document.getElementById(id).value.trim();
      let h = v('a-h'); if (!h.startsWith('@')) h = '@' + h;
      const { error } = await sb.from('applications').insert({ user_id: S.user.id, name: v('a-name'), handle: h, social: v('a-social'), city: v('a-city'), style: v('a-style'), photos: urls });
      if (error) throw error;
      S.photos = [null, null, null, null]; toast('Submission sent.'); route();
    } catch (x) { err.textContent = x.message || 'Upload failed. Try again.'; btn.disabled = false; btn.textContent = 'Send submission'; }
  };
  const np = document.getElementById('newpost');
  if (np) np.onchange = async () => {
    const x = np.files[0]; if (!x) return; toast('Uploading…');
    try { const url = await upload(x); const { error } = await sb.from('designer_posts').insert({ designer_id: S.myDesigner.id, image_url: url }); if (error) throw error; await loadCore(); toast('Posted.'); route(); }
    catch (e) { toast(e.message || 'Upload failed.'); }
  };
  const nb = document.getElementById('newb');
  if (nb && document.getElementById('nb-a')) nb.onsubmit = async e => {
    e.preventDefault(); const a = document.getElementById('nb-a').value, b = document.getElementById('nb-b').value, t = document.getElementById('nb-t').value;
    if (a === b) return toast('Pick two different designers.');
    if (S.byId[a].style !== S.byId[b].style) return toast('Both designers need the same style.');
    const { error } = await sb.from('battles').insert({ designer_a: a, designer_b: b, style: S.byId[a].style, starts_at: new Date(t).toISOString(), main_event: document.getElementById('nb-main').checked });
    if (error) return toast(error.message); await loadCore(); toast('Battle created.'); route();
  };
}

async function upload(file) {
  const img = await shrink(file);
  const path = `${S.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await sb.storage.from('photos').upload(path, img, { contentType: 'image/jpeg' });
  if (error) throw error;
  return sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
}
function shrink(file, max = 1400) {
  return new Promise((res, rej) => {
    const im = new Image(); im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? res(b) : rej(new Error('Could not read that photo.')), 'image/jpeg', .85);
    }; im.onerror = () => rej(new Error('Could not read that photo.')); im.src = URL.createObjectURL(file);
  });
}

// ---------- actions ----------
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (a === 'rules') return sheet(`<h2 style="font-size:26px">CHAT RULES</h2><div class="body">No hate or harassment: no racism, threats or attacks on a designer.<br>No spam or links.<br>Hype and trash talk about the clothes are fine. Nothing about the person.</div><p class="small">First break: removed from that battle's chat. Second: banned.</p><button class="btn full" data-act="close">Got it</button>`);
  if (a === 'close') { if (el.dataset.overlay && e.target !== el) return; return sheet(''); }
  if (a === 'enter') { document.getElementById('splash')?.remove(); try { localStorage.setItem('bod-seen', '1'); } catch {} startPops(); return; }
  if (a.startsWith('lk')) { lkAct(a); return; }
  if (a.startsWith('sh')) { showAct(a, id, el); return; }
  if (a === 'getapp') { showInstall(true); return; }
  if (a === 'castvote') { castVote(el.dataset.code); return; }
  if (a === 'gvote') { googleSignIn(el.dataset.code); return; }
  if (a === 'gsignin') { googleSignIn(''); return; }
  if (a === 'vcopy') { try { await navigator.clipboard.writeText(VOTE_URL(el.dataset.code)); toast('Link copied. Paste it anywhere to get votes.'); } catch { toast(VOTE_URL(el.dataset.code)); } return; }
  if (a === 'vshare') { const url = VOTE_URL(el.dataset.code); try { if (navigator.share) { await navigator.share({ title: 'Vote for ' + el.dataset.name, text: 'Vote for ' + el.dataset.name + ' on Battle of Designrs. Code: ' + el.dataset.code, url }); return; } } catch (er) { if (er?.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it anywhere to get votes.'); } catch { toast(url); } return; }
  if (a === 'flypick') { S.flyer.pick = +el.dataset.i; document.querySelectorAll('[data-act="flypick"]').forEach(b => b.setAttribute('aria-pressed', b === el)); drawFlyer(); return; }
  if (a === 'flysave') { const cv = document.getElementById('flycv'), msg = document.getElementById('flymsg'); try {
      const blob = await new Promise(r => cv.toBlob(r, 'image/png')); const file = new File([blob], 'battle-of-designrs-flyer.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'My Battle of Designrs flyer' }); return; }
      const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = 'battle-of-designrs-flyer.png'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); msg.textContent = 'Saved. Check your downloads or Photos.';
    } catch (er) { if (er?.name !== 'AbortError') msg.textContent = 'Press and hold the flyer, then tap Save to Photos.'; } return; }
  if (a === 'install') { if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.finally(() => { deferredInstall = null; }); } document.querySelector('.pop')?.remove(); startPopTimer(30000); return; }
  if (a === 'copylink') { try { navigator.clipboard.writeText(APP_URL); toast('Link copied. Paste it in Safari or Chrome.'); } catch { toast(APP_URL); } return; }
  if (a === 'popclose') { if (el.dataset.overlay && e.target !== el) return; const pop = document.querySelector('.pop'); const wasInstall = pop?.dataset.kind === 'install'; pop?.remove(); if (wasInstall) startPopTimer(30000); return; }
  if (a === 'popshare') {
    const data = { title: 'Battle of Designrs', text: 'Designers battle 1v1 live and viewers pick the winner. Sign up so we can unlock test day:', url: APP_URL };
    try { if (navigator.share) { await navigator.share(data); document.querySelector('.pop')?.remove(); return; } } catch { return; }
    try { await navigator.clipboard.writeText(APP_URL); toast('Link copied. Paste it anywhere to share.'); } catch { toast(APP_URL); }
    return;
  }
  if (a === 'savefor') { if (!S.user) { location.hash = '#/me'; return; } el.disabled = true; const on = el.dataset.on === '1';
    const r = on ? await sb.from('store_saves').delete().eq('user_id', S.user.id).eq('item_id', id) : await sb.from('store_saves').insert({ user_id: S.user.id, item_id: id });
    if (r.error) { el.disabled = false; return toast(r.error.message); } toast(on ? 'Removed from your saves.' : 'Saved. Keep earning to get it.'); return route(); }
  if (a === 'copyref') { try { await navigator.clipboard.writeText(el.dataset.link); toast('Link copied. Send it to your friends.'); } catch { prompt('Copy your link:', el.dataset.link); } return; }
  if (a === 'shareref') { const d = { title: 'Battle of Designrs', text: `Join me on Battle of Designrs. Live designer battles, the crowd picks the winner. Sign up free with my link and get ◎ ${FRIEND_BONUS} bonus tokens.`, url: el.dataset.link }; if (navigator.share) { try { await navigator.share(d); } catch {} } else { try { await navigator.clipboard.writeText(d.text + ' ' + d.url); toast('Copied. Paste it anywhere to share.'); } catch {} } return; }
  if (a === 'whatis') { document.getElementById('whatis')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (a === 'adsound') { const v = document.getElementById('advid'); if (v) { v.muted = !v.muted; if (!v.muted) { v.currentTime = 0; v.play().catch(() => {}); } el.textContent = v.muted ? '🔇 Tap for sound' : '🔊 Sound on'; } return; }
  if (a === 'rstyle') { S.rstyle = el.dataset.s; if (location.hash.startsWith('#/rankings')) trackPage('rankings'); if (el.dataset.go && location.hash !== '#/rankings') { location.hash = '#/rankings'; return; } return route(); }
  if (a === 'signout') { await sb.auth.signOut(); return; }
  if (a === 'updates') { await setUpdates(el.dataset.on !== '1'); return route(); }
  if (a === 'copylist') {
    const { data, error } = await sb.rpc('update_list'); if (error) return toast(error.message);
    const list = (data || []).map(r => r.email).join('\n');
    if (!list) return toast('Nobody has opted in yet.');
    try { await navigator.clipboard.writeText(list); toast(`Copied ${data.length} emails. Paste them into your newsletter tool.`); }
    catch { sheet(`<h2 style="font-size:24px">UPDATE LIST</h2><p class="small">Select all and copy:</p><textarea style="width:100%;min-height:200px;background:var(--tile);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:10px;font-size:14px">${esc(list)}</textarea><button class="btn full" data-act="close">Done</button>`); }
    return;
  }
  if (!S.user && ['vote', 'follow', 'alert'].includes(a)) { toast('Sign in first.'); location.hash = '#/me'; return; }
  el.disabled = true;
  try {
    if (a === 'vote') {
      const { data, error } = await sb.rpc('cast_vote', { bid: id, pick: +el.dataset.i });
      if (error) throw error; toast(data === 'already_voted' ? 'You already voted.' : 'Vote in.'); await renderBattleStage(id, true);
    } else if (a === 'follow') {
      if (el.dataset.on === '1') await sb.from('follows').delete().eq('designer_id', id); else { const { error } = await sb.from('follows').insert({ designer_id: id }); if (error) throw error; toast('Updates on. You\'ll see their battles here.'); }
      route();
    } else if (a === 'alert') {
      if (el.dataset.on === '1') await sb.from('alerts').delete().eq('battle_id', id); else { const { error } = await sb.from('alerts').insert({ battle_id: id }); if (error) throw error; toast('Reminder set. We\'ll email you 24 hours and 15 minutes before.'); }
      await renderBattleStage(id, true);
    } else if (a === 'savesettings') {
      const cap = document.getElementById('set-cap').value.trim(), code = document.getElementById('set-code').value.trim().toUpperCase();
      const { error } = await sb.from('app_settings').update({ signup_cap: cap === '' ? null : +cap, invite_code: code || null, voting_open: !!document.getElementById('set-vote')?.checked }).eq('id', 1); if (error) throw error;
      toast('Saved.'); await loadCore(); route();
    } else if (a === 'msgmenu') { msgMenu(id); return;
    } else if (a === 'reportmsg') {
      const { error } = await sb.from('chat_reports').insert({ message_id: +id }); sheet('');
      toast(error && !/duplicate/i.test(error.message) ? error.message : 'Thanks. We\'ll take a look.');
    } else if (a === 'blockuser') {
      const m = S.chat.find(x => String(x.id) === id); let bl = []; try { bl = JSON.parse(localStorage.getItem('bod-blocked') || '[]'); } catch {}
      if (m && !bl.includes(m.user_id)) bl.push(m.user_id); try { localStorage.setItem('bod-blocked', JSON.stringify(bl)); } catch {}
      sheet(''); drawChat(location.hash.split('/')[2]); toast('Blocked. You won\'t see their messages.');
    } else if (a === 'dismissrep') {
      const { error } = await sb.from('chat_reports').delete().eq('message_id', +id); if (error) throw error; toast('Dismissed.'); route();
    } else if (a === 'rmrep') {
      const { error } = await sb.from('chat_messages').update({ removed: true }).eq('id', +id); if (error) throw error;
      await sb.from('chat_reports').delete().eq('message_id', +id); toast('Message removed.'); route();
    } else if (a === 'rmchat') {
      const { error } = await sb.from('chat_messages').update({ removed: true }).eq('id', id); if (error) throw error; toast('Message removed.');
      const m = S.chat.find(x => String(x.id) === id); if (m) m.removed = true; drawChat(location.hash.split('/')[2]);
    } else if (a === 'decide') {
      const { error } = await sb.rpc('approve_application', { app: id, approve: el.dataset.ok === '1' }); if (error) throw error;
      toast(el.dataset.ok === '1' ? 'Approved. Their page is live.' : 'Declined.'); await loadCore(); route();
    } else if (['savebattle', 'plus5', 'pause', 'endb', 'noshow', 'delb', 'shstart', 'shreset'].includes(a)) {
      const b = S.battles.find(x => x.id === id); let patch = null, q;
      if (a === 'savebattle') patch = { starts_at: new Date(document.getElementById('st-' + id).value).toISOString(), sponsor: document.getElementById('sp-' + id).value.trim() || null };
      if (a === 'plus5') { const col = { live1: 'extra_live1', live2: 'extra_live2', voting: 'extra_vote' }[el.dataset.st]; patch = { [col]: (b[col] || 0) + 5 }; }
      if (a === 'pause') patch = { status: b.status === 'paused' ? 'scheduled' : 'paused' };
      if (a === 'shstart') { if (!confirmed(el, 'Tap again to start now')) return; const w = Math.random() < .5 ? 0 : 1; patch = { ready_a: true, ready_b: true, live_at: new Date().toISOString(), flip_winner: w, first_slot: w }; }
      if (a === 'shreset') { if (!confirmed(el, 'Tap again to reset')) return; patch = { ready_a: false, ready_b: false, live_at: null, flip_winner: null, look_a: 1, look_b: 1, extra_live1: 0, extra_live2: 0, extra_vote: 0, status: 'scheduled' }; }
      if (a === 'endb') { if (!confirmed(el, 'Tap again to end it')) return; patch = { status: 'ended' }; }
      if (a === 'noshow') { if (!confirmed(el, 'Tap again to confirm')) return; patch = { no_show: el.dataset.d }; }
      if (a === 'delb') { if (!confirmed(el, 'Tap again to delete')) return; q = sb.from('battles').delete().eq('id', id); }
      const { error } = await (q || sb.from('battles').update(patch).eq('id', id)); if (error) throw error;
      toast(a === 'plus5' ? 'Added 5 minutes. Everyone\'s clock updates now.' : 'Saved.'); await loadCore(); route();
    }
  } catch (x) { toast(x.message || 'Something went wrong.'); }
  finally { el.disabled = false; }
});
function confirmed(el, msg) { if (el.dataset.armed) return true; el.dataset.armed = '1'; el.disabled = false; const t = el.textContent; el.textContent = msg; setTimeout(() => { delete el.dataset.armed; el.textContent = t; }, 3000); return false; }
function sheet(html) { document.getElementById('sheet').innerHTML = html ? `<div style="position:fixed;inset:0;z-index:15;background:rgba(0,0,0,.7);display:flex;align-items:flex-end;justify-content:center" data-act="close" data-overlay="1"><div class="card" style="width:100%;max-width:480px;border-radius:20px 20px 0 0;padding-bottom:calc(20px + env(safe-area-inset-bottom))">${html}</div></div>` : ''; }

// ---------- boot ----------
window.addEventListener('hashchange', route);
// Never await Supabase calls inside this callback: supabase-js holds a lock while it runs,
// and waiting on another call from here freezes every request. Hand the work off instead.
sb.auth.onAuthStateChange((ev, session) => {
  const was = S.user?.id; S.user = session?.user || null;
  if (ev === 'INITIAL_SESSION' || (was === S.user?.id && ev !== 'SIGNED_IN')) return;
  setTimeout(async () => { await loadProfile(); await loadCore(); let pv = null; try { pv = localStorage.getItem('bod-vote'); localStorage.removeItem('bod-vote'); } catch {} if (pv && S.user) { location.hash = '#/vote/' + encodeURIComponent(pv); return; } route(); }, 0);
});
function addGlitch() {
  const g = document.createElement('div'); g.className = 'glitch'; g.setAttribute('aria-hidden', 'true');
  const cols = ['#C8F031', '#C8F031', '#C8F031', '#F2F0EA', '#3df2ff', '#ff3dbb'];
  let h = '';
  for (let i = 0; i < 60; i++) {
    const thin = i % 4 === 0, c = cols[i % cols.length], edge = Math.random() < .6;
    h += `<i class="${thin ? 't' : ''}" style="top:${(Math.random() * 100).toFixed(1)}%;left:${edge ? (Math.random() < .5 ? -5 + Math.random() * 10 : 75 + Math.random() * 25) : Math.random() * 85}%;width:${thin ? 40 + Math.random() * 55 : 8 + Math.random() * 35}%;background:${c};color:${c};--h:${thin ? 2 : 3 + Math.floor(Math.random() * 5)}px;--d:${(2.5 + Math.random() * 5).toFixed(2)}s;--w:-${(Math.random() * 6).toFixed(2)}s"></i>`;
  }
  g.innerHTML = h; document.querySelector('.app').prepend(g);
}
addGlitch();

// Share / follow pop-up: shows after 6 seconds in the app, at most once a day per phone

// "Get the app": add to home screen pop-up
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
window.addEventListener('appinstalled', () => { deferredInstall = null; document.querySelector('.pop')?.remove(); toast('Installed! Find Battle of Designrs on your home screen.'); });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const SHARE_IC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="vertical-align:-3px" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v9h14v-9"/></svg>';
function showInstall(force) {
  if (isStandalone()) { if (force) toast("You're already using the app."); return false; }
  if (!force) { let last = 0; try { last = +localStorage.getItem('bod-inst') || 0; } catch {} if (Date.now() - last < 3 * 24 * 3600e3) return false; }
  try { localStorage.setItem('bod-inst', String(Date.now())); } catch {}
  document.querySelector('.pop')?.remove();
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /Instagram|FBAN|FBAV|Snapchat|TikTok|musical_ly|Line\//i.test(ua);
  const li = t => `<li style="text-align:left">${t}</li>`;
  let steps;
  if (inApp) steps = `<p class="body">You're viewing this inside another app. Open it in your phone's browser first:</p><ol class="body" style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:8px">${li('Tap <b>•••</b> or the menu at the top right.')}${li(`Tap <b>Open in ${ios ? 'Safari' : 'browser'}</b>.`)}${li('Tap <b>Get the app</b> again there.')}</ol><button class="btn ghost full" data-act="copylink">Copy the link instead</button>`;
  else if (ios) steps = `<ol class="body" style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:8px">${li(`Tap the <b>Share</b> button ${SHARE_IC} in Safari. (If you don't see it, tap <b>•••</b> first.)`)}${li('Scroll down and tap <b>Add to Home Screen</b>.')}${li('Tap <b>Add</b>. Done!')}</ol>`;
  else if (deferredInstall) steps = `<button class="btn full" data-act="install">Install the app</button>`;
  else steps = `<ol class="body" style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:8px">${li('Tap the <b>⋮</b> menu at the top right of your browser.')}${li('Tap <b>Install app</b> or <b>Add to Home screen</b>.')}${li('Tap <b>Install</b> or <b>Add</b>. Done!')}</ol>`;
  document.body.insertAdjacentHTML('beforeend', `<div class="pop" data-kind="install" data-act="popclose" data-overlay="1" role="dialog" aria-modal="true" aria-label="Get the app"><div class="box">
    <button class="x" data-act="popclose" aria-label="Close">×</button>
    <div class="in" style="padding-top:26px"><img src="icon-192.png?v=3" alt="" style="width:84px;height:84px;border-radius:20px;align-self:center;object-fit:cover">
    <h2 style="font-size:30px">GET THE APP</h2><p class="small" style="margin:0">Free. No App Store needed. Takes about 10 seconds, and it opens full screen from your home screen like any app.</p>
    ${steps}<button class="back" style="align-self:center" data-act="popclose">Not now</button></div></div></div>`);
  return true;
}
// First visit in the browser: Get the app at 2s, Share & Follow 30s after it's closed.
// In the home-screen app (or if Get the app was dismissed lately): Share & Follow at 15s.
function startPops() {
  if (isStandalone()) { startPopTimer(15000); return; }
  setTimeout(() => { if (document.getElementById('splash') || document.querySelector('.pop')) return; if (!showInstall(false)) startPopTimer(13000); }, 2000);
}
// Auto-update: when a new version is posted, open apps refresh themselves (no reinstall needed).
const MY_VER = (document.querySelector('script[src*="app.js?v="]')?.getAttribute('src').match(/v=(\d+)/) || [])[1];
async function checkUpdate() {
  try {
    const r = await fetch('index.html?u=' + Date.now(), { cache: 'no-store' }); const t = await r.text();
    const v = (t.match(/app\.js\?v=(\d+)/) || [])[1];
    if (MY_VER && v && v !== MY_VER && !document.getElementById('upd')) {
      const busy = location.hash.startsWith('#/battle/') || location.hash.startsWith('#/golive') || LK.room;
      if (!busy && document.visibilityState === 'visible') { location.reload(); return; }
      document.body.insertAdjacentHTML('beforeend', '<button id="upd" class="btn" style="position:fixed;left:50%;transform:translateX(-50%);bottom:calc(90px + env(safe-area-inset-bottom));z-index:40;box-shadow:0 6px 20px rgba(0,0,0,.5)" onclick="location.reload()">New version ready · Tap to refresh</button>');
    }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
setInterval(checkUpdate, 5 * 60e3);
setTimeout(checkUpdate, 4000);

const IG = 'https://www.instagram.com/battleofdesignrs';
const APP_URL = 'https://battleofdesignrs.com/';
function startPopTimer(delay = 15000) {
  let last = 0; try { last = +localStorage.getItem('bod-pop') || 0; } catch {}
  if (Date.now() - last < 24 * 3600e3) return;
  setTimeout(() => {
    if (document.getElementById('splash') || document.querySelector('.pop')) return;
    try { localStorage.setItem('bod-pop', String(Date.now())); } catch {}
    document.body.insertAdjacentHTML('beforeend', `<div class="pop" data-act="popclose" data-overlay="1" role="dialog" aria-modal="true" aria-label="Share and follow us"><div class="box">
      <button class="x" data-act="popclose" aria-label="Close">×</button>
      <img src="needles.jpg" alt="">
      <div class="in"><h2 style="font-size:30px">SHARE US &amp; FOLLOW US</h2>
      <p class="body">Only 1,000 viewers get into test day. Share the app so your friends grab a spot. Follow <b>@battleofdesignrs</b> on Instagram and share the app with a friend.</p>
      <a class="btn full" href="${IG}" target="_blank" rel="noopener" data-act="popclose" data-keep="1">Follow on Instagram</a>
      <button class="btn ghost full" data-act="popshare">Share the app</button>
      <button class="back" style="align-self:center" data-act="popclose">Not now</button></div></div></div>`);
  }, delay);
}

(async () => {
  if (isStandalone()) document.documentElement.classList.add('standalone');
  setTimeout(trackInstall, 3000);
  let seen = false, lastIntro = 0; try { seen = localStorage.getItem('bod-seen'); lastIntro = +localStorage.getItem('bod-intro') || 0; } catch {}
  const showIntro = !seen || Date.now() - lastIntro > 24 * 3600e3 || /[?&]intro=1/.test(location.search); // first visit, then once a day
  if (!showIntro) startPops();
  else { try { localStorage.setItem('bod-intro', String(Date.now())); } catch {}
    document.body.insertAdjacentHTML('beforeend', `<div class="splash" id="splash"><picture class="introvid"><img src="img/hero.jpg?v=3" alt="Battle of Designrs. Not everyone makes the cut." style="width:100%;height:auto;display:block;border-radius:16px"></picture>
    <div class="betanote"><p class="lbl lime" style="margin:0">Beta · Preview mode</p><b>You're early.</b><span>The app is in preview mode, so some features are locked for now. Claim your spot as a <b>viewer</b> or apply as a <b>designer</b> today, and you'll be first in when battles go live.</span></div>
    <button class="btn" style="min-width:200px" data-act="enter">Enter the app</button></div>`); }
  const { data } = await sb.auth.getSession(); S.user = data.session?.user || null;
  await loadProfile(); await loadCore(); route();
  setInterval(async () => { await loadCore(); if (!/^#\/(battle|admin|me)/.test(location.hash)) route(); }, 60000);
})();
