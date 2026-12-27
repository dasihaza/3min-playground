/* 임진왜란: 난중일기 — 게임 엔진 (지도, 부대, 전투, 자원, 그리기)
 * 화면 버튼과 메뉴는 ui.js, 수치는 data.js, 캠페인은 missions.js 에 있습니다.
 */
(function () {
  'use strict';
  const D = window.IJ_DATA, AT = window.IJ_ATLAS, MO = window.IJ_MOTION || {};
  const T = 40;                                   // 한 칸의 크기(px)
  const LAND = 0, WATER = 1, MTN = 2, FORD = 3, SWAMP = 4;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hyp = Math.hypot;
  function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* ═════════════ 지도 만들기 ═════════════ */
  const SWING = { chop: 1.05, build: .62, farm: 1.5, mine: 1.2 };          // 한 번 내려찍는 데 걸리는 시간(초)
  const WH = 72;                                                             // 일하는 백성 그림 한 칸의 높이
  const WROW = { chop: 0, build: 1, farm: 2, mine: 3 };                       // worker.webp 의 줄 (칸: 0 들기, 1 가운데, 2 찍기)
  const MH = {}; for (const k in D.units) { const d = D.units[k]; if (MO[d.spr] && !MH[d.spr]) MH[d.spr] = d.h; }   // 같은 그림을 더 크게 쓰는 부대(왜군 이름난 장수)를 위한 기준 키
  class GameMap {
    constructor(w, h, base, seed) {
      this.w = w; this.h = h; this.t = new Uint8Array(w * h).fill(base || 0); this.rand = rng(seed || 1); this.res = [];
    }
    i(x, y) { return y * this.w + x; }
    at(x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.t[y * this.w + x]; }
    set(k, x, y) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.t[y * this.w + x] = k; }
    ell(k, cx, cy, rx, ry) {
      const ph = this.rand() * 6.28;
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry, a = Math.atan2(dy, dx);
        const wob = 1 + .07 * Math.sin(a * 3 + ph) + .05 * Math.sin(a * 7 + ph * 2);
        if (hyp(dx, dy) < wob) this.set(k, x, y);
      }
    }
    rect(k, x, y, w, h) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(k, i, j); }
    river(k, pts, wd) {
      for (let n = 0; n < pts.length - 1; n++) {
        const [ax, ay] = pts[n], [bx, by] = pts[n + 1], L = hyp(bx - ax, by - ay);
        for (let s = 0; s <= L; s += .4) {
          const cx = ax + (bx - ax) * s / L, cy = ay + (by - ay) * s / L, r = wd / 2;
          for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (hyp(x + .5 - cx, y + .5 - cy) <= r) this.set(k, x, y);
        }
      }
    }
    scatter(kind, x, y, rx, ry, dens, amt) {
      for (let j = Math.floor(y - ry); j <= y + ry; j++) for (let i = Math.floor(x - rx); i <= x + rx; i++) {
        if (hyp((i + .5 - x) / rx, (j + .5 - y) / ry) > 1.05 || this.rand() > dens) continue;
        const t = this.at(i, j);
        if (kind === 'fish' ? t !== WATER : t !== LAND) continue;
        if (this.res.some(r => r.x === i && r.y === j)) continue;
        this.res.push({ kind, x: i, y: j, amt });
      }
    }
    trees(x, y, rx, ry, dens) { this.scatter('tree', x, y, rx, ry, dens, 130); }
    ore(x, y, n) { const o = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [2, 1]]; for (let k = 0; k < n; k++) this.scatter('ore', x + o[k][0] + .5, y + o[k][1] + .5, .6, .6, 2, 450); }
    fish(x, y, n) { const o = [[0, 0], [2, 1], [-2, 1], [0, 2.4]]; for (let k = 0; k < n; k++) this.scatter('fish', x + o[k][0] + .5, y + o[k][1] + .5, .6, .6, 2, 500); }
  }

  /* ═════════════ 게임 ═════════════ */
  let UID = 1;
  class Game {
    constructor(def, opt) {
      this.def = def; this.opt = opt; this.t = 0; this.over = null; this.paused = false; this.speed = 1;
      const m = this.map = new GameMap(def.w, def.h, def.base || 0, def.seed);
      def.map(m);
      this.w = def.w; this.h = def.h; const N = this.w * this.h;
      this.block = new Int32Array(N);           // 건물·자원이 차지한 칸(그 물체의 번호)
      this.ents = []; this.byId = new Map(); this.shots = []; this.fx = []; this.spots = [];
      this.rsc = [def.res.slice(), [600, 600, 300]]; this.tech = [{}, {}];
      this.stats = { gath: [0, 0, 0], routed: {}, lost: 0, bldLost: 0, heroLost: 0, skill: {}, made: 0 };
      this.stats.abil = {}; this.warns = [];                                  // warns: 곧 올 적의 공격
      this.vars = { kill: 0 }; this.timers = []; this.whens = []; this.goalStage = 0; this.waves = 0;
      this.pathQ = 0; this.sel = []; this.groups = {};
      this.seen = new Uint8Array(N); this.vis = new Uint8Array(N); this.visT = 0;
      this.land = new Uint8Array(N); this.sea = new Uint8Array(N); this.seaBig = new Uint8Array(N);
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x, t = m.t[i];
        this.land[i] = (t === LAND || t === FORD || t === SWAMP) ? 1 : 0; this.sea[i] = t === WATER ? 1 : 0;
      }
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        let ok = this.sea[y * this.w + x];
        if (ok) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < this.w && Y < this.h && !this.sea[Y * this.w + X]) ok = 0; }
        this.seaBig[y * this.w + x] = ok;
      }
      this.nodes = m.res.map(r => {
        const o = { id: UID++, node: true, kind: r.kind, x: r.x + .5, y: r.y + .5, amt: r.amt, max: r.amt, v: m.rand(), sc: .85 + m.rand() * .35 };
        this.byId.set(o.id, o); if (r.kind !== 'fish') this.block[r.y * this.w + r.x] = o.id; return o;
      });
      this._astar();
      this.camX = 0; this.camY = 0; this.zoom = 1;
      def.setup(this);
      this.goals = def.goals.map(g => ({ g, done: false, cur: 0, shown: false }));
      this._openStage(); this._fog(true);
    }
    hook(n, ...a) { const f = this.opt.on && this.opt.on[n]; if (f) f(...a); }

    /* ── 캠페인에서 쓰는 도우미 ── */
    at(t, fn) { this.timers.push({ t, fn }); }
    after(d, fn) { this.timers.push({ t: this.t + d, fn }); }
    when(test, fn) { this.whens.push({ test, fn }); }
    say(face, name, text) { this.hook('say', face, name, text); }
    note(title, text) { this.hook('note', title, text); }
    toast(text) { this.hook('toast', text); }
    cam(x, y) { this.camX = x * T; this.camY = y * T; }
    gain(r) { for (let i = 0; i < 3; i++) this.rsc[0][i] += r[i]; this.hook('res'); }
    n(type, team) { team = team || 0; let c = 0; for (const e of this.ents) if (!e.out && e.team === team && e.type === type && !(e.prog < 1)) c++; return c; }
    count(team) { let c = 0; for (const e of this.ents) if (!e.out && !e.bld && e.team === team) c++; return c; }
    ships(team) { let c = 0; for (const e of this.ents) if (!e.out && !e.bld && e.team === team && e.sea) c++; return c; }
    bcount(team) { let c = 0; for (const e of this.ents) if (!e.out && e.bld && e.team === team) c++; return c; }
    walls(x1, y1, x2, y2, team) { for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) if (!this.block[y * this.w + x] && this.land[y * this.w + x]) this.bld('wall', team || 0, x, y); }
    work() {                                       // 백성들에게 처음 할 일 나누어 주기
      this.ents.filter(e => !e.team && e.d.work).forEach((e, i) => { e.ctype = i % 2 ? 1 : 0; const o = this._next(e) || (e.ctype = 1, this._next(e)); if (o) { e.ord = 'gather'; e.job = o.id; } });
    }
    spot(x, y, label, test, fn) { this.spots.push({ x, y, label, test, fn, done: false }); }
    hero(id, x, y, o) { const e = this.add(id, 0, x, y, o); return e; }
    wave(types, x, y, tx, ty) {
      const out = []; let i = 0, n = 0; for (const k in types) n += types[k];
      const sea = D.units[Object.keys(types)[0]].dom === 'sea', gap = sea ? 2.7 : 1, cols = Math.ceil(Math.sqrt(n * 1.6));
      for (const k in types) for (let c = 0; c < types[k]; c++, i++) {
        const e = this.add(k, 1, clamp(x + (i % cols - (cols - 1) / 2) * gap, 1, this.w - 1.2), clamp(y + (Math.floor(i / cols) - (sea ? 1.5 : 0)) * gap, 1, this.h - 1.2));
        e.raid = [tx, ty]; this.go(e, tx + (i % cols - cols / 2) * .8, ty, true); out.push(e);
      }
      this.waves++; this.hook('alarm', x, y); return out;
    }
    /* 예고가 있는 공격. spots: [x, y, 이름, 목표x, 목표y] 가운데 하나(때로는 둘)에서 옵니다. 부대 수는 그대로 두고 구성만 조금 바뀝니다.
       봉수대가 있으면 18초 전에 부대 구성까지, 없으면 10초 전(어려움은 6초)에 방향만 알 수 있습니다. */
    plan(t, types, spots, o) {
      o = o || {};
      this.at(Math.max(this.t, t - 18), () => {
        const u = o.keep ? Object.assign({}, types) : this._mix(types), n = Object.values(u).reduce((a, b) => a + b, 0), i = Math.random() * spots.length | 0, two = spots.length > 1 && !o.keep && n >= 9 && Math.random() < .3;
        const at = two ? [spots[i], spots[(i + 1) % spots.length]] : [spots[i]], sea = !!this.def.noBuild, eye = sea || this.n('beacon') > 0;
        const w = { at: t, show: t - (eye && !sea ? 18 : this.opt.diff === 2 ? 6 : 10), spots: at.map(s => [s[0], s[1]]), label: at.map(s => s[2]).join(', '), units: eye ? u : null }; this.warns.push(w);
        this.at(t, () => {
          this.warns = this.warns.filter(v => v !== w); const out = [], half = {}, rest = {};
          if (two) for (const k in u) { half[k] = Math.ceil(u[k] / 2); rest[k] = u[k] - half[k]; }
          at.forEach((s, j) => { const g = two ? (j ? rest : half) : u; if (Object.values(g).some(v => v > 0)) out.push(...this.wave(g, s[0], s[1], s[3], s[4])); });
          if (o.then) o.then(out);
        });
      });
    }
    _mix(types) {
      const u = Object.assign({}, types), move = (a, b, n) => { n = Math.min(n, (u[a] || 0) - 1); if (n > 0) { u[a] -= n; u[b] = (u[b] || 0) + n; } }, k = Math.random();
      if (!u.jspear) return u; if (k < .25) move('jspear', 'jarcher', 2); else if (k < .5 && u.jgun) move('jgun', 'jspear', 2); else if (k < .7 && u.jgun) move('jspear', 'jgun', 1); else if (k < .85 && u.jgun > 3) move('jgun', 'jcav', 2);
      return u;
    }
    reinforce(types, x, y, toX) {                  // toX 를 주면 그쪽으로 스스로 다가옵니다
      let i = 0; for (const k in types) for (let c = 0; c < types[k]; c++, i++) { const sea = D.units[k].dom === 'sea', e = this.add(k, 0, x + (i % (sea ? 2 : 4)) * (sea ? 2.8 : 1), y + Math.floor(i / (sea ? 2 : 4)) * (sea ? 2.8 : 1)); if (toX) this.go(e, toX + (i % 2) * 2.8, y - 2 + Math.floor(i / 2) * 3, true); }
      this.toast('지원군이 도착했습니다!'); this.hook('sound', 'horn'); this.ping(x, y, '#2c5c8a');
    }
    leave(e) { e.out = true; e.outT = 0; e.gone = 1.2; e.calm = true; }
    ping(x, y, c) { this.fx.push({ k: 'ping', x, y, t: 0, d: 1.6, c }); }

    /* ── 만들기 ── */
    add(type, team, x, y, o) {
      const h = D.heroes[type], d = h || D.units[type], sea = d.dom === 'sea';
      const p = this.nearFree(x, y, sea, !!d.big), diff = this.opt.diff;
      let hp = d.hp * (team ? [.72, 1.06, 1.33][diff] : 1 + this.opt.merit * .01);
      if (!team && sea && this.tech[0].hull) hp *= 1.2;
      const e = {
        id: UID++, type, d, team, sea, big: !!d.big, hero: h ? type : null, x: p[0], y: p[1], hp, max: hp, face: team ? -1 : 1, rad: sea ? (d.big ? 1.15 : .75) : (d.tag === 'cav' || type === 'hwacha' || type === 'mingcannon' || type === 'refugee' ? .48 : .36),
        cd: Math.random(), ord: 'idle', path: null, pi: 0, tgt: null, think: Math.random() * .4, mv: 0, atkT: 0, hurt: 0, buffs: [], stun: 0, home: [p[0], p[1]], carry: 0, ctype: 0, cds: d.skills ? d.skills.map((_, i) => team ? 4 + i * 7 : 0) : null, acd: 0, dash: 0, cast: null, ph: Math.random() * 6
      };
      if (o) Object.assign(e, o);
      this.ents.push(e); this.byId.set(e.id, e); return e;
    }
    bld(type, team, tx, ty, building) {
      const d = D.buildings[type], [w, h] = d.size;
      const e = { id: UID++, bld: true, type, d, team, tx, ty, w, h, x: tx + w / 2, y: ty + h / 2, hp: building ? d.hp * .1 : d.hp, max: d.hp, prog: building ? 0 : 1, q: [], rally: null, cd: 0, think: Math.random(), hurt: 0, rad: Math.max(w, h) / 2, workers: 0, buffs: [] };
      if (team) { e.max *= [.75, 1, 1.2][this.opt.diff]; e.hp = e.max; }
      this.ents.push(e); this.byId.set(e.id, e);
      if (!d.flat) for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) {
        const i = y * this.w + x, r = this.byId.get(this.block[i]); if (r && r.node) { r.amt = 0; r.gone = true; }
        this.block[i] = e.id;
      }
      return e;
    }
    canPlace(type, tx, ty) {
      const d = D.buildings[type], [w, h] = d.size; let shore = false;
      for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) {
        if (x < 1 || y < 1 || x >= this.w - 1 || y >= this.h - 1) return '지도 밖입니다';
        const i = y * this.w + x; if (this.map.t[i] !== LAND) return '이 땅에는 지을 수 없습니다';
        if (this.block[i]) return '다른 것이 있습니다'; if (!this.seen[i]) return '아직 살펴보지 않은 곳입니다';
      }
      for (const e of this.ents) if (e.bld && e.d.flat && !e.out && tx < e.tx + e.w && tx + w > e.tx && ty < e.ty + e.h && ty + h > e.ty) return '논이 있습니다';
      if (d.shore) { for (let y = ty - 3; y < ty + h + 3; y++) for (let x = tx - 3; x < tx + w + 3; x++) if (x >= 0 && y >= 0 && x < this.w && y < this.h && this.seaBig[y * this.w + x]) shore = true; if (!shore) return '바닷가에 지어야 합니다'; }
      return null;
    }
    popCap(team) { let c = 0; for (const e of this.ents) if (e.bld && !e.out && e.team === team && e.prog >= 1 && e.d.pop) c += e.d.pop; return Math.min(80, c); }
    pop(team) { let c = 0; for (const e of this.ents) if (!e.out && e.team === team) { if (!e.bld && !e.hero) c += e.d.pop || 0; else if (e.bld) for (const q of e.q) if (q.unit) c += D.units[q.unit].pop; } return c; }
    afford(team, c) { const r = this.rsc[team]; return r[0] >= c[0] && r[1] >= c[1] && r[2] >= c[2]; }
    pay(team, c, s) { for (let i = 0; i < 3; i++) this.rsc[team][i] -= c[i] * (s || 1); }
    lockOf(id, team) {                             // 아직 만들 수 없는 까닭
      const d = D.units[id] || D.buildings[id];
      if (d.need && !this.n(d.need, team)) return D.buildings[d.need].name + ' 필요';
      if (d.tech && !this.tech[team || 0][d.tech]) return '‘' + D.techs[d.tech].name + '’ 연구 필요';
      return null;
    }
    train(b, id) {
      const d = D.units[id], tm = b.team;
      if (b.prog < 1 || b.q.length >= 5) return tm ? null : '대기열이 가득 찼습니다';
      const l = this.lockOf(id, tm); if (l) return l;
      if (!this.afford(tm, d.cost)) return '자원이 모자랍니다';
      if (this.pop(tm) + d.pop > this.popCap(tm)) return '민가를 더 지어야 합니다';
      this.pay(tm, d.cost); b.q.push({ unit: id, t: 0, d: d.time }); return null;
    }
    research(b, id) {
      const d = D.techs[id]; if (this.tech[0][id]) return '이미 연구했습니다';
      if (this.ents.some(e => e.bld && !e.out && e.q.some(q => q.tech === id))) return '연구하고 있습니다';
      if (b.q.length >= 5) return '대기열이 가득 찼습니다';
      if (!this.afford(0, d.cost)) return '자원이 모자랍니다';
      this.pay(0, d.cost); b.q.push({ tech: id, t: 0, d: d.time }); return null;
    }
    cancel(b, i) { const q = b.q[i]; if (!q) return; this.pay(b.team, q.unit ? D.units[q.unit].cost : D.techs[q.tech].cost, -1); b.q.splice(i, 1); }

    /* ── 길 찾기(A*) ── */
    _astar() { const N = this.w * this.h; this.aG = new Float32Array(N); this.aP = new Int32Array(N); this.aS = new Int32Array(N); this.stamp = 0; this.heap = new Int32Array(N * 8); this.hk = new Float32Array(N * 8); }
    pass(i, sea, big) { return sea ? (big ? this.seaBig[i] : this.sea[i]) : (this.land[i] && !this.block[i]); }
    passXY(x, y, sea, big) { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < this.w && y < this.h && !!this.pass(y * this.w + x, sea, big); }
    nearFree(x, y, sea, big) {
      x = clamp(x, .5, this.w - .5); y = clamp(y, .5, this.h - .5);
      if (this.passXY(x, y, sea, big)) return [x, y];
      for (let r = 1; r < 22; r++) { let b = null, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const X = Math.floor(x) + i + .5, Y = Math.floor(y) + j + .5; if (this.passXY(X, Y, sea, big)) { const d = hyp(X - x, Y - y); if (d < bd) { bd = d; b = [X, Y]; } } } if (b) return b; }
      return [x, y];
    }
    path(sx, sy, tx, ty, sea, big) {
      const w = this.w, h = this.h; tx = clamp(tx, .5, w - .5); ty = clamp(ty, .5, h - .5);
      let s = (sy | 0) * w + (sx | 0); if (!this.pass(s, sea, big)) { const f = this.nearFree(sx, sy, sea, big); s = (f[1] | 0) * w + (f[0] | 0); }
      const goalOk = this.passXY(tx, ty, sea, big), gx = tx | 0, gy = ty | 0, g = gy * w + gx, st = ++this.stamp;
      const G = this.aG, P = this.aP, S = this.aS, H = this.heap, K = this.hk; let hn = 0;
      const push = (n, k) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = n; K[i] = k; };
      const pop = () => { const r = H[0], n = H[--hn], k = K[hn]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && K[c + 1] < K[c]) c++; if (K[c] >= k) break; H[i] = H[c]; K[i] = K[c]; i = c; } H[i] = n; K[i] = k; return r; };
      const est = n => { const dx = Math.abs(n % w - gx), dy = Math.abs((n / w | 0) - gy); return Math.max(dx, dy) + .414 * Math.min(dx, dy); };
      S[s] = st; G[s] = 0; P[s] = -1; push(s, est(s)); let best = s, bh = est(s), found = false, it = 0;
      while (hn && it++ < 5200) {
        const n = pop(); if (S[n] === -st) continue; S[n] = -st;
        if (n === g) { found = true; best = n; break; }
        const e = est(n); if (e < bh) { bh = e; best = n; }
        const x = n % w, y = n / w | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const m = Y * w + X; if (S[m] === -st || !this.pass(m, sea, big)) continue;
          if (dx && dy && (!this.pass(y * w + X, sea, big) || !this.pass(Y * w + x, sea, big))) continue;
          const c = G[n] + (dx && dy ? 1.414 : 1) * (this.map.t[m] === SWAMP ? 1.25 : 1);
          if (S[m] !== st || c < G[m]) { S[m] = st; G[m] = c; P[m] = n; push(m, c + est(m)); }
        }
      }
      const raw = []; for (let n = best; n !== -1; n = P[n]) raw.push([n % w + .5, (n / w | 0) + .5]); raw.reverse();
      if (found && goalOk) raw[raw.length - 1] = [tx, ty];
      const out = []; let a = [sx, sy], i = 0;                       // 곧게 갈 수 있으면 중간 점 생략
      while (i < raw.length) { let j = Math.min(raw.length - 1, i + 14); while (j > i && !this.line(a, raw[j], sea, big)) j--; out.push(raw[j]); a = raw[j]; i = j + 1; }
      out.ok = found; return out;
    }
    line(a, b, sea, big) { const L = hyp(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L * 4), ox = L ? -(b[1] - a[1]) / L * .3 : 0, oy = L ? (b[0] - a[0]) / L * .3 : 0; for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; if (!this.passXY(x + ox, y + oy, sea, big) || !this.passXY(x - ox, y - oy, sea, big)) return false; } return true; }

    /* ── 명령 ── */
    go(e, x, y, atk) { e.ord = atk ? 'amove' : 'move'; e.dst = [x, y]; e.tgt = null; e.job = null; e.path = null; e.want = [x, y]; e.home = [x, y]; e.stuck = 0; }
    order(list, kind, x, y, tgt) {                  // kind: smart | amove | move
      const us = list.filter(e => !e.bld && !e.out && e.team === 0 && !e.auto); if (!us.length) return;
      for (const e of us) { e.hold = false; if (e.dash > 0) this._calm(e); }
      if (kind === 'smart' && tgt) {
        for (const e of us) {
          if (tgt.node) { if ((e.d.work && tgt.kind !== 'fish') || (e.d.fish && tgt.kind === 'fish')) { this.clear(e); e.ord = 'gather'; e.job = tgt.id; e.ctype = tgt.kind === 'tree' ? 1 : tgt.kind === 'ore' ? 2 : 0; } else this.go(e, x, y); }
          else if (tgt.team === 1) { this.clear(e); e.ord = 'attack'; e.tgt = tgt; }
          else if (tgt.bld && e.d.work) {
            this.clear(e);
            if (tgt.prog < 1 || (tgt.hp < tgt.max && !tgt.d.farm)) { e.ord = 'build'; e.job = tgt.id; }
            else if (tgt.d.farm) { e.ord = 'gather'; e.job = tgt.id; e.ctype = 0; }
            else if (tgt.d.drop && e.carry) { e.ord = 'gather'; e.back = true; e.job = null; }
            else this.go(e, x, y);
          } else this.go(e, x, y);
        }
        return;
      }
      const sea = us.filter(e => e.sea), land = us.filter(e => !e.sea);
      for (const grp of [land, sea]) {
        if (!grp.length) continue; const gap = grp === sea ? 2.7 : 1.05, cols = Math.ceil(Math.sqrt(grp.length));
        const cx = grp.reduce((s, e) => s + e.x, 0) / grp.length, cy = grp.reduce((s, e) => s + e.y, 0) / grp.length;
        const ang = Math.atan2(y - cy, x - cx), ca = Math.cos(ang), sa = Math.sin(ang);
        grp.sort((a, b) => (a.d.r - b.d.r)).forEach((e, i) => {      // 근접 부대가 앞줄
          const row = Math.floor(i / cols), n = Math.min(cols, grp.length - row * cols), a = -row * gap, b = (i % cols - (n - 1) / 2) * gap;
          this.go(e, x + a * ca - b * sa, y + a * sa + b * ca, kind === 'amove');
        });
      }
    }
    clear(e) { e.ord = 'idle'; e.tgt = null; e.job = null; e.path = null; e.want = null; e.back = false; e.home = [e.x, e.y]; e.stuck = 0; }
    stop(list, hold) { for (const e of list) if (!e.bld) { this.clear(e); e.hold = !!hold; } }
    place(type, tx, ty, builders) {
      const err = this.canPlace(type, tx, ty) || this.lockOf(type, 0); if (err) return err;
      const d = D.buildings[type]; if (!this.afford(0, d.cost)) return '자원이 모자랍니다';
      this.pay(0, d.cost); const b = this.bld(type, 0, tx, ty, true);
      for (const e of builders) if (e.d.work && !e.out) { this.clear(e); e.ord = 'build'; e.job = b.id; }
      return null;
    }
    skill(e, i) {
      if (!e || e.out || e.cds[i] > 0) return false; const id = e.d.skills[i], s = D.skills[id]; const foes = [];
      for (const o of this.ents) { if (o.out) continue; const d = hyp(o.x - e.x, o.y - e.y); if (d > (s.rad || 0)) continue;
        if (s.kind === 'buff' && o.team === e.team && !o.bld && (!s.dom || (o.sea ? 'sea' : 'land') === s.dom)) { o.buffs = o.buffs.filter(b => b.id !== id); o.buffs.push({ id, t: s.dur, s }); }
        else if (s.kind === 'heal' && o.team === e.team && !o.bld) { o.hp = Math.min(o.max, o.hp + s.amt); this.fx.push({ k: 'heal', x: o.x, y: o.y, t: 0, d: 1 }); }
        else if (s.kind === 'stun' && o.team !== e.team && !o.bld) this.stagger(o, s.dur);
        else if (s.kind === 'volley' && o.team !== e.team) foes.push(o); }
      if (s.kind === 'volley') { if (!foes.length) { if (!e.team) this.toast('사거리 안에 적이 없습니다'); else e.cds[i] = 5; return false; } for (let k = 0; k < s.n; k++) { const o = foes[k % foes.length]; this.shoot(e, o, { dmg: s.dmg, area: s.area, proj: s.proj, delay: k * .09, spread: .5 }); } }
      if (s.kind === 'summon') for (let k = 0; k < s.n; k++) this.add(s.unit, e.team, e.x + 1 + k, e.y + 1);
      e.cds[i] = s.cd; if (!e.team) this.stats.skill[id] = (this.stats.skill[id] || 0) + 1;
      this.fx.push({ k: 'skill', x: e.x, y: e.y, t: 0, d: 1.5, r: s.rad || 3, txt: s.name, foe: e.team }); this.hook('sound', 'drum'); return true;
    }

    /* ── 부대 기술 ── 고른 부대 가운데 type 부대가 함께 씀. 쓴 부대 수를 돌려줌 */
    ability(list, type) {
      const id = D.units[type].ab, s = D.abils[id]; let n = 0, x = 0, y = 0;
      for (const e of list) if (e.type === type && !e.out && !e.team && !(e.acd > 0) && !(e.stun > 0) && this._abil(e, id, s)) { e.acd = s.cd; n++; x += e.x; y += e.y; }
      if (!n) return 0; this.stats.abil[id] = (this.stats.abil[id] || 0) + 1;
      this.fx.push({ k: 'skill', x: x / n, y: y / n, t: 0, d: 1.3, r: 1.6, txt: s.name, sm: true }); this.hook('sound', s.kind === 'charge' ? 'horn' : 'drum'); return n;
    }
    _abil(e, id, s) {
      const buff = () => { e.buffs = e.buffs.filter(b => b.id !== id); e.buffs.push({ id, t: s.dur, s }); };
      if (s.kind === 'buff') { buff(); return true; }
      if (s.kind === 'heal') { if (e.hp >= e.max) return false; e.hp = Math.min(e.max, e.hp + s.amt); this.fx.push({ k: 'heal', x: e.x, y: e.y, t: 0, d: 1 }); return true; }
      if (s.kind === 'burst') {
        const r = this.range(e), o = e.tgt && !e.tgt.out && this.edge(e, e.tgt) <= r ? e.tgt : this.near(e, r); if (!o) return false; const d = e.d, dmg = this._power(e) * (s.k || 1); e.face = o.x >= e.x ? 1 : -1; e.atkT = .28;
        for (let k = 0; k < s.n; k++) this.shoot(e, o, { dmg, area: d.area, proj: d.proj, delay: k * .1, spread: s.n > 2 ? .5 : .15 }); this.puff(e.x + e.face * (e.sea ? 1 : .5), e.y - .4, e.sea ? 1.1 : .5); this.hook('shot', d.proj, e); return true;
      }
      const o = e.tgt && !e.tgt.out && !e.tgt.bld && this.edge(e, e.tgt) <= s.reach ? e.tgt : this.near(e, s.reach); if (!o || o.bld) return false;
      this.clear(e); e.hold = false; e.ord = 'attack'; e.tgt = o; e.dash = s.dur; buff(); return true;
    }
    _power(e) { let v = this.mod(e, 'dmg', e.d.dmg); if (!e.team && (e.d.proj === 'shell' || e.d.proj === 'ball' || e.d.proj === 'rocket') && this.tech[0].chongtong) v *= 1.25; return v; }
    /* 돌격이 끝나면 보통 때로 */
    _calm(e) { e.dash = 0; const id = e.d.ab; e.buffs = e.buffs.filter(b => b.id !== id); }
    near(e, rad) { let b = null, bs = 1e9; for (const o of this.ents) { if (o.out || o.team === e.team || o.d.wall || !this.visible(o) || !this.canHit(e, o)) continue; const d = this.edge(e, o); if (d > rad) continue; const s = d + (o.bld ? 20 : 0); if (s < bs) { bs = s; b = o; } } return b; }
    _impact(e) {
      const s = D.abils[e.d.ab]; this._calm(e); const hit = [];
      for (const o of this.ents) if (!o.out && o.team !== e.team && !o.bld && o.sea === e.sea && this.edge(e, o) <= s.rad) hit.push(o);
      for (const o of hit) { this.hitDmg(e, o, s.n ? s.hit * .5 : s.hit); if (!o.out) this.stagger(o, s.stun); }
      if (s.n) { const L = this.ents.filter(o => !o.out && o.team !== e.team && this.edge(e, o) <= this.range(e) + 1); for (let k = 0; k < s.n && L.length; k++) this.shoot(e, L[k % L.length], { dmg: s.hit, area: .5, proj: 'shell', delay: k * .06, spread: .3 }); this.hook('shot', 'shell', e); }
      for (let i = 0; i < (e.sea ? 7 : 3); i++) this.puff(e.x + (Math.random() - .5) * 2, e.y + (Math.random() - .5), e.sea ? 1 : .4, 1); if (!e.sea) this.hook('shot', 'clash', e); this.clear(e);
    }
    /* 혼란. 기술을 준비하던 적 장수는 명령이 끊깁니다 */
    stagger(o, t) { o.stun = Math.max(o.stun, t * (o.d.boss ? .5 : 1)); if (o.cast) { o.cds[o.cast.i] = o.cast.s.cd * .5; o.cast = null; this.toast(o.d.name + '의 명령을 끊었습니다!'); this.hook('sound', 'done'); } }
    /* 이름 있는 적 장수의 판단 */
    _boss(e, dt, think) {
      if (!e.met && this.visible(e)) { e.met = true; if (e.d.line) this.say(e.d.face, e.d.name, e.d.line); }
      if (e.cast) { e.cast.t -= dt; if (e.cast.t <= 0) { const i = e.cast.i; e.cast = null; this.skill(e, i); } return true; }
      if (!think || e.guard && !e.tgt && !e.hurt) return false;
      for (let i = 0; i < e.cds.length; i++) if (e.cds[i] <= 0) {
        const s = D.skills[e.d.skills[i]], R = s.kind === 'volley' ? s.rad - .5 : 8; let ok = false;
        for (const o of this.ents) { if (o.out || o.bld || o.type === 'target') continue; const q = hyp(o.x - e.x, o.y - e.y); if (s.kind === 'heal' ? o.team === e.team && q < s.rad && o.hp < o.max * .6 : o.team !== e.team && q < R) { ok = true; break; } }
        if (ok) { e.cast = { i, t: s.cast, d: s.cast, s }; e.path = null; return true; }
      }
      return false;
    }

    /* ── 싸움 ── */
    mod(e, k, base) { let v = base; for (const b of e.buffs) if (b.s[k]) v *= b.s[k]; return v; }
    range(e) { let r = e.bld ? e.d.atk.r : e.d.r; if (r > 2) { for (const b of e.buffs) if (b.s.range) r += b.s.range; if (!e.team && this.tech[0].pyeonjeon && (e.type === 'archer' || e.type === 'tower')) r += 1; } return r; }
    edge(e, o) { return Math.max(0, hyp(e.x - o.x, e.y - o.y) - (o.bld ? Math.min(o.w, o.h) / 2 + (Math.abs(e.x - o.x) > Math.abs(e.y - o.y) ? (o.w - Math.min(o.w, o.h)) / 2 : (o.h - Math.min(o.w, o.h)) / 2) : o.rad * .7)); }
    canHit(e, o) { const r = this.range(e); return !(r < 2 && o.sea !== e.sea && !o.bld); }
    shoot(e, o, c) {
      const L = hyp(o.x - e.x, o.y - e.y), sp = c.proj === 'arrow' ? 13 : c.proj === 'ball' ? 20 : c.proj === 'rocket' ? 11 : 10;
      const j = c.spread || (c.proj === 'rocket' ? .7 : 0), tx = o.x + (Math.random() - .5) * j * 2, ty = o.y + (Math.random() - .5) * j * 2;
      this.shots.push({ x: e.x, y: e.y, sx: e.x, sy: e.y, tx, ty, o, t: -(c.delay || 0), d: Math.max(.12, L / sp), p: c.proj, dmg: c.dmg, area: c.area, team: e.team, src: e, up: e.bld ? 1.2 : e.sea ? .7 : .45 });
    }
    hitDmg(e, o, dmg) {
      if (o.out || !dmg) return; const vs = e && e.d.vs;
      if (vs) { if (vs.cav && o.d.tag === 'cav') dmg *= vs.cav; if (vs.ranged && !o.bld && o.d.r > 2 && !o.sea) dmg *= vs.ranged; if (vs.bld && o.bld) dmg *= vs.bld; }
      if (o.bld && e && !e.bld) { const p = e.d.proj; dmg *= p === 'arrow' ? .3 : p === 'ball' ? .5 : p === 'rocket' ? .7 : p === 'shell' ? 1.1 : .75; }
      if (o.d.armor) dmg = Math.max(1, dmg - o.d.armor);
      if (!o.team && !o.bld && !o.sea && this.tech[0].armor) dmg = Math.max(1, dmg - 2);
      for (const b of o.buffs) if (b.s.def) dmg *= b.s.def;
      if (o.team && !o.sea && !o.bld && this.map.at(o.x, o.y) === SWAMP) dmg *= 1.45;
      if (e && e.team) dmg *= [.65, 1, 1.25][this.opt.diff];
      if (o.bld && o.prog < 1) dmg *= 1.5;
      o.hp -= dmg; o.hurt = 4; o.by = e;
      if (o.team === 0) this.hook('hit', o);
      if (o.hp <= 0) this.rout(o, e);
      else if (!o.bld && !o.tgt && o.ord === 'idle' && e && !e.out && !o.d.work && o.d.dmg && !o.hold) o.tgt = this.canHit(o, e) ? e : null;
    }
    rout(o, by) {                                  // 쓰러지지 않고 백기를 들고 물러납니다
      if (o.out) return; o.out = true; o.outT = 0; o.hp = 0; this.sel = this.sel.filter(s => s !== o);
      if (o.bld) {
        o.gone = 1.6; this.free(o); if (o.team && o.d.loot && by) { this.gain(o.d.loot); this.toast('왜군이 빼앗아 간 군량을 되찾았습니다!'); }
        if (!o.team) { this.stats.bldLost++; this.toast(o.d.name + ' 건물이 무너졌습니다'); } this.hook('sound', 'crumble');
        for (let i = 0; i < 9; i++) this.puff(o.x + (Math.random() - .5) * o.w, o.y + (Math.random() - .5) * o.h, 1.3, .9);
        return;
      }
      o.gone = o.sea ? 4 : 2.6; const s = by ? by : { x: o.x - o.face, y: o.y }, L = hyp(o.x - s.x, o.y - s.y) || 1; o.fl = [(o.x - s.x) / L, (o.y - s.y) / L]; if (o.fl[0]) o.face = o.fl[0] > 0 ? 1 : -1;
      this.stats.routed[o.type] = (this.stats.routed[o.type] || 0) + 1;
      if (o.team) { this.vars.kill++; if (o.d.named) { this.toast(o.d.name + ' 부대가 물러납니다! 적의 기세가 꺾였습니다.'); this.hook('sound', 'horn'); for (const q of this.ents) if (!q.out && !q.bld && q.team && hyp(q.x - o.x, q.y - o.y) < 8) this.stagger(q, 3); } } else {
        if (o.onRout) o.onRout(o);
        if (o.vital) this.vars.vitalLost = true;
        if (o.hero) { this.stats.heroLost++; const hq = this.ents.find(b => b.bld && !b.out && !b.team && b.d.drop && b.type === 'hq'); this.toast(o.d.name + (hq ? ' 장수가 본영으로 물러나 쉽니다 (40초)' : ' 물러났습니다')); if (hq) this.after(40, () => { if (!hq.out) { const n = this.add(o.type, 0, hq.x, hq.y + 3); n.vital = o.vital; this.toast(o.d.name + ' 장수가 돌아왔습니다!'); this.hook('sel'); } }); }
        else if (!o.d.civ) this.stats.lost++;
      }
      this.hook('sel');
    }
    free(b) { if (b.d.flat) return; for (let y = b.ty; y < b.ty + b.h; y++) for (let x = b.tx; x < b.tx + b.w; x++) if (this.block[y * this.w + x] === b.id) this.block[y * this.w + x] = 0; }
    /* 일하는 박자: 연장을 들었다가 내려찍는 순간(절반)에 소리와 조각이 함께 나옴 */
    swing(e, kind, dt, x, y, o) {
      const P = SWING[kind]; if (e.wk !== kind) { e.wk = kind; e.wt = (e.ph % 1) * P * .45; } e.work = 1; e.wx = x; e.wy = y;
      const a = Math.floor(e.wt / P + .5); e.wt += dt; if (Math.floor(e.wt / P + .5) === a) return;
      if (o && o.kind === 'tree') o.sh = 1;
      const col = { chop: '#c79a5b', build: '#b98d55', farm: '#7a5b3a', mine: '#5d6168' }[kind], n = kind === 'build' ? 2 : 4;
      for (let i = 0; i < n && this.fx.length < 260; i++) this.fx.push({ k: 'chip', x, y, t: 0, d: .45 + Math.random() * .2, vx: -e.face * (.3 + Math.random() * 1.1), vy: -1.6 - Math.random() * 1.2, c: kind === 'mine' && i < 2 ? '#e8a93a' : col, r: Math.random() * 6 });
      if (kind === 'farm' || kind === 'mine') this.puff(x, y, .16, .4);
      if (!e.team) this.hook('work', kind, e);
    }
    puff(x, y, s, d) { if (this.fx.length < 260) this.fx.push({ k: 'puff', x, y, t: 0, d: d || .7, s: s || .5, vx: (Math.random() - .5) * .5, vy: -.3 - Math.random() * .3, r: Math.random() * 6 }); }
    find(e, rad, bldOk) {
      let b = null, bs = 1e9; const eye = !e.team;
      for (const o of this.ents) {
        if (o.out || o.team === e.team || o.type === 'target' && e.ord !== 'attack' || !this.canHit(e, o)) continue;
        if (o.bld && (!bldOk || (o.d.wall && bldOk !== 2))) continue;
        const d = this.edge(e, o); if (d > rad) continue;
        if (eye && !this.vis[(o.y | 0) * this.w + (o.x | 0)]) continue;
        let s = d + (o.bld ? (o.d.atk ? 2 : 6) : 0) + (o.d.work ? 2 : 0) + (o.d.civ ? 1 : 0); if (s < bs) { bs = s; b = o; }
      }
      return b;
    }

    /* ── 한 걸음 진행 ── */
    update(dt) {
      if (this.over) return; this.t += dt; this.pathQ = 14;
      for (let i = this.timers.length - 1; i >= 0; i--) if (this.t >= this.timers[i].t) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
      for (let i = this.whens.length - 1; i >= 0; i--) if (this.whens[i].test()) { const f = this.whens[i].fn; this.whens.splice(i, 1); f(); }
      if (this.tick) this.tick(dt);
      this._grid();
      for (const e of this.ents.slice()) e.bld ? this._bld(e, dt) : this._unit(e, dt);
      this._shots(dt);
      for (const f of this.fx) f.t += dt; this.fx = this.fx.filter(f => f.t < f.d);
      if (this.ents.some(e => e.out && e.outT > e.gone)) this.ents = this.ents.filter(e => { if (e.out && e.outT > e.gone) { this.byId.delete(e.id); return false; } return true; });
      if (this.nodes.some(n => n.amt <= 0)) this.nodes = this.nodes.filter(n => { if (n.amt > 0) return true; const i = (n.y | 0) * this.w + (n.x | 0); if (this.block[i] === n.id) this.block[i] = 0; this.byId.delete(n.id); return false; });
      this.visT -= dt; if (this.visT <= 0) { this.visT = .25; this._fog(); this._spots(); this._goals(); }
      if (this.ai) this._ai(dt);
    }
    _grid() { const c = this.cell = new Map(); for (const e of this.ents) if (!e.bld && !e.out) { const k = (e.x >> 1) + (e.y >> 1) * 200; const a = c.get(k); a ? a.push(e) : c.set(k, [e]); } }
    _unit(e, dt) {
      e.work = 0;
      if (e.out) { e.outT += dt; if (e.fl) { const s = e.sea ? .8 : 2.4; const nx = e.x + e.fl[0] * s * dt, ny = e.y + e.fl[1] * s * dt; if (e.sea ? this.map.at(nx, ny) === WATER : true) { e.x = clamp(nx, 0, this.w); e.y = clamp(ny, 0, this.h); } e.mv = 1; } return; }
      const d = e.d; e.cd -= dt; if (e.acd > 0) e.acd -= dt; e.atkT = Math.max(0, e.atkT - dt); e.hurt = Math.max(0, e.hurt - dt); e.mv = 0;
      if (e.cds) for (let i = 0; i < e.cds.length; i++) e.cds[i] = Math.max(0, e.cds[i] - dt);
      if (e.buffs.length) { for (const b of e.buffs) b.t -= dt; e.buffs = e.buffs.filter(b => b.t > 0); }
      const rg = d.regen || (e.hero && e.hurt <= 0 ? 4 : 0); if (rg && e.hp < e.max) e.hp = Math.min(e.max, e.hp + rg * dt);
      if (this.current && e.sea) this._drift(e, dt);
      if (e.stun > 0) { e.stun -= dt; return; }
      e.think -= dt; const think = e.think <= 0; if (think) e.think = .3 + Math.random() * .15;
      if (d.named && this._boss(e, dt, think)) { this._sep(e, dt); return; }
      if (e.dash > 0) { e.dash -= dt; const o = e.tgt; if (!o || o.out || e.dash <= 0) { this._calm(e); this.clear(e); } else if (this.edge(e, o) <= (e.sea ? 2.1 : 1.3)) { this._impact(e); return; } else if (Math.random() < dt * 9) this.puff(e.x - e.face * (e.sea ? 1.2 : .5), e.y, e.sea ? .6 : .3, .6); }
      if (d.heal) return this._medic(e, dt, think);
      if (e.ord === 'gather') return this._gather(e, dt);
      if (e.ord === 'build') return this._build(e, dt);

      if (e.tgt && (e.tgt.out || !this.byId.has(e.tgt.id))) { e.tgt = null; e.path = null; if (e.ord === 'attack') this.clear(e); }
      const rng = this.range(e), auto = d.dmg > 0 && !d.work;
      if (think && auto && !e.tgt && (e.ord === 'idle' || e.ord === 'amove')) {
        const rad = e.hold ? rng : e.guard ? Math.max(5.5, rng) : !e.team && e.ord === 'idle' && rng < 2 ? 5.5 : Math.max(d.sight - .5, rng);   // 근접 부대는 멀리 쫓아가지 않음
        const o = this.find(e, rad, e.ord === 'amove' || e.team ? 1 : e.d.r > 2 ? 1 : 0);
        if (o) { e.tgt = o; e.path = null; }
      }
      if (think && e.tgt && e.ord !== 'attack' && !e.tgt.bld === false && auto) { const o = this.find(e, rng + 1); if (o) { e.tgt = o; e.path = null; } }
      if (e.tgt) {
        const o = e.tgt, dist = this.edge(e, o);
        if (dist <= rng && this.canHit(e, o) && !(e.dash > 0)) {
          e.path = null; e.face = o.x >= e.x ? 1 : -1;
          if (e.cd <= 0) {
            const dmg = this._power(e);
            e.cd = d.cd * (.92 + Math.random() * .16) / (e.drum || 1) / this.mod(e, 'rate', 1); e.atkT = .28;
            if (d.proj) {
              const n = d.proj === 'rocket' ? 5 : d.proj === 'shell' && e.sea ? 2 : 1;
              for (let k = 0; k < n; k++) this.shoot(e, o, { dmg: n > 1 && d.proj === 'shell' ? dmg / n : dmg, area: d.area, proj: d.proj, delay: k * .12, spread: n > 1 ? .45 : 0 });
              if (d.proj !== 'arrow') { this.puff(e.x + e.face * (e.sea ? 1 : .5), e.y - .4, e.sea ? .8 : .45); }
              this.hook('shot', d.proj, e);
            } else { this.hitDmg(e, o, dmg); this.puff(o.x - e.face * .2, o.y - .5, .22, .35); this.hook('shot', 'clash', e); }
          }
          this._sep(e, dt); return;
        }
        if (e.hold) { e.tgt = null; return; }
        if (e.ord !== 'attack') { const lx = e.home[0], ly = e.home[1], lim = e.team ? 13 : 8; if (e.ord === 'idle' && hyp(e.x - lx, e.y - ly) > lim) { e.tgt = null; this.go(e, lx, ly); return; } if (dist > d.sight + 3.5) { e.tgt = null; e.path = null; return; } }
        if (!e.path || (think && hyp(o.x - e.pt[0], o.y - e.pt[1]) > 1.2)) {
          if (this.pathQ-- > 0) {
            const near = o.bld ? this.nearFree(o.x + (e.x > o.x ? 1 : -1) * (o.w / 2 + .3), o.y + (Math.abs(e.y - o.y) > o.h / 2 ? (e.y > o.y ? 1 : -1) * (o.h / 2 + .3) : 0), e.sea, e.big) : [o.x, o.y];
            e.path = this.path(e.x, e.y, near[0], near[1], e.sea, e.big); e.pi = 0; e.pt = [o.x, o.y];
            if (!e.path.ok && !o.bld) {                  // 길이 막혔으면 가까운 성벽이나 건물부터
              const end = e.path[e.path.length - 1] || [e.x, e.y];
              if (hyp(end[0] - o.x, end[1] - o.y) > rng + .8) { const b = this.find(e, d.sight, 2); if (b && b.bld) { e.tgt = b; e.path = null; } else if (e.ord !== 'attack') { e.tgt = null; e.path = null; } return; }
            }
          }
        }
        if (e.path) { if (this._walk(e, dt)) e.path = null; }
        return;
      }
      if (e.ord === 'move' || e.ord === 'amove') {
        if (!e.path) { if (this.pathQ-- <= 0) return; e.path = this.path(e.x, e.y, e.dst[0], e.dst[1], e.sea, e.big); e.pi = 0; }
        if (this._walk(e, dt)) {
          const ok = e.path && e.path.ok, far = hyp(e.x - e.dst[0], e.y - e.dst[1]); e.path = null;
          if (!ok && e.ord === 'amove' && far > 2) { const b = this.find(e, 5, 2); if (b) { e.tgt = b; return; } }
          e.ord = 'idle'; e.home = [e.x, e.y]; if (e.arrive) { const f = e.arrive; if (far < 3) f(e); else this.go(e, e.dst[0], e.dst[1]); }
        }
        return;
      }
      // 쉬는 중
      if (e.team && e.raid && think && !e.guard) {      // 공격 부대는 다음 목표로
        let b = null, bd = 1e9; for (const o of this.ents) if (!o.out && o.team === 0 && (e.sea ? o.sea || o.d.shore : !o.sea) && !(o.d.wall)) { const q = hyp(o.x - e.x, o.y - e.y); if (q < bd) { bd = q; b = o; } }
        if (b) this.go(e, b.x, b.y, true);
      }
      this._sep(e, dt);
    }
    _speed(e) { let s = this.mod(e, 'spd', e.d.sp); if (!e.sea) { const t = this.map.at(e.x, e.y); if (t === SWAMP) s *= e.team ? .4 : .85; else if (t === FORD) s *= .75; } return s; }
    _walk(e, dt) {                                 // 다 왔으면 true
      const p = e.path; if (!p || e.pi >= p.length) return true; const [tx, ty] = p[e.pi], dx = tx - e.x, dy = ty - e.y, L = hyp(dx, dy), last = e.pi === p.length - 1;
      if (L < (last ? .15 : e.sea ? .6 : .35)) { e.pi++; return e.pi >= p.length; }
      const s = Math.min(this._speed(e) * dt, L), [px, py] = this._push(e); let vx = dx / L * s + px * dt, vy = dy / L * s + py * dt;
      e.mv = 1; if (Math.abs(dx) > .15) e.face = dx > 0 ? 1 : -1;
      const ox = e.x, oy = e.y; this._try(e, vx, vy);
      const mvd = hyp(e.x - ox, e.y - oy); if (mvd < s * .35) { e.stuck = (e.stuck || 0) + dt; if (last && L < (e.sea ? 3 : 1.6) && e.stuck > .5) return true; if (e.stuck > 1.2) { e.stuck = 0; e.path = null; e.sk = (e.sk || 0) + 1; if (e.sk > 5) { e.sk = 0; return true; } return false; } } else { e.stuck = 0; if (mvd > s * .8) e.sk = 0; }
      return false;
    }
    _push(e) {
      let px = 0, py = 0; const cx = e.x >> 1, cy = e.y >> 1;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = this.cell.get(cx + i + (cy + j) * 200); if (a) for (const o of a) if (o !== e && o.sea === e.sea) { const dx = e.x - o.x, dy = e.y - o.y, m = e.rad + o.rad, L = hyp(dx, dy); if (L < m) { const f = (m - L) / m * (e.sea ? 2.2 : 3.2) * (o.mv ? .7 : 1); if (L > .01) { px += dx / L * f; py += dy / L * f; } else { px += Math.cos(e.id) * f; py += Math.sin(e.id) * f; } } } }
      return [px, py];
    }
    _sep(e, dt) { if (e.hold && !e.sea) return; const [px, py] = this._push(e); if (Math.abs(px) + Math.abs(py) > .25) this._try(e, px * dt * .8, py * dt * .8); }
    _try(e, vx, vy) {
      const ok = (x, y) => this.passXY(x, y, e.sea, e.big), stuckIn = !ok(e.x, e.y);
      if (stuckIn) { const f = this.nearFree(e.x, e.y, e.sea, e.big), L = hyp(f[0] - e.x, f[1] - e.y) || 1, s = Math.max(.05, hyp(vx, vy)); e.x += (f[0] - e.x) / L * Math.min(s, L); e.y += (f[1] - e.y) / L * Math.min(s, L); return; }
      if (ok(e.x + vx, e.y + vy)) { e.x += vx; e.y += vy; } else if (ok(e.x + vx, e.y)) e.x += vx; else if (ok(e.x, e.y + vy)) e.y += vy;
    }
    _drift(e, dt) { const c = this.current; if (e.x < c.x0 || e.x > c.x1) return; const k = c.dir * c.pow * dt, ag = e.mv ? 1 : .55; if (this.passXY(e.x + k, e.y, true, e.big)) e.x += k * ag; }
    _medic(e, dt, think) {
      if (think) { let b = null, bs = .97; for (const o of this.ents) if (!o.out && !o.bld && !o.sea && o.team === e.team && o !== e && o.hp / o.max < bs && hyp(o.x - e.x, o.y - e.y) < 8) { bs = o.hp / o.max; b = o; } e.pat = b; }
      const o = e.pat; if (e.ord === 'move' || e.ord === 'amove') { if (!e.path) { e.path = this.path(e.x, e.y, e.dst[0], e.dst[1], false); e.pi = 0; } if (this._walk(e, dt)) this.clear(e); }
      if (o && !o.out && o.hp < o.max) { const L = hyp(o.x - e.x, o.y - e.y); if (L < e.d.r) { o.hp = Math.min(o.max, o.hp + e.d.heal * dt); if (Math.random() < dt * 2) this.fx.push({ k: 'heal', x: o.x, y: o.y, t: 0, d: .8 }); } else if (e.ord === 'idle' && !e.hold) { if (!e.path || think) { e.path = this.path(e.x, e.y, o.x, o.y, false); e.pi = 0; } this._walk(e, dt); } }
    }
    /* ── 일하기 ── */
    _to(e, x, y, reach, dt) { if (hyp(x - e.x, y - e.y) <= reach) { e.path = null; return true; } if (!e.path || !e.pt || hyp(e.pt[0] - x, e.pt[1] - y) > .1) { if (this.pathQ-- <= 0) return false; const f = this.passXY(x, y, e.sea, e.big) ? [x, y] : this._side(e, x, y); e.path = this.path(e.x, e.y, f[0], f[1], e.sea, e.big); e.pi = 0; e.pt = [x, y]; } if (this._walk(e, dt)) { e.path = null; e.tries = (e.tries || 0) + 1; return hyp(x - e.x, y - e.y) <= reach + 1.2 || e.tries > 4; } return false; }
    _side(e, x, y) { let b = null, bd = 1e9; for (let r = 1; r < 5 && !b; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = (x | 0) + i + .5, Y = (y | 0) + j + .5; if (this.passXY(X, Y, e.sea, e.big)) { const q = hyp(X - e.x, Y - e.y) + hyp(X - x, Y - y) * 1.5; if (q < bd) { bd = q; b = [X, Y]; } } } return b || [x, y]; }
    _gather(e, dt) {
      const cap = e.d.fish ? 20 : 10;
      if (e.back || e.carry >= cap) {
        let b = null, bd = 1e9; for (const o of this.ents) if (o.bld && !o.out && o.team === e.team && o.prog >= 1 && (e.sea ? o.d.shore || o.d.drop : o.d.drop)) { const q = this.edge(e, o); if (q < bd) { bd = q; b = o; } }
        if (!b) { this._sep(e, dt); return; }
        if (bd < (e.sea ? 3.5 : 1.1) || this._to(e, b.x, b.y, .1, dt)) { this.rsc[e.team][e.ctype] += e.carry; if (!e.team) this.stats.gath[e.ctype] += e.carry; e.carry = 0; e.back = false; e.path = null; e.tries = 0; if (!e.job) this.clear(e); }
        return;
      }
      let o = this.byId.get(e.job);
      if (!o || o.out || (o.node && o.amt <= 0)) { o = this._next(e); if (!o) { if (e.carry) { e.back = true; e.job = null; } else this.clear(e); return; } e.job = o.id; e.path = null; e.tries = 0; }
      if (o.bld && o.prog < 1) { e.ord = 'build'; return; }
      if (o.bld) { // 논
        if (e.slot == null || e.slotOf !== o.id) { const used = this.ents.filter(u => u !== e && u.ord === 'gather' && u.job === o.id && u.slotOf === o.id).map(u => u.slot); const s = [0, 1, 2].find(k => !used.includes(k)); if (s == null) { const n = this._next(e, o.id); if (n) { e.job = n.id; } else this.clear(e); return; } e.slot = s; e.slotOf = o.id; }
        if (this._to(e, o.tx + .6 + e.slot * .9, o.ty + .9 + (e.slot % 2) * .4, .3, dt)) { this.swing(e, 'farm', dt, e.x + e.face * .55, e.y - .02); e.carry += dt * .82 * (this.tech[e.team].dunjeon ? 1.4 : 1); e.ctype = 0; }
        return;
      }
      const reach = o.kind === 'fish' ? 1.6 : 1.45;
      if (this._to(e, o.x, o.y, reach, dt)) { const k = Math.min(o.amt, dt * (o.kind === 'fish' ? 1.7 : o.kind === 'ore' ? .85 : 1.1)); o.amt -= k; e.carry += k; if (Math.abs(o.x - e.x) > .1) e.face = o.x > e.x ? 1 : -1; if (e.sea) e.work = 1; else this.swing(e, o.kind === 'tree' ? 'chop' : 'mine', dt, o.x - e.face * .12, o.y + (o.kind === 'tree' ? -.1 : .1), o); e.ctype = o.kind === 'tree' ? 1 : o.kind === 'ore' ? 2 : 0; }
    }
    _next(e, not) {
      let b = null, bd = e.d.fish ? 18 : 14;
      if (!e.d.fish && e.ctype === 0) { for (const o of this.ents) if (o.bld && !o.out && o.d.farm && o.team === e.team && o.prog >= 1 && o.id !== not) { const n = this.ents.filter(u => u !== e && !u.out && u.ord === 'gather' && u.job === o.id).length; const q = hyp(o.x - e.x, o.y - e.y); if (n < 3 && q < bd) { bd = q; b = o; } } return b; }
      const kind = e.d.fish ? 'fish' : e.ctype === 2 ? 'ore' : 'tree'; for (const o of this.nodes) if (o.kind === kind && o.amt > 0) { const q = hyp(o.x - e.x, o.y - e.y); if (q < bd) { bd = q; b = o; } } return b;
    }
    _build(e, dt) {
      const o = this.byId.get(e.job); if (!o || o.out) { this.clear(e); return; }
      if (o.prog >= 1 && o.hp >= o.max) { this._after(e, o); return; }
      const near = o.d.flat ? hyp(o.x - e.x, o.y - e.y) < 1.8 : this.edge(e, o) < 1.2;
      if (near || this._to(e, o.x, o.y, .1, dt)) {
        e.path = null; e.face = o.x > e.x ? 1 : -1; this.swing(e, 'build', dt, e.x + e.face * .55, e.y - .5);
        if (o.prog < 1) { const k = dt / o.d.time / (1 + .35 * Math.max(0, o.workers - 1)) * 1.0; o.nw = (o.nw || 0) + 1; o.prog += k; o.hp = Math.min(o.max, o.hp + o.max * .9 * k); if (o.prog >= 1) { o.prog = 1; this.hook('built', o); this.hook('sound', 'done'); } }
        else if (this.rsc[0][1] > 1) { o.hp = Math.min(o.max, o.hp + 22 * dt); this.rsc[0][1] -= dt * .5; }
      }
    }
    _after(e, o) {                                  // 다 지은 뒤 알맞은 일을 이어서
      const nb = this.ents.find(b => b.bld && !b.out && b.team === e.team && b.prog < 1 && hyp(b.x - e.x, b.y - e.y) < 9); this.clear(e);
      if (nb) { e.ord = 'build'; e.job = nb.id; return; }
      if (o.d.farm) { e.ord = 'gather'; e.job = o.id; e.ctype = 0; }
      else if (o.type === 'granary') { let b = null, bd = 6; for (const n of this.nodes) if (n.kind !== 'fish') { const q = hyp(n.x - e.x, n.y - e.y); if (q < bd) { bd = q; b = n; } } if (b) { e.ord = 'gather'; e.job = b.id; e.ctype = b.kind === 'ore' ? 2 : 1; } }
    }
    _bld(b, dt) {
      if (b.out) { b.outT += dt; return; } b.workers = b.nw || 0; b.nw = 0; b.hurt = Math.max(0, b.hurt - dt); if (b.prog < 1) {
        b.idle = b.workers || b.team ? 0 : (b.idle || 0) + dt;                 // 짓다 만 건물은 가까운 백성이 이어서 짓기
        if (b.idle > 10) { b.idle = 0; if (!this.ents.some(e => !e.out && e.ord === 'build' && e.job === b.id)) { let n = null, nd = 1e9; for (const e of this.ents) if (!e.team && !e.out && e.d.work && (e.ord === 'idle' || e.ord === 'gather')) { const q = hyp(e.x - b.x, e.y - b.y); if (q < nd) { nd = q; n = e; } } if (n) { this.clear(n); n.ord = 'build'; n.job = b.id; } } }
        return;
      } const d = b.d;
      if (b.q.length) {
        const q = b.q[0]; q.t += dt;
        if (q.t >= q.d) {
          b.q.shift();
          if (q.unit) { const u = this.spawn(b, q.unit); if (b.rally) { const r = b.rally, o = r.id && this.byId.get(r.id); if (o && (u.d.work || u.d.fish)) this.order([u], 'smart', r.x, r.y, o); else this.go(u, r.x, r.y); } if (!b.team) { this.stats.made++; this.hook('trained', u); } }
          else { this.tech[0][q.tech] = true; if (q.tech === 'hull') for (const e of this.ents) if (e.sea && !e.team && !e.bld) { e.max *= 1.2; e.hp *= 1.2; } this.hook('tech', q.tech); }
          this.hook('sel');
        }
      }
      b.think -= dt; if (b.think <= 0) {
        b.think = .5;
        if (d.healR || d.healSea) for (const o of this.ents) if (!o.bld && !o.out && o.team === b.team && o.hp < o.max && (d.healSea ? o.sea : !o.sea) && hyp(o.x - b.x, o.y - b.y) < (d.healR || d.healSea) + 1.5) o.hp = Math.min(o.max, o.hp + (d.healSea ? 6 : 2));
        if (d.aura) for (const o of this.ents) if (!o.bld && !o.out && o.team === b.team && hyp(o.x - b.x, o.y - b.y) < d.aura.rad) { o.drum = d.aura.rate; o.drumT = this.t; }
      }
      if (d.atk) { b.cd -= dt; if (b.cd <= 0) { const o = this.find(b, this.range(b)); if (o) { let dm = d.atk.dmg; if (!b.team && b.type === 'cannon' && this.tech[0].chongtong) dm *= 1.25; this.shoot(b, o, { dmg: dm, area: d.atk.area, proj: d.atk.proj }); b.cd = d.atk.cd; if (b.type === 'cannon') this.puff(b.x + .8, b.y - .6, .6); this.hook('shot', d.atk.proj, b); } else b.cd = .3; } }
    }
    spawn(b, id) { const d = D.units[id], sea = d.dom === 'sea'; let x = b.x + (b.team ? -.5 : .5), y = b.y + b.h / 2 + .6; if (sea) { const f = this.nearFree(b.x, b.y, true, true); x = f[0]; y = f[1]; } return this.add(id, b.team, x + Math.random() * .4, y); }
    _shots(dt) {
      for (const s of this.shots) {
        s.t += dt; if (s.t < 0) { if (s.src && !s.src.out) { s.sx = s.src.x; s.sy = s.src.y; } continue; }
        if (!s.area && s.o && !s.o.out) { s.tx = s.o.x; s.ty = s.o.y; }
        if (s.t >= s.d) {
          s.end = true;
          if (s.area) { for (const o of this.ents) if (!o.out && o.team !== s.team) { const q = Math.max(0, this.edge({ x: s.tx, y: s.ty }, o)); if (q < s.area) this.hitDmg(s.src, o, s.dmg * (q < s.area * .5 ? 1 : .6)); } }
          else if (s.o) this.hitDmg(s.src, s.o, s.dmg);
          const wat = this.map.at(s.tx, s.ty) === WATER; if (s.p !== 'arrow') { if (wat) this.fx.push({ k: 'splash', x: s.tx, y: s.ty, t: 0, d: .7 }); this.puff(s.tx, s.ty - .2, s.p === 'shell' ? .8 : .4, .6); if (s.p === 'shell') this.puff(s.tx + .3, s.ty - .3, .6, .8); }
        }
      }
      this.shots = this.shots.filter(s => !s.end);
    }
    _spots() { for (const s of this.spots) if (!s.done && this.ents.some(e => !e.out && !e.bld && !e.team && s.test(e) && hyp(e.x - s.x, e.y - s.y) < 1.9)) { s.done = true; this.ping(s.x, s.y, '#c08a2b'); s.fn(); } }
    _openStage() { for (const o of this.goals) if (o.g.stage === this.goalStage && !o.shown) { o.shown = true; if (o.g.open) o.g.open(this); } this.hook('goals'); }
    _goals() {
      const f = this.def.fail(this); if (f) return this.end(false, f);
      let all = true, ch = false; for (const o of this.goals) { if (o.g.stage > this.goalStage) { all = false; continue; } if (!o.done) { const c = Math.min(o.g.max, o.g.cur(this)); if (c !== o.cur) { o.cur = c; ch = true; } if (c >= o.g.max) { o.done = true; ch = true; if (o.g.done) o.g.done(this); if (!o.g.opt) this.hook('sound', 'done'); } else if (!o.g.opt) all = false; } }
      const st = this.goals.filter(o => o.g.stage === this.goalStage && !o.g.opt); if (st.length && st.every(o => o.done) && this.goals.some(o => o.g.stage > this.goalStage)) { this.goalStage++; this._openStage(); }
      if (ch) this.hook('goals'); if (all) this.end(true);
    }
    end(win, why) { if (this.over) return; this.over = { win, why }; this.hook('end', win, why); }
    _ai(dt) {                                      // 왜군 본진의 간단한 판단
      const a = this.ai, k = [.6, 1, 1.35][this.opt.diff]; if (a.nx == null) { a.nx = a.first; a.n = 0; a.pool = 0; if (a.navy) { a.navy.nx = a.navy.first; a.navy.n = 0; } }
      const camps = this.ents.filter(e => e.bld && !e.out && e.team === 1 && e.type === 'jcamp'), dock = this.ents.find(e => e.bld && !e.out && e.type === 'jdock');
      const go = (b, types, n, tx, ty) => { for (let i = 0; i < n; i++) { const e = this.spawn(b, types[i % types.length]); e.raid = [tx, ty]; this.go(e, tx, ty, true); } this.hook('alarm', b.x, b.y); };
      const eye = this.n('beacon') > 0, lead = eye ? 18 : this.opt.diff === 2 ? 6 : 10, tell = (o, L, label, types, n) => { const u = {}; for (const c of L) for (let i = 0; i < Math.ceil(n / L.length); i++) { const k = types[i % types.length]; u[k] = (u[k] || 0) + 1; } this.warns.push(o.w = { at: o.nx, show: o.nx - lead, spots: L.map(c => [c.x, c.y]), label, units: eye ? u : null }); };
      const drop = o => { this.warns = this.warns.filter(w => w !== o.w); o.w = null; };
      /* 공격할 때마다 부대 구성과 노리는 곳이 달라짐. 처음 두 번은 정해진 대로 */
      const cnt = () => Math.round(Math.min(a.max, a.size + (a.n + 1) * a.grow) * k);
      if (camps.length && !a.w && this.t > a.nx - lead) {
        const S = [a.types, ['jspear', 'jspear', 'jgun', 'jarcher'], ['jgun', 'jspear', 'jgun', 'jarcher'], ['jcav', 'jspear', 'jgun', 'jspear']]; a.mix = a.n < 2 ? a.types : S[Math.random() * S.length | 0];
        const B = this.ents.filter(b => b.bld && !b.out && !b.team && b.prog >= 1 && !b.d.wall && !b.d.shore), b = a.n < 2 || Math.random() < .5 ? null : B[Math.random() * B.length | 0]; a.to = b ? [b.x, b.y + b.h / 2 + .6] : [a.tx, a.ty]; tell(a, camps, '왜군 막사', a.mix, cnt());
      }
      if (this.t > a.nx) { if (camps.length) { const n = cnt(); camps.forEach(c => go(c, a.mix || a.types, Math.ceil(n / camps.length), ...(a.to || [a.tx, a.ty]))); } drop(a); a.nx += a.every / Math.sqrt(k); a.n++; }
      const v = a.navy, vn = () => Math.min(6, Math.ceil((1 + (v.n + 1) * .7) * k)); if (v && dock && !v.w && this.t > v.nx - lead) tell(v, [dock], '왜군 선착장', v.types, vn());
      if (v && this.t > v.nx) { if (dock) go(dock, v.types, vn(), v.tx, v.ty); drop(v); v.nx += v.every / Math.sqrt(k); v.n++; }
      for (const e of this.ents) if (e.team === 1 && e.d.work && e.ord === 'idle' && !e.out) { e.ctype = 1; e.ord = 'gather'; e.job = 0; }
    }
    _fog(first) {
      const w = this.w, h = this.h, V = this.vis; V.fill(0);
      for (const e of this.ents) { if (e.team || (e.out && !e.calm)) continue; const r = (e.prog < 1 ? 3 : e.d.sight) * (this.def.night && !e.bld ? .92 : 1), r2 = r * r, x0 = Math.max(0, Math.floor(e.x - r)), x1 = Math.min(w - 1, Math.ceil(e.x + r)), y0 = Math.max(0, Math.floor(e.y - r)), y1 = Math.min(h - 1, Math.ceil(e.y + r)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const dx = x + .5 - e.x, dy = y + .5 - e.y; if (dx * dx + dy * dy < r2) V[y * w + x] = 1; } }
      const S = this.seen; for (let i = 0; i < V.length; i++) if (V[i]) S[i] = 1; this.fogDirty = true;
      if (!first) for (const e of this.ents) if (e.drum && this.t - (e.drumT || 0) > 1) e.drum = 0;
    }
    visible(e) { return e.team === 0 || !!this.vis[clamp(e.y | 0, 0, this.h - 1) * this.w + clamp(e.x | 0, 0, this.w - 1)] || (e.bld && this.seen[(e.y | 0) * this.w + (e.x | 0)]); }
    pick(x, y) {                                   // 화면에서 누른 것 찾기(칸 단위 좌표)
      let b = null, bs = 1e9;
      for (const e of this.ents) { if (e.out || !this.visible(e)) continue; if (e.bld) { const hgt = e.d.flat ? 0 : 1; if (x >= e.tx - .1 && x <= e.tx + e.w + .1 && y >= e.ty - hgt && y <= e.ty + e.h + .1) { const s = 5 + (y < e.ty ? 1 : 0); if (s < bs) { bs = s; b = e; } } } else { const H = e.sea ? 1.1 : .75, W = e.sea ? (e.big ? 1.5 : .95) : .55, dx = (x - e.x) / W, dy = (y - (e.y - H * .5)) / H; const s = hyp(dx, dy); if (s < 1.05 && s < bs) { bs = s; b = e; } } }
      if (!b || b.bld && b.d.flat) for (const n of this.nodes) if (this.seen[(n.y | 0) * this.w + (n.x | 0)] && Math.abs(x - n.x) < .6 && y > n.y - 1 && y < n.y + .6) { b = n; break; }
      return b;
    }
  }

  /* ═════════════ 그리기 ═════════════ */
  class View {
    constructor(cv, imgs) { this.cv = cv; this.c = cv.getContext('2d'); this.im = imgs; this.cache = {}; this.dpr = 1; }
    resize() { const r = this.cv.getBoundingClientRect(); this.dpr = Math.min(2, window.devicePixelRatio || 1); this.W = r.width; this.H = r.height; this.cv.width = Math.round(r.width * this.dpr); this.cv.height = Math.round(r.height * this.dpr); }
    /* 큰 그림을 쓸 크기로 미리 줄여 둠 (0 오른쪽 보기, 1 왼쪽 보기) */
    spr(name, w, flip) {
      const k = name + '|' + w + (flip ? 'f' : ''); let s = this.cache[k]; if (s) return s;
      const a = AT[name], h = w * a[3] / a[2], q = Math.min(a[2] / w, 1.5 * this.dpr); s = document.createElement('canvas'); s.width = Math.max(1, Math.round(w * q)); s.height = Math.max(1, Math.round(h * q));
      const c = s.getContext('2d'); c.imageSmoothingQuality = 'high'; if (flip) { c.translate(s.width, 0); c.scale(-1, 1); } c.drawImage(this.im.atlas, a[0], a[1], a[2], a[3], 0, 0, s.width, s.height); s.dw = w; s.dh = h; return this.cache[k] = s;
    }
    /* 지형을 한 장의 큰 그림으로: 한지 위에 먹이 번진 바닷가 */
    bake(g) {
      const w = g.w, h = g.h, q = .75, W = Math.round(w * T * q), H = Math.round(h * T * q), t = g.map.t, tex = n => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(this.im[n], 0, 0, 512, 512); return x.getImageData(0, 0, 512, 512).data; };
      const LT = tex('land'), ST = tex('sea'), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), img = c.createImageData(W, H), P = img.data;
      const R = rng(g.def.seed + 5), NS = 64, ns = new Float32Array(NS * NS); for (let i = 0; i < ns.length; i++) ns[i] = R();
      const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, a = (xi & 63) + (yi & 63) * 64, b = ((xi + 1) & 63) + (yi & 63) * 64, d = (xi & 63) + ((yi + 1) & 63) * 64, e = ((xi + 1) & 63) + ((yi + 1) & 63) * 64; return (ns[a] * (1 - fx) + ns[b] * fx) * (1 - fy) + (ns[d] * (1 - fx) + ns[e] * fx) * fy; };
      const fld = f => { const o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = f(t[i]); return o; }, wf = fld(v => v === WATER ? 1 : v === FORD ? .68 : 0), mf = fld(v => v === MTN ? 1 : 0), sf = fld(v => v === SWAMP ? 1 : 0), ff = fld(v => v === FORD ? 1 : 0);
      const smp = (F, x, y) => { x = clamp(x - .5, 0, w - 1.001); y = clamp(y - .5, 0, h - 1.001); const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * w + xi, a = F[i], b = F[Math.min(i + 1, F.length - 1)], d = F[Math.min(i + w, F.length - 1)], e = F[Math.min(i + w + 1, F.length - 1)]; return (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy; };
      const snow = g.def.snow ? 1 : 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const X = x / T / q, Y = y / T / q, n1 = noise(X * 1.7, Y * 1.7), n2 = noise(X * 5, Y * 5), wb = (n1 - .5) * .9 + (n2 - .5) * .35, i = (y * W + x) * 4, ti = ((y & 511) * 512 + (x & 511)) * 4;
        const wv = smp(wf, X + wb * .5, Y + (n2 - .5) * .7), mv = smp(mf, X + wb * .7, Y), sv = smp(sf, X + wb, Y + wb), fv = smp(ff, X, Y);
        let r = LT[ti], G = LT[ti + 1], b = LT[ti + 2]; const big = noise(X * .22 + 9, Y * .22);
        const gr = (big - .35) * .5; r -= gr * 26; G -= gr * 10; b -= gr * 34;                                   // 옅은 풀빛
        if (snow) { r = r * .45 + 247 * .55; G = G * .45 + 249 * .55; b = b * .45 + 251 * .55; }
        if (mv > .02) { const k = Math.min(1, mv * 1.2) * (.24 + n2 * .16) * (snow ? .6 : 1); r *= 1 - k; G *= 1 - k * .93; b *= 1 - k * .9; }
        if (sv > .05) { const k = Math.min(1, sv * 1.3) * (.3 + n2 * .22); r = r * (1 - k) + 96 * k; G = G * (1 - k) + 108 * k; b = b * (1 - k) + 84 * k; }
        if (wv > .26) {
          const k = clamp((wv - .42) / .12, 0, 1), dp = clamp((wv - .5) * 2, 0, 1); let sr = ST[ti] - 22 * dp - big * 18, sg = ST[ti + 1] - 14 * dp - big * 12, sb = ST[ti + 2] - 8 * dp - big * 6; if (fv > .2) { const f = Math.min(1, fv * 1.1) * .55; sr = sr * (1 - f) + 214 * f; sg = sg * (1 - f) + 208 * f; sb = sb * (1 - f) + 186 * f; }
          const bank = 1 - clamp(Math.abs(wv - .4) / .11, 0, 1), ink = bank * bank * (.35 + n2 * .4) * (fv > .3 ? .3 : 1); r = r * (1 - k) + sr * k; G = G * (1 - k) + sg * k; b = b * (1 - k) + sb * k; r *= 1 - ink; G *= 1 - ink * .95; b *= 1 - ink * .88;
          const foam = clamp(1 - Math.abs(wv - .6) / .05, 0, 1) * .35; r += (250 - r) * foam; G += (252 - G) * foam; b += (250 - b) * foam;
        }
        P[i] = r; P[i + 1] = G; P[i + 2] = b; P[i + 3] = 255;
      }
      c.putImageData(img, 0, 0); this.ground = cv; this.gq = q;
      /* 산 그림 놓기 */
      const used = new Uint8Array(w * h), peaks = [], isM = (x, y) => x < 0 || y < 0 || x >= w || y >= h || t[y * w + x] === MTN;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (t[y * w + x] !== MTN || used[y * w + x]) continue; let sz = 1; if (isM(x + 1, y) && isM(x, y + 1) && isM(x + 1, y + 1)) sz = 2; if (sz === 2 && isM(x + 2, y) && isM(x + 2, y + 1) && isM(x + 3, y) && isM(x + 1, y + 2) && R() < .8) sz = 4; const mw = sz === 4 ? 4 : sz, mh = sz === 4 ? 3 : sz; for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) if (x + i < w && y + j < h) used[(y + j) * w + x + i] = 1;
        const nearW = [[1, 0], [-1, 0], [0, 1], [0, -1], [mw, 0], [0, mh]].some(([a, b]) => { const X = x + a, Y = y + b; return X >= 0 && Y >= 0 && X < w && Y < h && t[Y * w + X] === WATER; });
        peaks.push({ mt: true, spr: sz === 1 ? (nearW ? 'islet' : 'ore') : nearW && sz === 2 ? 'islet' : R() < (sz === 4 ? .5 : .55) ? 'peak' : 'hill', x: x + mw / 2 + (R() - .5) * .5, y: y + mh + (sz === 4 ? -.3 : 0), w: Math.round((sz === 4 ? 210 : sz === 2 ? 116 : 52) * (.9 + R() * .25)), f: R() < .5 }); }
      const reeds = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (t[y * w + x] === SWAMP && R() < .55) reeds.push({ mt: true, spr: 'reed', x: x + R(), y: y + R(), w: 34 + R() * 12 | 0, f: R() < .5 });
      this.deco = peaks.concat(reeds);
      this.rip = []; for (let i = 0; i < w * h / 9; i++) { const x = R() * w, y = R() * h; if (g.map.at(x, y) === WATER) this.rip.push([x, y, R() * 6, .5 + R() * .7]); }
      this.fog = document.createElement('canvas'); this.fog.width = w; this.fog.height = h; this.fogI = this.fog.getContext('2d').createImageData(w, h);
      /* 작은 지도 바탕 */
      this.mini = document.createElement('canvas'); this.mini.width = w * 3; this.mini.height = h * 3; const mc = this.mini.getContext('2d'); mc.drawImage(cv, 0, 0, w * 3, h * 3); mc.fillStyle = 'rgba(70,70,62,.45)'; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (t[y * w + x] === MTN) mc.fillRect(x * 3, y * 3, 3, 3);
      this.snow = snow ? Array.from({ length: 90 }, () => [Math.random(), Math.random(), .5 + Math.random()]) : null;
    }
    toWorld(g, px, py) { return [(px - this.W / 2) / g.zoom / T + g.camX / T, (py - this.H / 2) / g.zoom / T + g.camY / T]; }
    clampCam(g) { const hw = this.W / 2 / g.zoom, hh = this.H / 2 / g.zoom, W = g.w * T, H = g.h * T; g.camX = W < hw * 2 ? W / 2 : clamp(g.camX, hw - 40, W - hw + 40); g.camY = H < hh * 2 ? H / 2 : clamp(g.camY, hh - 60, H - hh + 190 / g.zoom); }
    draw(g, ui, now) {
      const c = this.c, z = g.zoom * this.dpr; this.clampCam(g); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#d9d2bf'; c.fillRect(0, 0, this.cv.width, this.cv.height);
      const ox = this.cv.width / 2 - g.camX * z, oy = this.cv.height / 2 - g.camY * z; c.setTransform(z, 0, 0, z, ox, oy); c.imageSmoothingEnabled = true;
      const x0 = -ox / z, y0 = -oy / z, x1 = x0 + this.cv.width / z, y1 = y0 + this.cv.height / z, q = this.gq, inV = (x, y, m) => x * T > x0 - m && x * T < x1 + m && y * T > y0 - m && y * T < y1 + m;
      { const a = clamp(x0, 0, g.w * T), b = clamp(y0, 0, g.h * T), d = clamp(x1, 0, g.w * T), e = clamp(y1, 0, g.h * T); if (d > a && e > b) c.drawImage(this.ground, a * q, b * q, (d - a) * q, (e - b) * q, a, b, d - a, e - b); }
      /* 잔물결 */
      c.lineCap = 'round'; c.strokeStyle = '#45606e'; const cur = g.current;
      for (const [x, y, ph, s] of this.rip) { if (!inV(x, y, 40)) continue; const inC = cur && x > cur.x0 && x < cur.x1, sh = inC ? ((now * cur.dir * 1.3 + ph) % 2 + 2) % 2 - 1 : Math.sin(now * .6 + ph) * .15; c.globalAlpha = (.1 + .14 * (inC ? 1 - Math.abs(sh) : .5 + .5 * Math.sin(now * .9 + ph))) * 1.2; c.lineWidth = inC ? 2 : 1.3; const X = (x + sh) * T, Y = y * T, L = 13 * s; c.beginPath(); c.moveTo(X - L, Y); c.quadraticCurveTo(X - L / 2, Y - 4 * s, X, Y); c.quadraticCurveTo(X + L / 2, Y + 4 * s, X + L, Y - 1); c.stroke(); }
      c.globalAlpha = 1;
      /* 누르면 갈 곳, 푯말 */
      for (const s of g.spots) if (!s.done) { const X = s.x * T, Y = s.y * T, r = 24 + Math.sin(now * 3) * 4; c.strokeStyle = '#b5811f'; c.lineWidth = 3; c.setLineDash([7, 6]); c.beginPath(); c.ellipse(X, Y, r * 1.3, r * .8, 0, 0, 7); c.stroke(); c.setLineDash([]); c.fillStyle = '#6b4a24'; c.fillRect(X - 2, Y - 34, 4, 36); c.fillStyle = '#e8d6a6'; c.fillRect(X - 17, Y - 42, 34, 17); c.strokeStyle = '#4b3417'; c.lineWidth = 1.5; c.strokeRect(X - 17, Y - 42, 34, 17); c.fillStyle = '#3a2a14'; c.font = '700 12px "Gowun Batang",serif'; c.textAlign = 'center'; c.fillText(s.label, X, Y - 29); }
      /* 논은 땅에 붙은 것이라 먼저 */
      const L = [];
      for (const e of g.ents) { if (!g.visible(e) || !inV(e.x, e.y, 200)) continue; if (e.bld && e.d.flat) this.building(g, e, ui, now); else L.push(e); }
      for (const n of g.nodes) if (inV(n.x, n.y, 90)) L.push(n); for (const d of this.deco) if (inV(d.x, d.y, 240)) L.push(d);
      const sy = e => e.work && !e.sea && (e.wk === 'chop' || e.wk === 'mine') ? Math.max(e.y, e.wy + .5) : e.y;                    // 일하는 백성은 나무와 돌 앞에
      L.sort((a, b) => (a.bld ? a.ty + a.h - .15 : a.node ? a.y + .3 : sy(a)) - (b.bld ? b.ty + b.h - .15 : b.node ? b.y + .3 : sy(b)));
      for (const e of L) if (e.mt) { const s = this.spr(e.spr, e.w, e.f), k = e.spr === 'peak' ? .94 : e.spr === 'hill' ? .86 : .95; c.drawImage(s, e.x * T - s.dw / 2, e.y * T - s.dh * k, s.dw, s.dh); } else if (e.node) this.node(e, now); else if (e.bld) this.building(g, e, ui, now); else this.unit(g, e, ui, now);
      this.effects(g, now);
      if (ui.ghost) this.ghost(g, ui);
      /* 안개 */
      if (g.fogDirty) { g.fogDirty = false; const D = this.fogI.data, sn = g.seen, v = g.vis; for (let i = 0; i < sn.length; i++) { D[i * 4] = 226; D[i * 4 + 1] = 219; D[i * 4 + 2] = 202; D[i * 4 + 3] = v[i] ? 0 : sn[i] ? 92 : 246; } this.fog.getContext('2d').putImageData(this.fogI, 0, 0); }
      c.imageSmoothingQuality = 'medium'; c.drawImage(this.fog, 0, 0, g.w * T, g.h * T);
      if (g.def.night) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgba(52,66,104,${g.def.night + .12})`; c.fillRect(0, 0, this.cv.width, this.cv.height); c.globalCompositeOperation = 'source-over'; }
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.snow) { c.fillStyle = 'rgba(255,255,255,.9)'; for (const s of this.snow) { const x = ((s[0] + now * .012 * s[2] + Math.sin(now + s[1] * 9) * .004) % 1) * this.W, y = ((s[1] + now * .045 * s[2]) % 1) * this.H; c.beginPath(); c.arc(x, y, 1.4 * s[2] + .4, 0, 7); c.fill(); } }
      if (ui.box) { const [a, b, d, e] = ui.box; c.strokeStyle = '#23364a'; c.lineWidth = 1.5; c.fillStyle = 'rgba(44,92,138,.13)'; c.fillRect(Math.min(a, d), Math.min(b, e), Math.abs(d - a), Math.abs(e - b)); c.strokeRect(Math.min(a, d), Math.min(b, e), Math.abs(d - a), Math.abs(e - b)); }
    }
    ring(x, y, rx, ry, col, w) { const c = this.c; c.strokeStyle = col; c.lineWidth = w || 2; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.stroke(); }
    bar(x, y, w, k, col) { const c = this.c; c.fillStyle = 'rgba(35,30,24,.65)'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); c.fillStyle = col; c.fillRect(x - w / 2, y, w * clamp(k, 0, 1), 3); }
    node(n, now) {
      const c = this.c, X = n.x * T, Y = n.y * T;
      if (n.kind === 'fish') { const s = this.spr('fish', 58, false); c.globalAlpha = .75; c.drawImage(s, X - 29 + Math.sin(now + n.v * 9) * 4, Y - 20 + Math.cos(now * .8 + n.v * 9) * 3, s.dw, s.dh); c.globalAlpha = 1; return; }
      if (n.kind === 'ore') { const s = this.spr('ore', 56, n.v > .5); c.drawImage(s, X - 28, Y - s.dh * .72, s.dw, s.dh); return; }
      const nm = n.v < .45 ? 'pine' : n.v < .75 ? 'leaf' : 'pines', w = Math.round((nm === 'pines' ? 78 : 62) * n.sc / 4) * 4, s = this.spr(nm, w, n.v * 10 % 1 > .5); const sw = n.sh > .05 ? Math.sin(now * 38) * 2.4 * n.sh : 0; n.sh = (n.sh || 0) * .87; c.drawImage(s, X - s.dw / 2 + sw, Y - s.dh + 15, s.dw, s.dh);
    }
    building(g, e, ui, now) {
      const c = this.c, d = e.d, X = e.x * T, by = (e.ty + e.h) * T, sel = ui.sel(e), col = e.team ? '#9c2f27' : '#2c5c8a';
      if (sel) this.ring(X, e.y * T, e.w * T * .62, e.h * T * .62, e.team ? '#b8392f' : '#2c6ea8', 2.5);
      const s = this.spr(d.spr, d.dw, e.team && d.spr === 'wall'), y = d.flat ? e.y * T - s.dh / 2 : by - s.dh + (e.w > 1 ? 14 : 8); let a = 1; if (e.out) a = 1 - e.outT / e.gone;
      if (e.prog < 1) { c.globalAlpha = .28; c.drawImage(s, X - s.dw / 2, y, s.dw, s.dh); c.globalAlpha = 1; const k = e.prog, sh = s.height * k; if (sh > 1) c.drawImage(s, 0, s.height - sh, s.width, sh, X - s.dw / 2, y + s.dh * (1 - k), s.dw, s.dh * k); this.bar(X, y - 8, 46, k, '#c08a2b'); return; }
      c.globalAlpha = Math.max(0, a); c.drawImage(s, X - s.dw / 2, y + (e.out ? e.outT * 14 : 0), s.dw, s.dh); c.globalAlpha = 1; if (e.out) return;
      if (e.hp < e.max * .5 && Math.random() < .05) g.puff(e.x + (Math.random() - .5) * e.w * .6, e.y - .5, .5, 1.2);
      if (sel || e.hurt > 0 && !d.wall || (d.wall && e.hp < e.max * .98 && e.hurt > 0)) this.bar(X, y - 6, Math.max(30, e.w * 24), e.hp / e.max, e.team ? '#b8392f' : '#3f8f5a');
      if (e.q.length) this.bar(X, y - 13, Math.max(30, e.w * 24), e.q[0].t / e.q[0].d, '#c08a2b');
      if (sel && e.rally && !e.team) { c.strokeStyle = 'rgba(44,92,138,.6)'; c.lineWidth = 1.5; c.setLineDash([5, 5]); c.beginPath(); c.moveTo(X, e.y * T); c.lineTo(e.rally.x * T, e.rally.y * T); c.stroke(); c.setLineDash([]); this.flag(e.rally.x * T, e.rally.y * T, '#2c5c8a', 22, now); }
      if (sel && d.atk) { c.globalAlpha = .4; this.ring(X, e.y * T, g.range(e) * T, g.range(e) * T, col, 1.2); c.globalAlpha = 1; }
    }
    flag(x, y, col, h, now) { const c = this.c; c.strokeStyle = '#3a3026'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h); c.stroke(); const w = Math.sin(now * 5 + x) * 1.6; c.fillStyle = col; c.beginPath(); c.moveTo(x, y - h); c.quadraticCurveTo(x + h * .3, y - h - 2 + w, x + h * .62, y - h + 1 - w); c.lineTo(x + h * .6, y - h * .58 - w); c.quadraticCurveTo(x + h * .3, y - h * .62 + w, x, y - h * .55); c.fill(); }
    wspr(kind, fr, flip) {
      const k = 'w' + kind + fr + flip; let s = this.cache[k]; if (s) return s; const im = this.im.worker, cw = im.width / 3, ch = im.height / 4, H = WH, W = H * cw / ch, q = Math.min(cw / W, 1.5 * this.dpr);
      s = document.createElement('canvas'); s.width = Math.round(W * q); s.height = Math.round(H * q); const c = s.getContext('2d'); c.imageSmoothingQuality = 'high'; if (flip) { c.translate(s.width, 0); c.scale(-1, 1); } c.drawImage(im, fr * cw, WROW[kind] * ch, cw, ch, 0, 0, s.width, s.height); s.dw = W; s.dh = H; return this.cache[k] = s;
    }
    /* 동작 그림 한 칸 (motion.webp) */
    mspr(name, fr, flip) {
      const k = 'm' + name + fr + flip; let s = this.cache[k]; if (s) return s; const [y, cw, ch, ax, by] = MO[name], q = Math.min(1, 1.5 * this.dpr / MO.q);
      s = document.createElement('canvas'); s.width = Math.round(cw * q); s.height = Math.round(ch * q); const c = s.getContext('2d'); c.imageSmoothingQuality = 'high'; if (flip) { c.translate(s.width, 0); c.scale(-1, 1); } c.drawImage(this.im.motion, fr * cw, y, cw, ch, 0, 0, s.width, s.height);
      s.dw = cw / MO.q; s.dh = ch / MO.q; s.ax = (flip ? cw - ax : ax) / MO.q; s.ay = by / MO.q; return this.cache[k] = s;
    }
    /* 화면에서만 쓰는 움직임 값: 부드러운 위치, 걸은 거리, 돌아서기, 움찔. 전투 계산에는 영향을 주지 않음 */
    anim(g, e) {
      let m = e.an; const dt = m ? g.t - m.t : 0;
      if (!m || dt > .6 || dt < 0 || hyp(e.x - m.x, e.y - m.y) > 2) return e.an = { t: g.t, x: e.x, y: e.y, v: 0, d: e.ph / 6, f: e.face, hp: e.hp, hit: 0, since: 9, at: e.atkT };
      if (!dt) return m; m.t = g.t;
      const k = 1 - Math.exp(-dt * (e.sea ? 7 : 15)), ox = m.x, oy = m.y; m.x += (e.x - m.x) * k; m.y += (e.y - m.y) * k;
      const L = hyp(m.x - ox, m.y - oy), cyc = e.d.tag === 'cav' ? 1.75 : 1.05, was = m.d; m.v += (L / dt - m.v) * (1 - Math.exp(-dt * 12)); m.go = m.v > (m.go ? .22 : .4); if (m.go) m.d += L / cyc;
      m.f = clamp(m.f + Math.sign(e.face - m.f) * dt * (e.sea ? 4 : 13), -1, 1);
      m.since += dt; if (e.atkT > m.at + .01) m.since = 0; m.at = e.atkT;
      m.hit = Math.max(0, m.hit - dt); if (e.hp < m.hp - .5 && !m.hit) m.hit = .4; m.hp = e.hp;
      if (m.go && !e.sea && Math.floor(m.d * 2) !== Math.floor(was * 2) && g.fx.length < 180 && g.map.at(e.x, e.y) === LAND) { const h = e.d.tag === 'cav'; if (h || e.id % 2) g.puff(m.x - e.face * (h ? .45 : .15), m.y + .02, h ? .17 : .09, h ? .5 : .35); }
      return m;
    }
    unit(g, e, ui, now) {
      /* 나무나 돌 바로 옆에 서서 일하는 것처럼 조금 당겨 그림 */
      const wk = e.work && !e.sea && e.wk; let tx = 0, ty = 0; if (wk === 'chop' || wk === 'mine') { const sp = (e.id % 3 - 1) * .13; tx = clamp(e.wx - e.face * (.74 + sp) - e.x, -.95, .95); ty = clamp(e.wy + (wk === 'chop' ? .5 : .25) + sp - e.y, -.9, 1.3); }
      e.ox = (e.ox || 0) + (tx - (e.ox || 0)) * .16; e.oy = (e.oy || 0) + (ty - (e.oy || 0)) * .16;
      const c = this.c, d = e.d, m = this.anim(g, e), X = (m.x + e.ox) * T, Y = (m.y + e.oy) * T, left = m.f < 0, a = AT[d.spr], w = d.w || Math.round(d.h * a[2] / a[3]), s0 = this.spr(d.spr, w, left), sel = ui.sel(e), col = e.team ? '#a5342b' : e.d.civ ? '#6f8f4e' : '#2c5c8a';
      let s = s0, bob = 0, tilt = 0, lx = 0, sy = 1, chop = 0, big = 1; const mv = m.go, mo = !e.sea && MO[d.spr] && this.im.motion && !(wk && d.spr === 'villager'), p = (m.d % 1) * 4, aim = !mv && !e.out && e.tgt && !e.tgt.out && !e.path && !e.dash && e.stun <= 0 ? e.cd : 9;
      if (e.sea) { bob = Math.sin(now * 1.6 + e.ph) * 1.8; tilt = Math.sin(now * 1.1 + e.ph) * .018; } else if (mv) {
        if (d.tag === 'cav') { bob = -2.2 * (1 - Math.cos(Math.PI / 2 * (p - .5))); tilt = Math.sin(Math.PI / 2 * p) * .035 * e.face; }
        else { const up = (1 - Math.cos(Math.PI * (p - .5))) / 2; bob = -(mo ? 1.7 : 3) * up; tilt = mo ? .025 * e.face : Math.sin(Math.PI / 2 * p) * .05 + .02 * e.face; }
      } else if (!wk) sy = 1 + Math.sin(now * 2.1 + e.ph) * .011; if (wk && !e.sea && !mv) {
        const u = e.wt / SWING[wk] % 1, fr = u < .36 ? 0 : u < .48 ? 1 : u < .76 ? 2 : u < .88 ? 1 : 0;      // 천천히 들고, 빠르게 찍고, 잠깐 멈춤
        tilt = e.face * (u < .36 ? -.07 * u / .36 : u < .5 ? -.07 + .15 * (u - .36) / .14 : .08 * (1 - (u - .5) / .5));
        if (d.spr === 'villager') s = this.wspr(wk, fr, left); else if (mo) chop = [5, 7, 6][fr]; else tilt *= 2;
      }
      /* 공격: 준비 동작 → 찌르기(쏘기) → 거두기. 실제 공격 순간(e.cd 가 0)에 맞춤 */
      const q = m.since;
      if (mo) {
        const bow = d.proj === 'arrow', gun = d.proj === 'ball', o = e.pat, cure = d.heal && o && !o.out && o.hp < o.max && hyp(o.x - e.x, o.y - e.y) < d.r, u = (now * .7 + e.ph) % 3;
        const fr = mv ? p | 0 : chop || (cure ? (u < 1 ? 5 : u < 2.3 ? 6 : 7) : bow ? (q < .34 ? 7 : aim < .44 ? 6 : aim < .8 ? 5 : 4) : gun ? (q < .4 ? 7 : aim < .7 ? 6 : aim < 9 && q < 9 ? 5 : 4) : q < .2 ? 6 : q < .4 ? 7 : aim < .3 ? 5 : 4);   // 총은 쏜 뒤 장전하고 다시 겨눔
        s = this.mspr(d.spr, fr, left); big = d.h / MH[d.spr]; if (gun && !mv && q < .3) lx = -3.5 * Math.sin(Math.sqrt(q / .3) * Math.PI) * e.face; else if (!mv && !bow && !gun && !chop && !d.heal) lx = (q < .2 ? 4 * Math.sin(Math.min(1, q / .1) * Math.PI / 2) : aim < .3 ? -2 * (1 - aim / .3) : 0) * e.face;
      } else if (!mv && !wk) {
        if (q < .3) lx = (d.proj ? (d.proj === 'arrow' ? -2 : -5) : 7) * Math.sin(Math.sqrt(q / .3) * Math.PI) * e.face; else if (aim < .25 && !e.sea) { const k = 1 - Math.max(0, aim) / .25; lx = -2.5 * k * e.face; if (!d.proj) tilt = -.07 * k * e.face; }
      }
      if (e.sea && q < .9 && d.proj) tilt -= e.face * .05 * Math.sin(q * 9) * (1 - q / .9);      // 포를 쏜 배는 잠깐 흔들림
      if (m.hit > .22) { const k = Math.sin((.4 - m.hit) / .18 * Math.PI); lx -= 2.6 * k * e.face; tilt -= .05 * k * e.face; }
      let al = 1; if (e.out) al = clamp(1 - (e.outT - e.gone * .35) / (e.gone * .65), 0, 1);
      c.globalAlpha = al; const rx = e.sea ? w * .43 : e.rad * T * 1.05, ry = e.sea ? w * .13 : e.rad * T * .55, fy = e.sea ? Y + 6 : Y;
      if (e.sea) { if (mv) { c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2.2; for (let i = 0; i < 2; i++) { const k = (now * 1.2 + i * .5) % 1; c.globalAlpha = al * (1 - k) * .7; c.beginPath(); c.ellipse(X - e.face * (w * .2 + k * w * .35), fy + 3, w * (.2 + k * .2), 4 + k * 7, 0, 0, 7); c.stroke(); } c.globalAlpha = al; } c.fillStyle = 'rgba(30,48,60,.26)'; c.beginPath(); c.ellipse(X, fy + 2, rx, ry, 0, 0, 7); c.fill(); }
      else { c.fillStyle = 'rgba(48,40,30,.2)'; c.beginPath(); c.ellipse(X, Y, rx, ry, 0, 0, 7); c.fill(); }
      if (!e.out) { c.globalAlpha = al * (sel ? 1 : .62); this.ring(X, fy, rx + (sel ? 4 : 1), ry + (sel ? 3 : 1), sel ? (e.team ? '#d8463a' : '#2f86cf') : col, sel ? 2.8 : 1.7); c.globalAlpha = al; }
      if (e.buffs.length) { c.globalAlpha = .35 + .2 * Math.sin(now * 5); this.ring(X, fy, rx + 8, ry + 6, '#c9962c', 2.5); c.globalAlpha = al; }
      c.save(); c.translate(X + lx, (e.sea ? Y + 16 : Y + 3) + bob); c.rotate(tilt); c.scale(Math.max(.55, Math.abs(m.f)) * big, sy * big); c.drawImage(s, s.ax ? -s.ax : -s.dw / 2, s.ax ? -s.ay : -s.dh, s.dw, s.dh); c.restore();
      if (e.sea && mv && !e.out) { c.strokeStyle = 'rgba(250,252,250,.85)'; c.lineWidth = 1.8; for (let i = 0; i < 4; i++) { const k = (m.d * 1.1 + i * .06) % 1; if (k > .6) continue; c.globalAlpha = al * (1 - k / .6); c.beginPath(); c.ellipse(X + (i - 1.5) * w * .15 - e.face * k * 11, Y + 11, 2.5 + k * 8, 1.2 + k * 3, 0, 0, 7); c.stroke(); } c.globalAlpha = al; }   // 노 젓는 물보라
      const top = Y - s0.dh + bob + (e.sea ? 12 : 0);
      if (e.out && !e.calm) { this.flag(X, Y - s.dh * .45, '#fbfaf5', 30, now); if (e.sea && Math.random() < .12) g.puff(e.x + (Math.random() - .5), e.y - .6, .7, 1.2); }
      else if (e.sea) this.flag(X - m.f * w * .36, Y - s.dh * .3 + bob, col, e.hero ? 30 : 20, now);
      c.globalAlpha = 1; if (e.out) return;
      if (e.cast) { const k = 1 - e.cast.t / e.cast.d, R = e.cast.s.rad * T; c.globalAlpha = .1; c.fillStyle = '#b8392f'; c.beginPath(); c.ellipse(X, fy, R * k, R * .8 * k, 0, 0, 7); c.fill(); c.globalAlpha = .85; c.setLineDash([10, 7]); this.ring(X, fy, R, R * .8, '#b8392f', 3); c.setLineDash([]); c.globalAlpha = 1; c.font = '700 17px "Gowun Batang",serif'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = 'rgba(250,246,234,.95)'; const q = e.cast.s.name + ' 준비!'; c.strokeText(q, X, top - 27); c.fillStyle = '#a5342b'; c.fillText(q, X, top - 27); }
      if (e.hero || d.named) { c.font = '700 12px "Gowun Batang",serif'; c.textAlign = 'center'; c.lineWidth = 3.5; c.strokeStyle = 'rgba(250,246,234,.92)'; c.strokeText(d.name, X, top - 9); c.fillStyle = e.team ? '#8c2f22' : '#1f3f60'; c.fillText(d.name, X, top - 9); }
      if (sel || e.hurt > 0 || e.hero || d.boss) this.bar(X, top - 5, e.sea ? 46 : e.hero ? 38 : 26, e.hp / e.max, e.team ? '#b8392f' : '#3f8f5a');
      if (e.stun > 0) { c.fillStyle = '#7a4f9a'; c.font = '700 15px serif'; c.textAlign = 'center'; c.fillText('?', X + Math.sin(now * 6) * 6, top - 10); }
      if (e.carry > 2 && !e.sea) { c.fillStyle = ['#d8b13e', '#7a5a35', '#4a5058'][e.ctype]; c.strokeStyle = '#2e261c'; c.lineWidth = 1; c.beginPath(); c.arc(X - e.face * 12, Y - 27 + bob, 4.4, 0, 7); c.fill(); c.stroke(); }
    }
    effects(g, now) {
      const c = this.c;
      for (const s of g.shots) {
        if (s.t < 0) continue; const k = s.t / s.d, L = hyp(s.tx - s.sx, s.ty - s.sy), arc = s.p === 'ball' ? 0 : Math.min(2.4, L * (s.p === 'rocket' ? .3 : .2)), at = q => [(s.sx + (s.tx - s.sx) * q) * T, (s.sy + (s.ty - s.sy) * q - s.up * (1 - q) - .3 * q - Math.sin(q * Math.PI) * arc) * T], p = at(k), b = at(Math.max(0, k - .05));
        if (s.p === 'arrow' || s.p === 'rocket') { const a = Math.atan2(p[1] - b[1], p[0] - b[0]); if (s.p === 'rocket') { c.strokeStyle = 'rgba(214,122,46,.55)'; c.lineWidth = 4; c.beginPath(); const t = at(Math.max(0, k - .13)); c.moveTo(t[0], t[1]); c.lineTo(p[0], p[1]); c.stroke(); } c.strokeStyle = '#2b2119'; c.lineWidth = 1.7; c.beginPath(); c.moveTo(p[0] - Math.cos(a) * 13, p[1] - Math.sin(a) * 13); c.lineTo(p[0], p[1]); c.stroke(); }
        else { c.fillStyle = '#231d18'; c.beginPath(); c.arc(p[0], p[1], s.p === 'shell' ? 4.6 : 2.3, 0, 7); c.fill(); if (s.p === 'shell') { c.globalAlpha = .25; c.beginPath(); c.arc(b[0], b[1], 4, 0, 7); c.fill(); c.globalAlpha = 1; } }
      }
      for (const f of g.fx) {
        const k = f.t / f.d, X = f.x * T, Y = f.y * T;
        if (f.k === 'puff') { c.globalAlpha = (1 - k) * .42; c.fillStyle = f.r > 3 ? '#4b4742' : '#8b867c'; const r = f.s * T * (.25 + k * .5), px = X + f.vx * f.t * T, py = Y + f.vy * f.t * T; c.beginPath(); c.arc(px, py, r, 0, 7); c.arc(px + r * .8, py + r * .25, r * .65, 0, 7); c.arc(px - r * .7, py + r * .3, r * .6, 0, 7); c.fill(); }
        else if (f.k === 'chip') { c.globalAlpha = 1 - k * k; c.fillStyle = f.c; c.save(); c.translate(X + f.vx * f.t * T, Y + (f.vy * f.t + 4.6 * f.t * f.t) * T); c.rotate(f.r + f.t * 9); c.fillRect(-2.6, -1.3, 5.2, 2.6); c.restore(); }
        else if (f.k === 'splash') { c.globalAlpha = (1 - k) * .8; c.strokeStyle = '#f4f8f8'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(X, Y, 8 + k * 20, 4 + k * 9, 0, 0, 7); c.stroke(); }
        else if (f.k === 'ping') { c.globalAlpha = 1 - k; const r = 10 + ((k * 3) % 1) * 26; this.ring(X, Y, r, r * .6, f.c || '#2f7d4f', 3); }
        else if (f.k === 'heal') { c.globalAlpha = 1 - k; c.fillStyle = '#3f8f5a'; c.font = '700 16px serif'; c.textAlign = 'center'; c.fillText('✚', X, Y - 40 - k * 16); }
        else if (f.k === 'skill') { c.globalAlpha = (1 - k) * .8; this.ring(X, Y, f.r * T * Math.min(1, k * 2.2), f.r * T * .8 * Math.min(1, k * 2.2), f.foe ? '#b8392f' : '#b5811f', f.sm ? 3 : 5); c.globalAlpha = 1 - k * k; c.font = (f.sm ? '700 20px' : '700 30px') + ' "Gowun Batang",serif'; c.textAlign = 'center'; c.lineWidth = 6; c.strokeStyle = 'rgba(250,246,234,.95)'; c.strokeText(f.txt, X, Y - 70 - k * 18); c.fillStyle = '#8c2f22'; c.fillText(f.txt, X, Y - 70 - k * 18); }
        c.globalAlpha = 1;
      }
    }
    ghost(g, ui) { const c = this.c, d = D.buildings[ui.ghost.type], { tx, ty, err } = ui.ghost, s = this.spr(d.spr, d.dw), X = (tx + d.size[0] / 2) * T, by = (ty + d.size[1]) * T; c.fillStyle = err ? 'rgba(184,57,47,.35)' : 'rgba(63,143,90,.35)'; c.fillRect(tx * T, ty * T, d.size[0] * T, d.size[1] * T); c.globalAlpha = .7; c.drawImage(s, X - s.dw / 2, d.flat ? (ty + d.size[1] / 2) * T - s.dh / 2 : by - s.dh + (d.size[0] > 1 ? 14 : 8), s.dw, s.dh); c.globalAlpha = 1; }
    minimap(g, cv) {
      const c = cv.getContext('2d'), k = Math.min(cv.width / g.w, cv.height / g.h), ox = (cv.width - g.w * k) / 2, oy = (cv.height - g.h * k) / 2; cv.k = k; cv.ox = ox; cv.oy = oy; c.fillStyle = '#d6cdb6'; c.fillRect(0, 0, cv.width, cv.height); c.imageSmoothingEnabled = true;
      c.drawImage(this.mini, ox, oy, g.w * k, g.h * k);
      for (const n of g.nodes) if (g.seen[(n.y | 0) * g.w + (n.x | 0)]) { c.fillStyle = n.kind === 'tree' ? '#5f7a52' : n.kind === 'ore' ? '#33302c' : '#e9f1f0'; c.fillRect(ox + n.x * k - 1, oy + n.y * k - 1, 2.4, 2.4); }
      c.drawImage(this.fog, ox, oy, g.w * k, g.h * k);
      for (const e of g.ents) { if (e.out || !g.visible(e)) continue; c.fillStyle = e.team ? '#b8392f' : e.d.civ ? '#6f8f4e' : '#1f5f9c'; if (e.bld) c.fillRect(ox + e.tx * k, oy + e.ty * k, Math.max(2, e.w * k), Math.max(2, e.h * k)); else { const r = e.hero ? 3.6 : e.sea ? 3 : 2.1; c.beginPath(); c.arc(ox + e.x * k, oy + e.y * k, r, 0, 7); c.fill(); if (e.hero) { c.strokeStyle = '#f7e9b8'; c.lineWidth = 1.4; c.stroke(); } } }
      for (const s of g.spots) if (!s.done) { c.fillStyle = '#d99a1c'; c.beginPath(); c.arc(ox + s.x * k, oy + s.y * k, 3.6, 0, 7); c.fill(); }
      if (g.t * 2 % 1 < .65) for (const w of g.warns) if (g.t >= w.show) for (const [x, y] of w.spots) { const X = ox + clamp(x, 1, g.w - 1) * k, Y = oy + clamp(y, 1, g.h - 1) * k, r = 11; c.fillStyle = '#d3281c'; c.strokeStyle = '#fff6e4'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X, Y - r); c.lineTo(X + r, Y + r * .8); c.lineTo(X - r, Y + r * .8); c.closePath(); c.fill(); c.stroke(); }
      c.strokeStyle = '#1d1a16'; c.lineWidth = 1.6; const vw = this.W / g.zoom / T, vh = this.H / g.zoom / T; c.strokeRect(ox + (g.camX / T - vw / 2) * k, oy + (g.camY / T - vh / 2) * k, vw * k, vh * k);
    }
  }
  window.IJ = { Game, View, T };
})();
