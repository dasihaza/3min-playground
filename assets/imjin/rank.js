/* 임진왜란: 난중일기 — 점수 계산과 랭킹
 *
 * 다른 웹게임과 같은 Firestore 의 farm_rankings/imjin_war_top 문서 하나에 모읍니다.
 *   top     종합 순위 50명   c0 자유 대전 10명   c1~c10 장마다 10명
 * firebase/firestore.rules 가 top 이 빈 저장을 거절하므로, 캠페인 점수가 있어야 올릴 수 있습니다.
 * 저장하는 것은 별명, 점수, 난이도, 임시 번호뿐입니다.
 * 3min-playground.com 이 아닌 곳(내 컴퓨터에서 미리보기 등)에서는 이 기기에만 저장합니다. */
(function () {
  'use strict';
  const KEY = 'AIzaSyAqXsG8npxettrCRH3MbZwFZGLg5aehxdw', BASE = 'projects/min-playground/databases/(default)/documents';
  const API = 'https://firestore.googleapis.com/v1/', DOC = BASE + '/farm_rankings/imjin_war_top', LOCAL = 'imjin-rank-local';
  const live = /(^|\.)3min-playground\.com$/.test(location.hostname);
  const TOP = 50, PER = 10, MAXC = 3200, LISTS = ['top', ...Array.from({ length: 11 }, (_, i) => 'c' + i)];

  /* ── 점수 ── 승리 1000 + 추가 목표 300 + 지켜 낸 아군 + 빠르기, 여기에 난이도를 곱함. 퀴즈는 한 문제에 100 */
  const PAR = { 0: 900, 1: 300, 3: 180, 4: 300, 5: 180, 7: 660 };       // 이 시간(초) 안에 이기면 빠르기 점수 만점. 버티는 장에는 없음
  const MUL = [.8, 1, 1.3];
  function battle(g, diff) {
    const id = g.def.id, par = PAR[id], opts = g.goals.filter(o => o.g.opt), left = g.ents.filter(e => !e.team && !e.out && !e.bld && !e.d.work && !e.d.civ && !e.d.fish && !e.auto).length;
    const keep = left + g.stats.lost ? left / (left + g.stats.lost) : 1, fast = par ? Math.max(0, Math.min(1, 1 - (g.t - par) / (par * 1.5))) : 0;
    const p = { win: 1000, opt: opts.every(o => o.done) ? 300 : 0, keep: Math.round((par ? 400 : 700) * keep), fast: Math.round(300 * fast), hasFast: !!par, mul: MUL[diff], diff };
    p.sum = Math.round((p.win + p.opt + p.keep + p.fast) * p.mul); return p;
  }
  /* 조선 수군의 벼슬 */
  const TITLES = [[0, '의병', ''], [3000, '군관', ''], [7000, '만호', '종4품'], [12000, '첨사', '종3품'], [17000, '수군절도사', '정3품'], [21000, '삼도수군통제사', '종2품']];
  const title = s => { let i = 0; while (TITLES[i + 1] && s >= TITLES[i + 1][0]) i++; return { name: TITLES[i][1], grade: TITLES[i][2], next: TITLES[i + 1] || null }; };

  /* ── 순위표 읽고 쓰기 ── */
  const enc = v => Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'number' ? { integerValue: String(Math.round(v)) } : typeof v === 'object' ? { mapValue: { fields: encF(v) } } : { stringValue: String(v) };
  const encF = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
  const dec = v => v.arrayValue ? (v.arrayValue.values || []).map(dec) : v.mapValue ? decF(v.mapValue.fields || {}) : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : v.stringValue;
  const decF = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, dec(v)]));
  const nameOf = n => { n = String(n || '').trim().slice(0, 8) || '이름 없음'; return window.Badwords ? window.Badwords.mask(n) : n; };
  const tidy = d => Object.fromEntries(LISTS.map(k => [k, (Array.isArray(d && d[k]) ? d[k] : []).filter(r => r && typeof r.k === 'string' && Number.isFinite(r.s) && r.s > 0 && r.s <= (k === 'top' ? MAXC * 10 : MAXC)).map(r => ({ k: r.k, n: nameOf(r.n), s: Math.round(r.s), d: [0, 1, 2].includes(r.d) ? r.d : 1 })).sort((a, b) => b.s - a.s).slice(0, k === 'top' ? TOP : PER)]));
  const call = (url, opt) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); return fetch(API + url + '?key=' + KEY, Object.assign({ signal: c.signal, cache: 'no-store' }, opt)).finally(() => clearTimeout(t)); };
  async function read() {
    if (!live) { let d = null; try { d = JSON.parse(localStorage.getItem(LOCAL)); } catch (e) { /* 없음 */ } return { data: tidy(d), at: null }; }
    const r = await call(DOC); if (r.status === 404) return { data: tidy(null), at: null }; if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); return { data: tidy(decF(j.fields || {})), at: j.updateTime };
  }
  /* me = { k, n, total, ch: [점수 11개], d: [난이도 11개] } */
  function merge(data, me) {
    const out = {}; LISTS.forEach((k, i) => { const s = k === 'top' ? me.total : me.ch[i - 1], L = data[k].filter(r => r.k !== me.k); if (s > 0) L.push({ k: me.k, n: me.n, s, d: k === 'top' ? 1 : me.d[i - 1] }); out[k] = L; }); return tidy(out);
  }
  async function submit(me) {
    for (let n = 0; n < 10; n++) {
      const { data, at } = await read(), next = merge(data, me);
      if (!live) { localStorage.setItem(LOCAL, JSON.stringify(next)); return next; }
      /* 읽은 뒤 다른 친구가 먼저 올렸으면 덮어쓰지 않고 다시 읽어서 합침 */
      const r = await call(BASE + ':commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{ update: { name: DOC, fields: encF(next) }, currentDocument: at ? { updateTime: at } : { exists: false } }] }) });
      if (r.ok) return next;
      const t = await r.text(); if (!(r.status === 409 || r.status === 429 || r.status === 503 || /FAILED_PRECONDITION|ABORTED/.test(t))) throw new Error('HTTP ' + r.status);
      await new Promise(ok => setTimeout(ok, 200 + Math.random() * 500 * (n + 1)));
    }
    throw new Error('busy');
  }
  window.IJ_RANK = { battle, title, read: () => read().then(r => r.data), submit, live, merge, tidy, MUL };
})();
