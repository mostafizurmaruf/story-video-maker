// stage.js - reads STORY (story.js) and TIMING (timing.js) and draws any moment t of the video in either shape.
const Q = new URLSearchParams(location.search), WIDE = Q.get('shape') === 'wide', W = WIDE ? 1920 : 1080, H = WIDE ? 1080 : 1920;
const cv = document.getElementById('stage'); cv.width = W; cv.height = H; c = cv.getContext('2d');
const OUT = ['yard', 'village', 'field', 'river', 'street', 'bazaar', 'roof', 'mosque', 'graveyard', 'school', 'station'];
const SEATS = { chair: 118, stool: 90, bench: 112, sofa: 118, bed: 132, cot: 112, rickshaw: 118 };
const PROBLEMS = []; const oops = (i, m) => { const s = `row ${i + 1}: ${m}`; if (!PROBLEMS.includes(s)) PROBLEMS.push(s); };
const norm = w => String(w).normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]/gu, '').toLowerCase();
let ROWS = [], DUR = 0;
// ---------- nothing hangs in the air. A small thing over a table stands ON it: at the right height, inside its edges and in front of it
const TOPS = { table: o => [(o.h || 130) + 18, (o.w || 260) / 2], desk: () => [158, 162], stool: o => [(o.h || 90) + 12, 46], chair: o => [(o.h || 118) + 8, 60], bench: o => [(o.h || 112) + 10, (o.w || 420) / 2], sofa: o => [134, (o.w || 480) / 2 - 46], bed: o => [142, (o.w || 560) / 2 - 10], cot: o => [118, (o.w || 480) / 2], cupboard: () => [420, 105], shelf: () => [380, 110], fridge: () => [370, 78], stove: () => [78, 80], box: o => [(o.w || 120) * .7, (o.w || 120) / 2] };   // [height, half width]
const SMALL = { plate: [46, 1], cup: [20, 1], books: [40, 1], laptop: [70, 1], pot: [60, 1], lantern: [20, 1], flowers: [44, 1], gift: [44, 1], box: [60, 0], bag: [58, 0], suitcase: [56, 0], sack: [50, 0] };   // [half width, belongs on a table even when no height is given]
const LOOSE = { money: [70, 34], coin: [40, 40], letter: [70, 90], envelope: [82, 54] };   // [half width, how far it reaches below its middle]: also used as big signs in the air
const SURFACES = { kitchen: [-266, -600], shop: [-262], bazaar: [-220] };                // counters painted into a place; extra.js may add its own: SURFACES.bakery = [-240]
const topOf = q => { const [h, half] = TOPS[q.p](q), k = q.s || 1; return { y: (q.y || 0) - h * k, half: half * k }; };
function standOn(R, p) {              // -> { x, y, on } where on = the furniture below, or null when it stays where the story put it
  const kind = SMALL[p.p] || LOOSE[p.p]; if (!kind || p.float || R.set === 'card') return null;
  const k = p.s || 1, w = kind[0] * k, loose = !!LOOSE[p.p], low = loose ? kind[1] * k : 0, x = p.x || 0, y = (p.y || 0) + low;
  const under = R.props.filter(q => q !== p && TOPS[q.p] && !(q.p === 'box' && p.p === 'box' && !p.y)).map(q => ({ q, dx: x - (q.x || 0), ...topOf(q) })).filter(b => Math.abs(b.dx) <= b.half + w + (loose ? 0 : 40) && (p.y == null ? kind[1] && ['table', 'desk', 'stove'].includes(b.q.p) && !loose : y < (b.q.y || 0) - 40) && (!loose || Math.abs(y - b.y) < 130)).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y));
  if (under[0]) { const b = under[0], room = Math.max(0, b.half - w * .8); return { dx: clamp(b.dx, -room, room), y: b.y + 3 - low, on: b.q }; }
  if (loose || y > -100) return null; const tops = SURFACES[R.set] || [];
  if (tops.length) return { y: tops.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a) + 3, on: null };
  return OWN_SETS.includes(R.set) ? { y: -8, on: null, lost: true } : { y: p.y, on: null, lost: true };
}
const near = (R, who, name, reach) => R.props.filter(q => q.p === name && Math.abs((q.x || 0) - (who.x || 0)) < reach * (q.s || 1)).sort((a, b) => Math.abs((a.x || 0) - (who.x || 0)) - Math.abs((b.x || 0) - (who.x || 0)))[0];
const RIDES = ['cycle', 'rickshaw', 'cng', 'car', 'bus', 'boat'], riding = R => R.set === 'bus' || R.props.some(q => RIDES.includes(q.p));
function settlePeople(R) {            // people sit on their seat and lie on their bed, also when the numbers in the story are a little off
  if (riding(R)) return; R.props = R.props.map(q => ({ ...q }));
  R.people = R.people.map(o => {
    if (o.pose === 'lie') { const b = near(R, o, 'bed', 280) || near(R, o, 'cot', 240); return b ? { ...o, y: (b.y || 0) - (b.p === 'bed' ? 146 : 118) * (b.s || 1), z: o.z ?? (b.z ?? (b.y || 0) - 30) + 5 } : o; }
    const q = o.sitOn && TOPS[o.sitOn] && near(R, o, o.sitOn, { chair: 110, stool: 110 }[o.sitOn] || 280); if (!q) return o;
    if (['chair', 'stool'].includes(q.p) && Math.abs((q.x || 0) - (o.x || 0)) > 14 && o.to == null) q.x = o.x || 0;
    return Math.abs((o.y || 0) - (q.y || 0)) > 14 ? { ...o, y: q.y || 0 } : o;
  });
}
// ---------- timeline: rows inherit the place, props and people of the row before unless they name a new `set`
function build() {
  Object.entries(STORY.cast).forEach(([k, d]) => STORY.cast[k] = makePerson(k, d, STORY.seed || 1));
  const T = window.TIMING; let clock = 0, prev = null;
  ROWS = STORY.rows.map((r, i) => {
    const n = Math.max(1.4, r.say.length / 14), tm = T ? T.rows[i] : { s: clock, e: clock + n }; clock += n;
    const fresh = !!r.set || !prev, R = { ...r, i, s: tm.s, e: tm.e, fresh };
    R.words = T ? T.words.filter(w => w[3] === i) : r.say.split(/\s+/).map((w, k, a) => [w, tm.s + (tm.e - tm.s) * k / a.length, tm.s + (tm.e - tm.s) * (k + 1) / a.length, i]);
    if (!fresh) { for (const k of ['set', 'time', 'look', 'scroll', 'seed', 'place']) if (R[k] == null) R[k] = prev[k]; R.look = { ...prev.look, ...r.look }; }
    const gone = [].concat(r.gone || []), old = fresh ? [] : prev.people.filter(p => !gone.includes(p.who)).map(p => { const q = { ...p, ...(p.then || []).reduce((a, b) => ({ ...a, ...b }), {}) }; if (q.to != null) { q.x = q.to; } for (const k of ['to', 'enter', 'on', 'dur', 'then', 'say', 'exit', 'run']) delete q[k]; return q; }).filter(q => !(prev.people.find(z => z.who === q.who) || {}).exit);
    const names = (r.people || []).map(p => p.who); new Set(names).size < names.length && oops(i, 'the same person is listed twice');
    R.people = [...old.map(q => { const n = (r.people || []).find(p => p.who === q.who); return n ? { ...q, ...n } : q; }), ...(r.people || []).filter(p => !old.some(q => q.who === p.who))];
    R.props = fresh || r.clearProps ? r.props || [] : [...prev.props.filter(p => !gone.includes(p.id || p.p)).map(p => { const q = { ...p }; if (q.to != null) q.x = q.to; delete q.to; delete q.on; delete q.enter; return q; }), ...(r.props || [])];
    settlePeople(R);
    R.key = fresh ? (r.place || `${r.set}-${i}`) : prev.key; R.sd = r.seed ?? (STORY.seed || 1) * 7 + strSeed(R.key); if (!fresh) R.sd = r.seed ?? prev.sd;
    R.first = fresh ? i : prev.first; prev = R; return R;
  });
  ROWS.forEach((R, i) => { R.end = ROWS[i + 1] ? ROWS[i + 1].s : (T ? T.dur : R.e + .6); if (i === 0) R.s = 0; });
  DUR = ROWS[ROWS.length - 1].end;
}
// seconds (absolute) of a cue inside a row: a spoken word, "word#2" for its second time, or a number of seconds
function cue(R, on, quiet) {
  if (on == null) return R.s; if (typeof on === 'number') return R.s + on;
  const [w, n] = on.split('#'), parts = w.split(/\s+/).map(norm), hit = R.words.filter((_, k) => parts.every((q, j) => R.words[k + j] && (j ? norm(R.words[k + j][0]).startsWith(q) : norm(R.words[k + j][0]).startsWith(q))))[(n || 1) - 1];
  if (!hit) { if (!quiet) oops(R.i, `the word "${on}" is not in this row's text`); return R.s + (R.end - R.s) * .3; } return hit[1];
}
const talking = (R, t) => R.by && R.words.some(w => t >= w[1] - .05 && t <= w[2] + .07);
const half = () => W / 2 / (WIDE ? 1.05 : 1.15);
// how fast the legs go (rate) and how long the steps are (amp) for a body speed V, so that feet and ground agree
function pace(o, V) { const p = STORY.cast[o.who] || {}, G = GAIT(p, o.run), size = G.cycle * (AGES[p.age] || AGES.adult).s * (o.s || 1) * (p.tall || 1), amp = clamp(Math.sqrt(V / size / (o.run ? 1.4 : 1.25)), .6, 1.08); return { amp, rate: V / size / amp * TAU }; }
// where a person / prop is at t -> {...o, x, walk}
function moved(R, o, t, isPerson) {
  let x0 = o.x || 0, x1 = x0, at0 = cue(R, o.on), speed = o.run ? 620 : o.speed || (isPerson ? 300 : 520); const off = half() + (isPerson ? 170 : 750);
  if (o.enter) x0 = o.enter === 'left' ? -off + Math.min(0, x1) : off + Math.max(0, x1); else if (o.exit) { x1 = o.exit === 'left' ? -off : off; } else if (o.to != null) x1 = o.to; else return { ...o, vx: 0 };
  const dist = Math.abs(x1 - x0), dur = o.dur || Math.min(dist / speed, Math.max(.6, (R.end - at0) * (o.exit ? 1 : .82))), dir = Math.sign(x1 - x0), tau = clamp((t - at0) / dur) * dur, on = tau > 0 && tau < dur;
  // speeds up and slows down instead of starting and stopping at once
  const ramp = Math.min(.34, dur / 3.5), V = dist / (dur - ramp) || 0, end = dur - tau, run_ = tau < ramp ? V * tau * tau / 2 / ramp : end < ramp ? dist - V * end * end / 2 / ramp : V * (tau - ramp / 2), x = x0 + dir * run_, g = isPerson && on && o.pose !== 'sit' ? pace(o, V) : null;
  const part = z => ramp * 2 / 3 * Math.pow(clamp(z / ramp), 1.5), walked = part(tau) + clamp(tau - ramp, 0, dur - 2 * ramp) + (end < ramp ? part(ramp) - part(end) : 0);
  return { ...o, x, vx: on ? dir : 0, walk: g ? walked * g.rate : null, gait: g ? g.amp * Math.sqrt(clamp(Math.min(tau, end) / ramp)) : 0, rolled: (x - x0) / 60, hidden: !!o.enter && tau <= 0, face: isPerson && (on || (o.exit && tau >= dur)) ? dir : o.face, carryFace: dir };
}
const SEEN = new Map();               // the same moment is asked for many times while smoothing
function peopleAt(R, t) { const k = R.i + ':' + Math.round(t * 2000); if (!SEEN.has(k)) { if (SEEN.size > 900) SEEN.clear(); SEEN.set(k, peopleNow(R, t)); } return SEEN.get(k).map(o => ({ ...o })); }
function peopleNow(R, t) {
  const L = R.people.map(o0 => { let o = { ...o0 }; for (const th of o0.then || []) if (t >= cue(R, th.on)) { const { on, ...x } = th; Object.assign(o, x); } const m = moved(R, o, t, true); if (o.show != null && t < cue(R, o.show)) m.hidden = true; if (o.hide != null && t >= cue(R, o.hide)) m.hidden = true; if (o.walk === true && (m.walk == null || m.walk === true)) { const V = R.scroll ? Math.abs(R.scroll === true ? 250 : R.scroll) : 0, g = V ? pace(o, V) : { amp: 1, rate: o.run ? 9 : 7.4 }; m.walk = (t - ROWS[R.first].s) * g.rate; m.gait = g.amp; } if (o.walk === false) m.walk = null; if (o.sitOn) { m.pose = 'sit'; m.seat = m.seat || SEATS[o.sitOn] || 112; } m.talk = R.by === o.who && talking(R, t); return m; }).filter(o => !o.hidden && STORY.cast[o.who]);
  const sp = L.find(o => o.who === R.by);
  for (const o of L) { const others = L.filter(q => q !== o), tgt = (typeof o.lookAt === 'string' ? others.find(q => q.who === o.lookAt) : null) || (o !== sp && sp) || others.sort((a, b) => Math.abs(a.x - o.x) - Math.abs(b.x - o.x))[0]; if (o.face == null) o.face = tgt ? (tgt.x >= o.x ? 1 : -1) : 1; if (Array.isArray(o.lookAt)) o.look = [o.lookAt[0] * o.face, o.lookAt[1]]; else if (tgt && !o.vx) { const ha = headY(o), hb = headY(tgt); o.look = [Math.sign(tgt.x - o.x) * o.face, clamp((hb - ha) / 260, -1, 1)]; } else o.look = [.8, 0]; }
  return L;
}
// people as they are drawn: hands, looks, turns and poses of the last third of a second flow into each other. Depends only on t, so frames can be made in any order
const SOFT = Array.from({ length: 15 }, (_, i) => { const h = j => j >= 0 && j < 9 ? (1 - Math.cos(TAU * (j + .5) / 9)) / 9 : 0; return { soft: h(i), hand: 1.1 * h(i) - .1 * h(i - 6) }; });   // hands go a little too far and come back
function actorsAt(R, t) {
  const past = SOFT.map((_, i) => { let q = R, z = t - i / 30; if (z < R.s) { if (R.fresh || !ROWS[R.i - 1]) z = R.s; else { q = ROWS[R.i - 1]; z = Math.max(q.s, z); } } return peopleAt(q, z); });
  return past[0].map(m => {
    let last = m; const H = past.map(L => last = L.find(q => q.who === m.who) || last), acts = new Map(), look = [0, 0]; let turn = 0;
    H.forEach((q, i) => { const k = JSON.stringify([q.act || 'rest', q.hands || 0, q.pose || 'stand', q.seat || 0]); if (!acts.has(k)) acts.set(k, { w: 0, act: q.act, hands: q.hands, pose: q.pose || 'stand', seat: q.seat }); acts.get(k).w += SOFT[i].hand; turn += SOFT[i].soft * (q.face || 1); look[0] += SOFT[i].soft * (q.look ? q.look[0] : 1); look[1] += SOFT[i].soft * (q.look ? q.look[1] : 0); });
    const v = (H[0].x - H[3].x) * 10, before = (H[3].x - H[6].x) * 10, f = m.face || 1, face = turn >= 0 ? 1 : -1, moody = (H[0].mood || 'calm') !== (H[3].mood || 'calm') && m.mood !== 'shock', size = sc(m);
    return { ...m, acts: [...acts.values()], face, turn: face * (.2 + .8 * Math.min(1, Math.abs(turn))), look: [look[0], look[1]], blink: moody || Math.abs(turn) < .5, drag: clamp(v * f / 420 / size, -1.6, 1.6), lean: clamp((v - before) * f / 100 * .006 / size, -.07, .07) };
  });
}
const sc = o => (AGES[STORY.cast[o.who].age] || AGES.adult).s * (o.s || 1) * (STORY.cast[o.who].tall || 1);
const headY = o => (o.y || 0) - (o.pose === 'lie' ? 70 : o.pose === 'floor' ? 254 : o.pose === 'sit' ? 242 + (o.seat || 118) / sc(o) : 436) * sc(o);
// ---------- camera: frames whole bodies, never half a neighbour, with room above for bubbles
function frameOf(R, t) {
  const L = peopleAt(R, t).map(o => ({ ...o, x: o.exit ? (R.people.find(p => p.who === o.who).x || 0) : o.to != null ? o.to : R.people.find(p => p.who === o.who).x || 0 })), q = WIDE && R.camWide != null ? R.camWide : R.cam, obj = q && typeof q === 'object' && !Array.isArray(q) ? q : {};
  let want = typeof q === 'string' && q !== 'wide' ? [q] : Array.isArray(q) ? q : obj.on ? [].concat(obj.on) : q === 'wide' || obj.x != null ? null : R.by ? [R.by] : null;
  if (want && !L.some(o => want.includes(o.who))) want = null;
  const span = o => { const s = sc(o), h = (o.pose === 'lie' ? 265 : o.pose === 'sit' ? 118 : o.item === 'umbrella' ? 235 : 108) * s, e = R.people.find(p => p.who === o.who), xs = e.to != null && !want ? [e.x || 0, e.to] : [o.x]; return [Math.min(...xs) - h, Math.max(...xs) + h]; };
  let pick_ = want ? L.filter(o => want.includes(o.who)) : L, l = -230, r = 230, base = 0, top = -500;
  if (pick_.length) { l = Math.min(...pick_.map(o => span(o)[0])); r = Math.max(...pick_.map(o => span(o)[1])); base = Math.max(...pick_.map(o => o.y || 0)); top = Math.min(...pick_.map(o => headY(o) - 75 * sc(o))); }
  if (obj.fit) { l = Math.min(l, obj.fit[0]); r = Math.max(r, obj.fit[1]); } const card = R.set === 'card', open = !want && OUT.includes(R.set) && obj.x == null;   // outside, a wide picture steps back so that homes and trees are seen to be bigger than people
  const zmax = open ? (WIDE ? .9 : 1.1) : WIDE ? (want ? 1.5 : 1.22) : (want ? 1.92 : 1.5), zmin = WIDE ? .6 : .74, fill = WIDE ? .78 : .9, calc = () => clamp(W * fill / (r - l), zmin, zmax); let z = calc();
  for (let n = 0; n < 4 && want; n++) { const cx = (l + r) / 2, hw = W / 2 / z; let ch = false; for (const o of L) { const [a, b] = span(o); if (b > cx - hw && a < cx + hw && (a < cx - hw + 6 || b > cx + hw - 6)) { const nl = Math.min(l, a), nr = Math.max(r, b); if (nl < l - 1 || nr > r + 1) { l = nl; r = nr; ch = true; } } } if (!ch) break; z = calc(); }
  if (card && !L.length) { z = WIDE ? 1.15 : 1.35; return { x: obj.x || 0, y: obj.y ?? -300, z: z * (obj.z || 1) }; }
  z *= obj.z || 1; z = Math.min(z, (H * (WIDE ? .8 : .72)) / Math.max(160, base - top + 60)); const x = obj.x ?? (l + r) / 2, hgt = (base - top) * z, feet = open && WIDE ? H * .86 : WIDE ? Math.min(H * .9, H * .58 + hgt / 2) : Math.min(H * .84, H * .57 + hgt / 2);
  return { x, y: obj.y ?? base - (feet - H / 2) / z, z };
}
function camera(R, t) {
  const goal = (R, t) => { const f = frameOf(R, R.s + .01), n = R.i % 2 ? 1 : -1, k = (t - R.s) / Math.max(1, R.end - R.s), d = R.still ? 0 : .035 * n * (k - .5); return { ...f, z: f.z * (1 + d) }; };
  const b = goal(R, t), P = ROWS[R.i - 1]; if (R.fresh || !P) return b; const a = goal(P, P.end), k = ease((t - R.s) / Math.min(1.25, R.end - R.s)); return { x: mixN(a.x, b.x, k), y: mixN(a.y, b.y, k), z: a.z * Math.pow(b.z / a.z, k) };
}
// ---------- speech bubbles: drawn on the screen (always the same reading size), placed where no head is covered
function wrapText(txt, max, size) { c.font = `700 ${size}px ${FONT}`; const out = []; let line = ''; for (const w of txt.split(/\s+/)) { const n = line ? line + ' ' + w : w; if (c.measureText(n).width > max && line) { out.push(line); line = w; } else line = n; } out.push(line); return out; }
function bubble(R, b, t, heads, cam) {
  const who = b.who || R.by, s0 = cue(R, b.on), s1 = b.off != null ? cue(R, b.off) : Math.min(R.end, s0 + (b.hold || 60)); if (t < s0 || t >= s1) return; const hd = heads.find(h => h.who === who); if (!hd) { oops(R.i, `bubble for "${who}", who is not on screen`); return; }
  const size = (WIDE ? 50 : 58) * (b.size || 1), L = wrapText(b.t, WIDE ? 520 : 500, size), lh = size * 1.22, bw = Math.max(...L.map(x => c.measureText(x).width)) + 64, bh = L.length * lh + 42, m = 34, topSafe = WIDE ? 40 : 170;
  const k = pop((t - s0) / .28) * (s1 - t < .12 && s1 < R.end ? (s1 - t) / .12 : 1), tries = []; for (const dy of b.think ? [64, 110, 170, 240] : [26, 70, 130, 210]) for (const dx of [0, .42, -.42, .75, -.75]) tries.push([hd.x + dx * bw, hd.top - dy - bh / 2]); for (const q of [1, -1]) tries.push([hd.x + q * (hd.r + bw / 2 + 34), hd.y - 20]);
  const fit = ([x, y]) => [clamp(x, m + bw / 2, W - m - bw / 2), clamp(y, topSafe + bh / 2, H - 300)], clear = ([x, y]) => heads.every(h => x + bw / 2 < h.x - h.r - 4 || x - bw / 2 > h.x + h.r + 4 || y + bh / 2 < h.top + 2 || y - bh / 2 > h.y + h.r); const P = tries.map(fit), g = P.find(clear); if (!g) oops(R.i, `bubble "${b.t}" covers a head: shorten it or use a wider cam`); const [x, y] = g || P[0];
  const col = b.think ? '#8f89a8' : mix(STORY.cast[who].topCol, INK, .3), fill = b.shout ? '#ffe9b8' : '#ffffff'; c.save(); c.translate(hd.x * .25 + x * .75, y + bh / 2); c.scale(k, k); c.translate(-(hd.x * .25 + x * .75), -(y + bh / 2));
  const side = y + bh / 2 > hd.top + 12, tx = clamp(hd.x, x - bw / 2 + 44, x + bw / 2 - 44), tipx = side ? (x > hd.x ? x - bw / 2 - 30 : x + bw / 2 + 30) : mixN(tx, hd.x, .6), tipy = side ? hd.y + 8 : Math.min(hd.top - 4, y + bh / 2 + 44);
  if (b.think) { for (const [q, rr] of [[.35, 13], [.75, 8]]) oval(mixN(tx, hd.x, q), mixN(y + bh / 2 + 8, hd.top, q), rr, rr, fill, 5, col); box(x - bw / 2, y - bh / 2, bw, bh, bh / 2, fill, 6, col); } else { const tail = () => { if (side) { const ex = x > hd.x ? x - bw / 2 : x + bw / 2; c.moveTo(ex, y - 18); c.lineTo(tipx, tipy); c.lineTo(ex, y + 18); } else { c.moveTo(tx - 20, y + bh / 2 - 3); c.quadraticCurveTo(tx - 4, y + bh / 2 + 16, tipx, tipy); c.quadraticCurveTo(tx + 14, y + bh / 2 + 14, tx + 20, y + bh / 2 - 3); } }; shape(tail, fill, 6, col); box(x - bw / 2, y - bh / 2, bw, bh, 26, fill, 6, col); c.beginPath(); tail(); c.fillStyle = fill; c.fill(); }
  L.forEach((s, i) => words(s, x, y + (i - (L.length - 1) / 2) * lh, size, INK)); c.restore(); if (b.t.length > 30) oops(R.i, `bubble "${b.t}" is long: keep 1-4 words`); if (L.length > 2) oops(R.i, `bubble "${b.t}" has more than 2 lines`);
}
const ctxOf = (R, t) => ({ ...(R.look || {}), time: R.time || 'day', seed: R.sd, key: R.key, scroll: R.scroll ? (t - ROWS[R.first].s) * (R.scroll === true ? 250 : R.scroll) : R.look?.scroll });
function drawRow(R, t, cam0) {
  const cam = cam0 || camera(R, t), sh = (R.fx || []).filter(f => f.fx === 'shake').reduce((a, f) => { const q = t - cue(R, f.on); return a + (q > 0 && q < .45 ? (1 - q / .45) * (f.k || 14) : 0); }, 0), v = { l: cam.x - W / 2 / cam.z, r: cam.x + W / 2 / cam.z, t: cam.y - H / 2 / cam.z, b: cam.y + H / 2 / cam.z };
  c.save(); c.translate(W / 2 + Math.sin(t * 71) * sh, H / 2 + Math.cos(t * 83) * sh); c.scale(cam.z, cam.z); c.translate(-cam.x, -cam.y); const pad = { l: v.l - 30, r: v.r + 30, t: v.t - 30, b: v.b + 30 }, q = ctxOf(R, t);
  if (!SETS[R.set]) { oops(R.i, `no set called "${R.set}"`); c.fillStyle = '#ccc'; c.fillRect(v.l, v.t, 5000, 5000); } else SETS[R.set](pad, q, t);
  const night = { night: 'rgba(26,24,88,.40)', evening: 'rgba(190,80,60,.13)', rain: 'rgba(60,80,110,.20)', morning: 'rgba(255,190,110,.10)' }[q.time], outdoors = OUT.includes(R.set) || R.outdoors; if (night && outdoors) { c.fillStyle = night; c.fillRect(pad.l, pad.t, pad.r - pad.l, pad.b - pad.t); } else if (q.time === 'night' && R.set !== 'card') { c.fillStyle = q.dark ? 'rgba(26,24,88,.42)' : 'rgba(26,24,88,.16)'; c.fillRect(pad.l, pad.t, pad.r - pad.l, pad.b - pad.t); }
  const L = actorsAt(R, t), places = new Map(R.props.map(p => [p, standOn(R, p)])), depth = p => p.z ?? (p.front ? 1e4 : (p.y || 0) - 30), drawProp = p0 => { const p = moved(R, p0, t, false), st = places.get(p0); if (st) { p.y = st.y; if (st.on) { const m = moved(R, st.on, t, false); if (p0.to == null && !p0.enter && !p0.exit) p.x = m.x + st.dx; if (m.hidden) p.hidden = true; } } if (p.hidden || (p.show != null && t < cue(R, p.show)) || (p.hide != null && t >= cue(R, p.hide))) return; const f = PROPS[p.p]; if (!f) return oops(R.i, `no prop called "${p.p}"`); const s = (p.s || 1) * (p.show != null && !p.noPop ? pop((t - cue(R, p.show)) / .3) : 1); if (s <= 0) return; at(p.x || 0, p.y || 0, s, () => f({ ...p, roll: 0, ...(p.rolled ? { roll: 1 } : p.roll ? { roll: p.roll } : {}), tl: t, when: q => cue(R, q), k: clamp((t - R.s) / (R.end - R.s)), talking: talking(R, t) ? R.by : null }, p.rolled ? (p.face === -1 ? -p.rolled : p.rolled) : t), p.rot || 0, p.face || 1); };
  const items = [...R.props.map((p, i) => ({ z: places.get(p)?.on ? Math.max(p.z ?? -1e9, p.front ? 1e4 : -1e9, depth(places.get(p).on) + .5 + i * .01) : depth(p), f: () => drawProp(p) })), ...L.map(o => ({ z: o.z ?? (o.y || 0), f: () => { const p = STORY.cast[o.who]; if (o.act && !ACTS[o.act]) oops(R.i, `no act called "${o.act}"`); if (o.item && !ITEMS[o.item]) oops(R.i, `no item called "${o.item}"`); const g = { y: 0, mood: 'calm', ...o, y: o.y || 0 }; o.pose === 'lie' ? lying(p, g, t) : person(p, g, t); } }))].sort((a, b) => a.z - b.z); items.forEach(i => i.f());
  for (const x of R.text || []) { const s0 = cue(R, x.on), k = pop((t - s0) / .3); if (k > 0) at(x.x || 0, x.y ?? -560, k, () => { if (x.plate) { c.font = `700 ${x.size || 90}px ${FONT}`; const w = c.measureText(x.t).width + 60; box(-w / 2, -(x.size || 90) * .72, w, (x.size || 90) * 1.44, 20, x.plate, 5); } words(x.t, 0, 0, x.size || 90, x.col || INK); }); }
  if (q.time === 'rain' && outdoors) for (let i = 0; i < 90; i++) { const p = (t * (1.3 + rnd(i, 2) * .5) + rnd(i, 3)) % 1, x = pad.l + rnd(i, 4) * (pad.r - pad.l), y = pad.t + p * (pad.b - pad.t); stroke([[x, y], [x - 9, y + 44]], 'rgba(235,245,255,.5)', 2.6); }
  c.restore(); const heads = L.map(o => { const A = AGES[STORY.cast[o.who].age] || AGES.adult, s = sc(o), x = (o.x + (o.pose === 'lie' ? -186 * s * o.face : 4) - cam.x) * cam.z + W / 2, y = (headY(o) - cam.y) * cam.z + H / 2; return { who: o.who, x, y, r: 62 * A.head * s * cam.z, top: y - ((o.item === 'umbrella' ? 190 : 0) + 88 * A.head) * s * cam.z }; });
  return { cam, heads, L };
}
function frame(t) {
  t = clamp(t, 0, DUR - .001); const R = ROWS.find(r => t < r.end) || ROWS[ROWS.length - 1]; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; const { heads, cam } = drawRow(R, t);
  const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .5, W / 2, H / 2, Math.hypot(W, H) * .56); g.addColorStop(0, 'rgba(43,33,69,0)'); g.addColorStop(1, 'rgba(43,33,69,.13)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (const b of [].concat(R.bubble || [])) bubble(R, b, t, heads, cam);
  for (const f of R.fx || []) if (f.fx === 'flash') { const q = t - cue(R, f.on); if (q >= 0 && q < .22) { c.fillStyle = `rgba(255,255,255,${.75 * (1 - q / .22)})`; c.fillRect(0, 0, W, H); } } else if (f.fx === 'dim') { const k = ease((t - cue(R, f.on)) / .8); c.fillStyle = `rgba(24,18,48,${.45 * k})`; c.fillRect(0, 0, W, H); }
  if (DUR - t < .7) { c.fillStyle = `rgba(24,18,48,${1 - (DUR - t) / .7})`; c.fillRect(0, 0, W, H); }
  if (STORY.mark) { c.save(); c.globalAlpha = .62; c.shadowColor = 'rgba(30,20,50,.55)'; c.shadowBlur = 8; words(STORY.mark, W - 40, WIDE ? H - 44 : H - 330, WIDE ? 30 : 34, '#ffffff', 600, 'right'); c.restore(); }
}
// checks every row and returns a plain list of things to fix
function audit() {
  ROWS.forEach((R, i) => { const len = R.end - R.s; for (const k of [.06, .5, .95]) { const t = R.s + len * k; frame(t); const cam = camera(R, t), L = peopleAt(R, t); L.forEach((o, a) => { const s = sc(o), sx = (o.x - cam.x) * cam.z + W / 2, w = (o.pose === 'lie' ? 250 : 62) * s * cam.z, fy = ((o.y || 0) - cam.y) * cam.z + H / 2; if (!o.vx && !o.enter && !o.exit && sx + w > 0 && sx - w < W && (sx - w < -4 || sx + w > W + 4)) oops(i, `${o.who} is cut by the edge of the frame`); if (sx + w > 0 && sx - w < W && fy > H + 4) oops(i, `${o.who}'s feet are below the frame`); L.slice(a + 1).forEach(p => { if (!o.vx && !p.vx && !o.hug && !p.hug && o.pose !== 'lie' && p.pose !== 'lie' && Math.abs(o.x - p.x) < (o.pose === 'sit' || p.pose === 'sit' ? 150 : 105) * Math.max(sc(o), sc(p)) && Math.abs(headY(o) - headY(p)) < 130) oops(i, `${o.who} and ${p.who} stand on top of each other`); }); }); }
    for (const p of R.props) if ((standOn(R, p) || {}).lost) oops(i, `${p.p} hangs in the air: give it a table, stool or other furniture below (same x), or add float: true if it really flies`);
    if (!riding(R) && OWN_SETS.includes(R.set)) for (const p of R.people) { if (p.sitOn && TOPS[p.sitOn] && !near(R, p, p.sitOn, { chair: 110, stool: 110 }[p.sitOn] || 280)) oops(i, `${p.who} sits in the air: add { p: '${p.sitOn}', x: ${p.x || 0} } to props`); if (p.pose === 'lie' && (p.y || 0) < -40 && !near(R, p, 'bed', 280) && !near(R, p, 'cot', 240)) oops(i, `${p.who} lies in the air: add a bed or cot at x: ${p.x || 0}`); if (!p.sitOn && p.pose !== 'lie' && !p.float && (p.y || 0) < -110) oops(i, `${p.who} stands above the ground: y should be between -90 and 40`); }
    for (const p of R.props) if (['table', 'desk', 'chair', 'stool', 'bench', 'sofa', 'bed', 'cot', 'cupboard', 'shelf', 'fridge', 'stove', 'tv'].includes(p.p) && !p.float && (p.y || 0) < -110 && OWN_SETS.includes(R.set)) oops(i, `${p.p} stands above the floor: y should be between -90 and 40`);
    if (len > 8) oops(i, `is ${len.toFixed(1)} s long: split it or add an action on a word`); for (const f of R.sfx || []) cue(R, f.on); if (R.by && !STORY.cast[R.by]) oops(i, `"${R.by}" is not in the cast`); R.people.forEach(p => STORY.cast[p.who] || oops(i, `"${p.who}" is not in the cast`)); if (R.by && STORY.cast[R.by] && !R.people.some(p => p.who === R.by) && !R.voiceOff) oops(i, `${R.by} speaks but is not on screen (add voiceOff:true if that is meant)`); });
  return PROBLEMS;
}
// background sound of each place: [name, loudness]. Outdoors these are heard by day; night and rain change them below.
const AMB = {
  yard: [['birds', 1], ['wind', .5]], village: [['birds', 1], ['wind', .6]], field: [['wind', 1], ['birds', .7]], river: [['water', 1], ['birds', .6]],
  street: [['road', 1]], bazaar: [['crowd', 1], ['road', .3]], roof: [['wind', .8], ['road', .4]], mosque: [['birds', .8], ['wind', .6]],
  graveyard: [['wind', 1.2]], school: [['kids', 1], ['birds', .5]], station: [['train', 1], ['crowd', .6]],
  room: [['hush', 1], ['birds', .25]], tinRoom: [['hush', .8], ['birds', .5]], kitchen: [['sizzle', 1], ['hush', .6]], mudKitchen: [['fire', 1], ['birds', .4]],
  hospital: [['monitor', 1], ['hush', 1.2]], office: [['typing', 1], ['hush', 1.3]], classroom: [['kids', .35], ['hush', .8]], shop: [['road', .45], ['crowd', .3]], bus: [['engine', 1]],
};
const HUSHED = ['birds', 'kids'];  // not heard at night or in the rain
function ambOf(R) {
  const out = OUT.includes(R.set) || R.outdoors, own = AMB[R.set] || (R.set === 'card' ? [] : out ? AMB.yard : [['hush', 1]]);
  if (R.ambNow != null) return [].concat(R.ambNow).map(x => typeof x === 'string' ? { n: x, g: 1 } : { n: x.n, g: x.g ?? 1 }).filter(x => x.n !== 'none');
  const night = R.time === 'night', wet = R.time === 'rain' && R.set !== 'card', L = own.filter(([n]) => !(night || wet) || !HUSHED.includes(n)).map(([n, g]) => ({ n, g: wet && out ? g * .5 : g, set: R.set, night }));
  if (night && R.set !== 'card' && R.set !== 'bus') L.push({ n: 'crickets', g: out ? 1 : .45, set: R.set, night });
  if (wet) L.push({ n: out ? 'rain' : R.set === 'tinRoom' ? 'rainTin' : 'rainIn', g: 1 }, { n: 'thunderFar', g: out ? 1 : .6 });
  return L;
}
// one cue per sound for as long as it goes on, also over a change of place
function ambience() {
  const done = [], open = new Map(); let amb = null;
  ROWS.forEach(R => { amb = R.fresh ? R.amb : R.amb ?? amb; const now = new Map(ambOf({ ...R, ambNow: amb }).map(x => [JSON.stringify(x), x]));
    for (const k of [...open.keys()]) if (!now.has(k)) open.delete(k);
    now.forEach((x, k) => { if (open.has(k)) open.get(k).d = R.end - open.get(k).t; else { const q = { ...x, t: R.s, d: R.end - R.s, bed: true }; open.set(k, q); done.push(q); } }); });
  return done;
}
// music by itself: each row votes with the moods of its people and its strongest words, and a change has to be worth it, so the music turns only with the story
const FEEL = { sad: 'sad', cry: 'sad', tired: 'sad', scared: 'tense', shock: 'tense', angry: 'tense', worried: 'tense', stern: 'tense', happy: 'happy', laugh: 'happy', proud: 'hope', shy: 'warm', calm: 'warm', asleep: 'warm' };
const FEEL_WORDS = [['sad', /কাঁদ|কান্না|মারা গে|মৃত্যু|দুঃখ|কষ্ট|চোখের পানি|একা|হারি/], ['tense', /ভয়|হঠাৎ|চিৎকার|বিপদ|রাগ|পুলিশ|অন্ধকার/], ['happy', /হাসি|হেসে|খুশি|আনন্দ|মজা|বিয়ে/], ['hope', /স্বপ্ন|নতুন|দোয়া|ক্ষমা|ফিরে পে|সফল/]].map(([m, re]) => [m, new RegExp(re.source.normalize('NFC'))]);
function autoMusic() {
  const M = ['sad', 'tense', 'happy', 'hope', 'warm'];
  const votes = ROWS.map(R => { const v = { sad: 0, tense: 0, happy: 0, hope: 0, warm: .25 }; let n = 0;
    for (const o of R.people) { const w = o.who === R.by ? 2 : 1, L = [o, ...(o.then || [])].filter((q, i) => !i || q.mood); for (const q of L) { let f = FEEL[q.mood || 'calm'] || 'warm', k = w / L.length * (f === 'warm' ? .4 : 1); if ((o.tears || q.tears) && f === 'happy') f = 'hope'; else if (o.tears || q.tears) f = 'sad'; if (f === 'hope') v.happy += k * .4; if (q.mood === 'worried') v.sad += k * .5; v[f] += k; } n += w; }
    for (const m of M) v[m] /= Math.max(1, n); for (const [m, re] of FEEL_WORDS) if (re.test(String(R.say).normalize('NFC'))) v[m] += .4; for (const m of M) v[m] *= R.end - R.s; return v; });
  let best = M.map(m => ({ v: votes[0][m], path: [m] }));
  for (let i = 1; i < ROWS.length; i++) best = M.map(m => { const from = best.map(b => ({ v: b.v - (b.path[b.path.length - 1] === m ? 0 : ROWS[i].fresh ? 1.6 : 3), path: b.path })).reduce((a, b) => b.v > a.v ? b : a); return { v: from.v + votes[i][m], path: [...from.path, m] }; });
  const P = best.reduce((a, b) => b.v > a.v ? b : a).path; return P.map((mood, i) => ({ row: i + 1, mood })).filter((q, i) => !i || q.mood !== P[i - 1]);
}
// everything the sound tool needs
function soundCues() { const E = []; ROWS.forEach(R => { for (const f of R.sfx || []) E.push({ n: f.n, t: cue(R, f.on, 1), g: f.g || 1, d: f.d }); for (const b of [].concat(R.bubble || [])) E.push({ n: 'pop', t: cue(R, b.on, 1), g: .5 }); for (const o of R.people) if (o.enter || o.to != null || o.exit) E.push({ n: 'steps', t: cue(R, o.on, 1), d: Math.min(2.6, R.end - cue(R, o.on, 1)), g: .6, run: !!o.run }); }); E.push(...ambience()); return { dur: DUR, cues: E, ambGain: STORY.ambGain ?? 1, seed: STORY.seed || 1, music: (Array.isArray(STORY.music) ? STORY.music : autoMusic()).map(m => ({ t: ROWS[(m.row || 1) - 1].s, mood: m.mood })) }; }
window.ready = (async () => { try { await Promise.race([Promise.all([500, 600, 700].map(w => document.fonts.load(`${w} 40px "Baloo Da 2"`, 'কখগ ১২৩ abc'))), new Promise(r => setTimeout(r, 9000))]); } catch (e) {} build(); return { dur: DUR, rows: ROWS.map(r => ({ s: r.s, end: r.end, say: r.say })), w: W, h: H, vibe: `${vibeOf({})} look${VIBES[STORY.vibe] ? '' : ' (read from the story)'}`, font: document.fonts.check('700 40px "Baloo Da 2"', 'ক') }; })();
window.grab = (t, q = .92) => { frame(t); return cv.toDataURL('image/jpeg', q); };
// thumbnail: one clean moment (no bubbles, no fade) with the story's big title on top. STORY.thumb = { row, at, t, sub, col }
window.thumb = (o = {}) => {
  const T = { ...(STORY.thumb || {}), ...o }, busy = r => r.people.length * 2 + (r.by ? 1 : 0) + (r.set === 'card' ? -9 : 0);
  const R = T.row ? ROWS[T.row - 1] : ROWS.slice(1, -1).reduce((a, r) => busy(r) > busy(a) ? r : a, ROWS[Math.floor(ROWS.length / 3)] || ROWS[0]);
  if (!R) throw new Error(`there is no row ${T.row}`);
  const t = R.s + (R.end - R.s) * (T.at ?? .8), clean = () => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; }; clean();
  // layout first: Facebook crops a 9:16 cover to its middle (4:5), so all words stay between SAFE[0] and SAFE[1]. No dark shade anywhere: a thick outline keeps the title readable
  const SAFE = WIDE ? [50, H - 50] : [345, H - 345], max = W - (WIDE ? 160 : 120); let size = WIDE ? 150 : 136, L = [], sub = T.sub ? (WIDE ? 62 : 66) : 0, S = [];
  if (T.t) for (const parts = String(T.t).split('|').map(x => x.trim()); ; size -= 6) { L = parts.flatMap(x => wrapText(x, max, size)); if (size <= 60 || (L.length <= (WIDE ? 2 : 3) && L.every(x => c.measureText(x).width <= max))) break; }
  if (sub) for (; ; sub -= 4) { S = wrapText(String(T.sub), max - 70, sub); if (sub <= 38 || S.length <= (WIDE ? 1 : 2)) break; }
  const lh = size * 1.16, h = L.length * lh, sh = sub ? S.length * sub * 1.25 + 34 : 0, subTop = SAFE[1] - sh, top = WIDE ? subTop - (sub ? 22 : 0) - h : SAFE[0];
  let cam = camera(R, t); const { heads } = drawRow(R, t, cam);
  if (!WIDE && L.length && heads.length) {   // 9:16: people stand between the title and the question
    const px = y => (y - cam.y) * cam.z + H / 2, feet = px(Math.max(...peopleAt(R, t).map(o => o.y || 0))) + 12, head = Math.min(...heads.map(q => q.top)), y0 = top + h + 34, y1 = sub ? subTop - 26 : SAFE[1] + 60, k = Math.min(1, (y1 - y0) / (feet - head)), z = cam.z * k;
    const want = clamp(feet, y0 + (feet - head) * k, y1), world = cam.y + (feet - H / 2) / cam.z; cam = { ...cam, z, y: world - (want - H / 2) / z }; clean(); drawRow(R, t, cam);
  }
  const line = (s, y, sz, fill) => { c.font = `700 ${sz}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = sz * .2; c.strokeStyle = INK; c.strokeText(s, W / 2, y); c.fillStyle = fill; c.fillText(s, W / 2, y); };
  L.forEach((s, i) => line(s, top + lh * (i + .5), size, i === 0 ? (T.col || '#ffd23f') : '#ffffff'));
  if (sub) { c.font = `700 ${sub}px ${FONT}`; const w = Math.max(...S.map(x => c.measureText(x).width)) + 80; box(W / 2 - w / 2, subTop, w, sh, 30, T.subCol || '#fff6df', 6, INK); S.forEach((s, i) => words(s, W / 2, subTop + sh / 2 + (i - (S.length - 1) / 2) * sub * 1.25, sub, INK)); }
  if (STORY.mark) { c.save(); c.globalAlpha = .8; words(STORY.mark, W - 40, WIDE ? 50 : 300, WIDE ? 34 : 38, '#ffffff', 600, 'right'); c.restore(); }
  const k = document.createElement('canvas'); k.width = WIDE ? 1280 : W; k.height = WIDE ? 720 : H; const x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, k.width, k.height);
  return { row: R.i + 1, src: k.toDataURL('image/jpeg', .93) };
};
