/* 마을 키우기 엔진: 화면과 분리된 순수 규칙과 수치.
   브라우저(window.Engine)와 Node(require) 모두에서 동작합니다. 밸런스 조정은 이 파일의 상수만 바꾸면 됩니다. */
(function (G) {
  'use strict';
  const QUIZ = (typeof module !== 'undefined' && module.exports) ? require('./quiz.js') : G.QUIZ;

  const N = 12;
  const MAP = ['mmmffggwggss', 'momffggwggss', 'mmofgggwgggs', 'fmfgggwwgggs', 'ffggggwgglgs', 'fgggggwggggs',
    'ggggggwggggs', 'glgggwwggggs', 'fggggwgggfgs', 'ffgggwggffgs', 'ffggwwggfgss', 'fffgwggggsss'];
  const TERRAIN = { g: '평지', f: '숲', m: '산', w: '강', s: '바다', o: '광맥(석탄·철)', l: '유전' };
  const LEVELS = [{ lv: 1, n: '작은 마을', pop: 0 }, { lv: 2, n: '마을', pop: 300 }, { lv: 3, n: '큰 마을', pop: 800 },
    { lv: 4, n: '도시형 마을', pop: 1500 }, { lv: 5, n: '최우수 후보', pop: 2000 }];
  const DIFF = {
    easy: { n: '쉬움', money: 2200, pollFail: 120, maxYear: 65 },
    normal: { n: '보통', money: 1500, pollFail: 100, maxYear: 60 },
    hard: { n: '어려움', money: 1000, pollFail: 100, maxYear: 55 }
  };
  const RULE = { pollWarn: 70, deficitLimit: 3, exc: { years: 5, happy: 80, poll: 20, energy: 300, pop: 2000 }, rpBase: 20, investMax: 600 };
  const PRICE = { iron: 30, wood: 12, food: 4 };
  const FUEL = { coal: { n: '석탄', total: 400 }, oil: { n: '석유', total: 220 }, gas: { n: '천연가스', total: 180 } };

  /* 건물. cost 코인, ci/cw 철·목재, up 연 유지비, cap 주민 수용, en 에너지, em 연 오염, cl 연 정화,
     fuel/fc 연료와 연 연료비, food/pi/pw 식량·철·목재 생산, on 지을 수 있는 땅, lv 필요한 마을 레벨, kind 분류 */
  const B = {
    hall: { n: '마을회관', kind: 'base', cost: 0, cap: 60, on: [], d: '마을의 중심. 정부 요청이 이곳으로 와요.' },
    house: { n: '주택', kind: 'home', cost: 60, cw: 2, up: 1, cap: 40, on: ['g'], lv: 1, d: '주민 40명이 살 수 있어요. 목재가 필요해요.' },
    apt: { n: '아파트', kind: 'home', cost: 220, ci: 3, cw: 2, up: 4, cap: 150, on: ['g'], lv: 3, d: '주민 150명이 살 수 있어요.' },
    farm: { n: '농장', kind: 'res', cost: 50, up: 1, food: 6, on: ['g'], lv: 1, water: 1, d: '강이나 지하수의 물로 농사를 지어 식량 6을 얻어요. 콩·옥수수는 바이오 에너지의 원료도 돼요.' },
    well: { n: '지하수 관정', kind: 'res', cost: 40, up: 1, on: ['g'], lv: 1, d: '땅속 지하수를 끌어올려 주변 2칸의 농장에 물을 대요.' },
    mine: { n: '광산', kind: 'res', cost: 100, up: 3, pi: 3, em: 0.3, on: ['o'], lv: 1, d: '땅속에서 철 3을 캐요. 석탄도 캐서 석탄 발전소 연료비가 절반이 돼요.' },
    lumber: { n: '벌목장', kind: 'res', cost: 40, up: 1, pw: 3, food: 2, on: ['f'], lv: 1, d: '숲에서 목재 3과 열매 2를 얻어요. 대신 그 숲의 공기 정화 능력이 줄어요.' },
    oilwell: { n: '유정', kind: 'res', cost: 150, up: 4, em: 0.3, on: ['l'], lv: 1, d: '석유를 뽑아 석유 발전소 연료비가 절반이 돼요.' },
    factory: { n: '석유화학 공장', kind: 'life', cost: 180, ci: 2, up: 6, em: 0.6, on: ['g'], lv: 2, d: '석유로 플라스틱과 섬유(바지 등)를 만들어요. 생활용품으로 행복 +5, 세금 +25. 전기 8을 써요.' },
    park: { n: '공원', kind: 'life', cost: 80, up: 2, cl: 0.3, on: ['g'], lv: 1, d: '행복 +3(4곳까지), 공기 정화 0.3.' },
    coal: { n: '석탄 화력발전소', kind: 'fossil', cost: 120, ci: 2, up: 5, fuel: 'coal', fc: 10, en: 40, em: 2.0, on: ['g'], lv: 1, d: '싸고 강력하지만 오염이 가장 많아요.' },
    oilp: { n: '석유 화력발전소', kind: 'fossil', cost: 160, ci: 2, up: 6, fuel: 'oil', fc: 14, en: 50, em: 1.6, on: ['g'], lv: 1, d: '석유를 태워 전기를 만들어요. 석유는 약 50년이면 부족해져요.' },
    gas: { n: '천연가스 발전소', kind: 'fossil', cost: 220, ci: 3, up: 7, fuel: 'gas', fc: 15, en: 55, em: 1.2, on: ['g'], lv: 2, d: '화석연료 중 오염이 적은 편이에요.' },
    solar: { n: '태양광 발전소', kind: 'renew', cost: 300, up: 16, en: 25, on: ['g'], lv: 3, d: '태양의 빛과 열로 전기를 만들어요. 맑은 해에 더 많이 만들어요.' },
    wind: { n: '풍력 발전소', kind: 'renew', cost: 350, ci: 4, up: 18, en: 30, on: ['g', 'm'], lv: 3, d: '바람으로 전기를 만들어요. 산에도 지을 수 있어요.' },
    hydro: { n: '수력 발전소', kind: 'renew', cost: 500, ci: 3, up: 20, en: 45, on: ['w'], lv: 3, d: '높은 곳의 물이 떨어지는 힘을 이용해요. 강 위에 지어요.' },
    bio: { n: '바이오 에너지 발전소', kind: 'renew', cost: 250, up: 14, en: 22, em: 0.3, on: ['g'], lv: 3, d: '콩·옥수수 같은 농작물로 에너지를 얻어요. 식량 4를 써요.' },
    geo: { n: '지열 발전소', kind: 'renew', cost: 550, ci: 3, up: 24, en: 45, on: ['m'], lv: 4, d: '땅속의 열을 이용해요. 산에 지어요.' },
    ocean: { n: '해양 발전소', kind: 'renew', cost: 550, ci: 4, up: 24, en: 40, on: ['s'], lv: 4, coast: 1, d: '밀물과 썰물, 파도를 이용해요. 육지와 맞닿은 바다에 지어요.' },
    light: { n: '태양광 가로등', kind: 'small', cost: 60, up: 1, en: 3, on: ['g'], lv: 3, d: '에너지 자립 시설. 행복 +1(5개까지).' },
    bwind: { n: '건물 사이 풍력', kind: 'small', cost: 90, up: 2, en: 6, on: ['g'], lv: 3, nearHome: 1, d: '에너지 자립 시설. 주택·아파트 바로 옆 바람길에 지어요.' },
    biogas: { n: '바이오가스 시설', kind: 'small', cost: 120, up: 3, en: 8, cl: 0.2, on: ['g'], lv: 3, nearFarm: 1, d: '에너지 자립 시설. 농장 옆에서 가축 분뇨·음식물로 가스를 만들어요.' },
    cleaner: { n: '대기 정화 시설', kind: 'life', cost: 300, up: 10, cl: 1.2, on: ['g'], lv: 4, d: '공기를 깨끗하게 해요(2곳까지 효과).' },
    fusion: { n: '인공태양(핵융합)', kind: 'future', cost: 1000, ci: 10, up: 5, en: 150, on: ['g'], d: '친환경 무한에너지 1. 재생에너지 발전소 5곳 이상이 필요해요.' },
    space: { n: '우주 태양광 기지', kind: 'future', cost: 1000, ci: 10, up: 5, en: 150, on: ['g'], d: '친환경 무한에너지 2. 태양광 발전소 3곳 이상이 필요해요.' },
    photo: { n: '인공광합성 수소 공장', kind: 'future', cost: 1000, ci: 10, up: 5, en: 150, on: ['g'], d: '친환경 무한에너지 3. 바이오 발전소 2곳과 수력 발전소 1곳이 필요해요.' }
  };
  const FUTURE = ['fusion', 'space', 'photo'];
  const R = {
    ess: { n: '차세대 에너지 저장장치(ESS)', rp: 250, d: '재생에너지 출력 +20%. 무한에너지 연구의 기초.' },
    fusion: { n: '인공태양(핵융합)', rp: 650, d: '인공태양 발전소 건설 가능' },
    space: { n: '우주 태양광', rp: 650, d: '우주 태양광 기지 건설 가능' },
    photo: { n: '인공광합성 수소', rp: 650, d: '인공광합성 수소 공장 건설 가능' }
  };
  const RORDER = ['ess', 'fusion', 'space', 'photo'];
  const P = {
    save: { n: '에너지 절약 캠페인', up: 0, d: '에너지 수요 −15%, 행복 −3. 이용하는 양을 줄여요.' },
    biocar: { n: '옥수수 기름 자동차', up: 20, d: '자동차가 석유 대신 바이오 연료로 달려요. 자동차 석유 사용 0, 생활 오염 −40%. 바이오 발전소 1곳 필요.' },
    solarcook: { n: '태양열 조리 보급', up: 15, d: '가스레인지 대신 태양의 빛과 열로 요리해요. 생활 오염 −30%. 재생에너지 해금 필요.' }
  };
  const EVENTS = [
    { w: 45, n: '평범한 해', d: '특별한 일이 없어요.' },
    { w: 10, n: '가뭄', d: '강물이 줄어 수력 발전 −40%.', hydro: 0.6 },
    { w: 10, n: '바람이 약한 해', d: '풍력 발전 −50%.', wind: 0.5 },
    { w: 10, n: '맑은 해', d: '햇빛이 좋아 태양광 +25%.', solar: 1.25 },
    { w: 8, n: '국제 유가 폭등', d: '석유 연료비 ×1.5.', oilx: 1.5 },
    { w: 9, n: '풍년', d: '식량 +12.', food: 12 },
    { w: 8, n: '과학 박람회', d: '연구 +40RP.', rp: 40 }
  ];
  const SRC = { res: { n: '주민 질문', coin: 30 }, biz: { n: '기업 질문', coin: 80 }, gov: { n: '정부 요청', coin: 200, rp: 30 } };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rnd(st) { let t = (st.seed = (st.seed + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const tile = (st, x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? st.map[y][x] : null;
  function around(st, x, y, r, fn) { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (!dx && !dy) continue; const t = tile(st, x + dx, y + dy); if (t && fn(t)) return true; } return false; }
  function count(st) { const c = {}; for (const row of st.map) for (const t of row) if (t.b) c[t.b] = (c[t.b] || 0) + 1; return c; }
  function levelOf(pop) { let L = LEVELS[0]; for (const l of LEVELS) if (pop >= l.pop) L = l; return L; }

  function newGame(o) {
    o = o || {};
    const diff = DIFF[o.diff] ? o.diff : 'normal', D = DIFF[diff];
    const st = {
      v: 1, diff, rule: { pollFail: D.pollFail, maxYear: D.maxYear }, seed: (o.seed || (Date.now() & 0xffffff)) | 0,
      year: 1, money: D.money, pop: 100, happy: 55, poll: 10, mood: 0, iron: 6, wood: 8,
      map: MAP.map(r => r.split('').map(t => ({ t, b: null }))),
      res: { coal: { used: 0, total: FUEL.coal.total }, oil: { used: 0, total: FUEL.oil.total }, gas: { used: 0, total: FUEL.gas.total } },
      rpp: { ess: 0, fusion: 0, space: 0, photo: 0 }, done: {}, target: 'ess', invest: 0,
      pol: { save: false, biocar: false, solarcook: false },
      path: null, choice: null, choiceYear: 0, renewOn: false, maxLv: 1,
      deficit: 0, streak: 0, explored: 0, oilWarned: false, solved: {}, recent: [],
      quizzes: [], event: EVENTS[0], over: null, log: [], hist: [], last: null, news: []
    };
    const put = (b, x, y) => { st.map[y][x].b = b; };
    put('hall', 8, 6); put('house', 7, 5); put('house', 9, 5); put('house', 8, 7); put('coal', 10, 7); put('farm', 7, 6);
    spawnQuizzes(st);
    st.news.push({ k: 'start', t: '마을이 생겼어요', d: '처음에는 화석연료 발전소만 지을 수 있어요. 주민·기업·정부의 퀴즈를 풀어 자금을 모으고 마을을 키워 보세요.' });
    pushHist(st, calc(st));
    return st;
  }

  function fuelMult(st, f) { const r = st.res[f]; if (r.used >= r.total) return 6; const u = r.used / r.total; return 1 + 3 * u * u; }
  function costMult(st, b) {
    const k = B[b].kind;
    if (k === 'fossil') return st.path === 'fossil' ? 0.7 : (st.path ? 1.5 : 1);
    if ((k === 'renew' || k === 'small') && st.path === 'renew' && st.year < st.choiceYear + 10) return 0.7;
    return 1;
  }
  function costOf(st, b) {
    const d = B[b], coin = Math.round(d.cost * costMult(st, b));
    const bi = Math.max(0, (d.ci || 0) - st.iron), bw = Math.max(0, (d.cw || 0) - st.wood);
    return { coin, ci: d.ci || 0, cw: d.cw || 0, buy: bi * PRICE.iron + bw * PRICE.wood, total: coin + bi * PRICE.iron + bw * PRICE.wood };
  }
  function futureReady(st, b, c) {
    c = c || count(st);
    const renew = Object.keys(c).filter(k => B[k].kind === 'renew').reduce((s, k) => s + c[k], 0);
    if (b === 'fusion') return renew >= 5 ? '' : `재생에너지 발전소 5곳 필요 (지금 ${renew}곳)`;
    if (b === 'space') return (c.solar || 0) >= 3 ? '' : `태양광 발전소 3곳 필요 (지금 ${c.solar || 0}곳)`;
    if (b === 'photo') return ((c.bio || 0) >= 2 && (c.hydro || 0) >= 1) ? '' : `바이오 2곳·수력 1곳 필요 (지금 ${c.bio || 0}·${c.hydro || 0})`;
    return '';
  }
  /* 지금 이 건물을 지을 수 없는 이유(없으면 빈 문자열) */
  function lockReason(st, b) {
    const d = B[b];
    if (d.kind === 'base') return '지을 수 없어요';
    if (d.kind === 'future') {
      if (!st.done[b]) return `연구 필요: ${R[b].n}`;
      if (count(st)[b]) return '이미 지었어요';
      return futureReady(st, b);
    }
    if (d.lv > st.maxLv) return `${LEVELS[d.lv - 1].n}(인구 ${LEVELS[d.lv - 1].pop}) 필요`;
    if ((d.kind === 'renew' || d.kind === 'small') && !st.renewOn) return st.path === 'fossil' ? '화석연료 노선: 정책 탭에서 전환 필요' : '큰 마을(인구 800)이 되어 갈림길을 지나야 해요';
    return '';
  }
  function placeReason(st, b, x, y) {
    const d = B[b], t = tile(st, x, y);
    if (!t) return '지도 밖';
    if (t.b) return '이미 건물이 있어요';
    if (!d.on.includes(t.t)) return `${d.on.map(k => TERRAIN[k]).join('·')}에만 지을 수 있어요`;
    if (d.water && !(around(st, x, y, 1, q => q.t === 'w') || around(st, x, y, 2, q => q.b === 'well'))) return '강 옆이나 지하수 관정 2칸 안이어야 해요';
    if (d.coast && !around(st, x, y, 1, q => q.t !== 's')) return '육지와 맞닿은 바다여야 해요';
    if (d.nearHome && !around(st, x, y, 1, q => q.b === 'house' || q.b === 'apt')) return '주택이나 아파트 바로 옆이어야 해요';
    if (d.nearFarm && !around(st, x, y, 1, q => q.b === 'farm')) return '농장 바로 옆이어야 해요';
    return '';
  }
  function canBuild(st, b, x, y) {
    if (st.over) return '게임이 끝났어요';
    const l = lockReason(st, b); if (l) return l;
    if (x != null) { const p = placeReason(st, b, x, y); if (p) return p; }
    const c = costOf(st, b); if (c.total > st.money) return `돈이 부족해요 (${c.total}코인)`;
    return '';
  }
  function build(st, b, x, y) {
    const why = canBuild(st, b, x, y); if (why) return { ok: false, why };
    const c = costOf(st, b), d = B[b];
    st.money -= c.total; st.iron = Math.max(0, st.iron - (d.ci || 0)); st.wood = Math.max(0, st.wood - (d.cw || 0));
    st.map[y][x].b = b;
    if (d.kind === 'future') {
      const c2 = count(st), have = FUTURE.filter(k => c2[k]).length;
      if (have >= 3) finish(st, 'win', 'tech');
    }
    return { ok: true, cost: c };
  }
  function demolish(st, x, y) {
    const t = tile(st, x, y); if (!t || !t.b || t.b === 'hall' || st.over) return { ok: false };
    const refund = Math.round(B[t.b].cost * 0.3); st.money += refund; t.b = null;
    const cap = calc(st).cap; if (st.pop > cap) st.pop = cap;
    return { ok: true, refund };
  }

  /* 한 해의 모든 수치 계산 (미리보기와 정산에 같이 씀) */
  function calc(st) {
    const c = count(st), k = n => c[n] || 0, ev = st.event || {};
    let forest = 0; for (const row of st.map) for (const t of row) if (t.t === 'f') forest += t.b === 'lumber' ? 0.3 : 1;
    const foodProd = k('farm') * 6 + k('lumber') * 2 + (ev.food || 0);
    const bioNeed = k('bio') * 4, forBio = Math.min(bioNeed, foodProd), bioF = bioNeed ? forBio / bioNeed : 1;
    const foodLeft = foodProd - forBio, foodNeed = Math.ceil(st.pop / 40);
    const foodShort = Math.max(0, foodNeed - foodLeft), foodSur = Math.max(0, foodLeft - foodNeed);
    const ess = st.done.ess ? 1.2 : 1;
    let prod = 0, renewE = 0, fossilE = 0, em = 0, up = 0, fuelCost = 0, cap = 0;
    const by = {};
    for (const b in c) {
      const d = B[b], n = c[b];
      up += (d.up || 0) * n; em += (d.em || 0) * n; cap += (d.cap || 0) * n;
      if (d.fuel) { let f = d.fc * fuelMult(st, d.fuel); if ((d.fuel === 'coal' && c.mine) || (d.fuel === 'oil' && c.oilwell)) f *= 0.5; if (d.fuel === 'oil') f *= ev.oilx || 1; fuelCost += f * n; }
      if (!d.en) continue;
      let e = d.en * n;
      if (d.kind === 'renew' || d.kind === 'small') {
        e *= ess;
        if (b === 'hydro') e *= ev.hydro || 1;
        if (b === 'wind' || b === 'bwind') e *= ev.wind || 1;
        if (b === 'solar' || b === 'light') e *= ev.solar || 1;
        if (b === 'bio') e *= 0.5 + 0.5 * bioF;
        renewE += e;
      } else if (d.kind === 'future') renewE += e; else fossilE += e;
      by[b] = e; prod += e;
    }
    const demand = st.pop / 10 * (st.pol.save ? 0.85 : 1) + k('factory') * 8;
    const r = demand ? prod / demand : 9;
    let popEm = st.pop / 1500; if (st.pol.biocar) popEm *= 0.6; if (st.pol.solarcook) popEm *= 0.7;
    em += popEm;
    const cl = 2 + forest * 0.1 + Math.min(k('park'), 5) * 0.3 + Math.min(k('cleaner'), 2) * 1.2 + k('biogas') * 0.2;
    const share = prod ? renewE / prod : 0;
    const futureN = FUTURE.filter(b => c[b]).length;
    const hp = [
      ['기본', 50], ['공원', Math.min(k('park'), 4) * 3], ['생활용품(플라스틱·섬유)', Math.min(k('factory'), 2) * 5],
      ['태양광 가로등', Math.min(k('light'), 5)], ['깨끗한 에너지 자부심', Math.round(share * 15)], ['무한에너지', futureN * 4],
      ['전기 공급', r >= 1.1 ? 5 : r >= 1 ? 2 : -Math.round(5 + 25 * (1 - r))], ['환경오염', -Math.round(st.poll * 0.5)],
      ['절약 캠페인', st.pol.save ? -3 : 0], ['퀴즈 분위기', Math.round(st.mood)]
    ].filter(x => x[1]);
    const hTarget = clamp(hp.reduce((s, x) => s + x[1], 0), 0, 100);
    const pol = Object.keys(P).filter(p => st.pol[p]).reduce((s, p) => s + P[p].up, 0);
    const inc = [
      ['세금', Math.round(st.pop * 0.35 * (st.happy / 50))], ['공장 수익', k('factory') * 25],
      ['남는 전기 판매', r > 1 ? Math.round((Math.min(prod, demand * 1.5) - demand) * 0.1) : 0], ['남는 식량 판매', foodSur]
    ].filter(x => x[1]);
    // 수요의 1.5배를 넘는 전기는 쓸 곳도 저장할 곳도 없어 관리비만 들어요(ESS가 있으면 절반)
    const over = Math.max(0, prod - demand * 1.5 - 20), overCost = Math.round(over * (st.done.ess ? 0.5 : 1));
    const exp = [
      ['시설 유지비', Math.round(up)], ['연료비', Math.round(fuelCost)], ['미래과학 연구비(의무 20)', RULE.rpBase + st.invest],
      ['정책 비용', pol], ['식량 수입', foodShort * PRICE.food], ['남는 전기 과부하 관리비', overCost]
    ].filter(x => x[1]);
    const net = inc.reduce((s, x) => s + x[1], 0) - exp.reduce((s, x) => s + x[1], 0);
    const use = { coal: k('coal'), oil: k('oilp') + k('factory') * 0.5 + (st.pol.biocar ? 0 : st.pop / 500), gas: k('gas') };
    return {
      c, prod: Math.round(prod), renewE: Math.round(renewE), fossilE: Math.round(fossilE), demand: Math.round(demand), r, share, by,
      em: +em.toFixed(2), cl: +cl.toFixed(2), hTarget: Math.round(hTarget), hp, inc, exp, net, use,
      cap: cap, foodProd, foodNeed, foodShort, bioF, pi: k('mine') * 3, pw: k('lumber') * 3, rpGain: rpGain(st), futureN
    };
  }
  const rpGain = st => Math.round(5 * Math.sqrt(RULE.rpBase + st.invest));
  function addRP(st, amt) {
    while (amt > 0) {
      let t = st.target;
      if (!t || st.done[t]) t = st.target = RORDER.find(x => !st.done[x]) || null;
      if (!t) return;
      if (t !== 'ess' && !st.done.ess) t = 'ess';
      const need = R[t].rp - st.rpp[t], put = Math.min(need, amt);
      st.rpp[t] += put; amt -= put;
      if (st.rpp[t] >= R[t].rp) { st.done[t] = true; st.news.push({ k: 'research', t: `연구 완료: ${R[t].n}`, d: R[t].d }); }
    }
  }
  function excellentCheck(st, s) {
    const E = RULE.exc;
    return [
      ['인구 2,000명(최우수 후보)', st.pop >= E.pop], ['세금 등 순수입이 +', s.net > 0], [`행복도 ${E.happy} 이상`, st.happy >= E.happy],
      [`환경오염 ${E.poll} 이하`, st.poll <= E.poll], [`에너지 생산 ${E.energy} 이상, 수요 충족`, s.prod >= E.energy && s.prod >= s.demand]
    ];
  }
  function finish(st, kind, why) { if (!st.over) st.over = { kind, why, year: st.year }; }
  function pushHist(st, s) { st.hist.push({ y: st.year, pop: st.pop, happy: Math.round(st.happy), poll: Math.round(st.poll), money: Math.round(st.money), share: Math.round(s.share * 100), prod: s.prod, demand: s.demand }); }

  function endYear(st) {
    if (st.over) return null;
    if (st.choice === 'pending') return { blocked: 'choice' };
    const s = calc(st);
    const rep = { year: st.year, inc: s.inc, exp: s.exp, net: s.net, event: st.event, news: [] };
    st.news = [];
    st.money += s.net; st.iron += s.pi; st.wood += s.pw;
    for (const f in s.use) st.res[f].used = Math.min(st.res[f].total + 999, st.res[f].used + s.use[f]);
    st.poll = Math.max(0, st.poll + s.em - s.cl);
    st.happy = clamp(st.happy + (s.hTarget - st.happy) * 0.5, 0, 100);
    const before = st.pop;
    if (s.r >= 1 && st.happy >= 40) st.pop += Math.min(Math.max(0, s.cap - st.pop), Math.round(st.pop * 0.1 + 10));
    else if (s.r < 0.9 || st.happy < 30) st.pop = Math.max(50, Math.round(st.pop * 0.95));
    if (st.pop >= s.cap && before >= s.cap && s.r >= 1) st.news.push({ k: 'info', t: '집이 부족해요', d: '주민이 더 오고 싶어 해요. 주택이나 아파트를 지어 주세요.' });
    if (s.r < 1) st.news.push({ k: 'warn', t: '전기가 부족해요', d: `수요 ${s.demand} 중 ${s.prod}만 공급됐어요. 행복도가 떨어지고 주민이 떠나요.` });
    st.mood *= 0.5;
    addRP(st, s.rpGain + (st.event.rp || 0));
    // 패배 조건
    if (st.money < 0) { st.deficit++; st.news.push({ k: 'warn', t: `적자 경고 ${st.deficit}/${RULE.deficitLimit}`, d: '돈이 0보다 적어요. 3년 연속이면 마을이 파산해요.' }); } else st.deficit = 0;
    if (st.deficit >= RULE.deficitLimit) finish(st, 'lose', 'bankrupt');
    if (st.poll >= st.rule.pollFail) finish(st, 'lose', 'pollution');
    else if (st.poll >= RULE.pollWarn) st.news.push({ k: 'warn', t: '환경오염 경고', d: `오염이 ${Math.round(st.poll)}이에요. ${st.rule.pollFail}이 되면 주민들이 마을을 떠나 게임에서 져요.` });
    // 최우수 마을 심사
    const ec = excellentCheck(st, s);
    if (ec.every(x => x[1])) { st.streak++; st.news.push({ k: 'good', t: `최우수 마을 심사 통과 ${st.streak}/${RULE.exc.years}년`, d: '이대로 유지하면 최우수 마을이 돼요.' }); }
    else if (st.streak) { st.streak = 0; st.news.push({ k: 'warn', t: '최우수 연속 기록이 끊겼어요', d: ec.filter(x => !x[1]).map(x => x[0]).join(', ') }); }
    if (st.streak >= RULE.exc.years) finish(st, 'win', 'excellent');
    // 레벨업
    const L = levelOf(st.pop);
    if (L.lv > st.maxLv) {
      for (let lv = st.maxLv + 1; lv <= L.lv; lv++) st.news.push({ k: 'level', t: `${LEVELS[lv - 1].n}이 되었어요`, d: unlockText(lv) });
      st.maxLv = L.lv; st.govBonus = true;
      if (st.maxLv >= 3 && !st.path) st.choice = 'pending';
    }
    if (!st.oilWarned && st.res.oil.used >= st.res.oil.total * 0.7) {
      st.oilWarned = true;
      st.news.push({ k: 'warn', t: '석유가 바닥나고 있어요', d: '석유의 양은 정해져 있어 곧 부족해져요. 연료비가 계속 오를 거예요. 사용량을 줄이거나, 탐사로 새 자원을 찾거나, 재생에너지로 바꿔야 해요.' });
    }
    st.last = rep;
    st.year++;
    if (!st.over && st.year > st.rule.maxYear) finish(st, 'lose', 'time');
    // 새해 준비
    let w = rnd(st) * EVENTS.reduce((a, e) => a + e.w, 0); st.event = EVENTS.find(e => (w -= e.w) < 0) || EVENTS[0];
    spawnQuizzes(st);
    rep.news = st.news.slice();
    st.log.unshift({ y: rep.year, net: s.net, ev: rep.event.n, news: rep.news.map(n => n.t) }); st.log = st.log.slice(0, 40);
    pushHist(st, calc(st));
    return rep;
  }
  function unlockText(lv) {
    return ({
      2: '천연가스 발전소와 석유화학 공장(플라스틱·섬유)을 지을 수 있어요.',
      3: '아파트가 열렸어요. 그리고 중요한 갈림길: 화석연료를 계속 쓸까요, 재생에너지로 바꿀까요?',
      4: '지열·해양 발전소와 대기 정화 시설을 지을 수 있어요.',
      5: '최우수 마을 심사가 시작돼요. 조건을 5년 연속 지키면 승리!'
    })[lv] || '';
  }
  function choosePath(st, p) {
    if (st.choice !== 'pending') return false;
    st.path = p; st.choice = 'done'; st.choiceYear = st.year; st.renewOn = p === 'renew';
    return true;
  }
  function convert(st) {
    if (st.path !== 'fossil' || st.money < 300) return false;
    st.money -= 300; st.path = 'convert'; st.renewOn = true; return true;
  }
  function setPolicy(st, p, on) {
    if (on && p === 'biocar' && !count(st).bio) return '바이오 발전소가 1곳 있어야 해요';
    if (on && p === 'solarcook' && !st.renewOn) return '재생에너지가 해금되어야 해요';
    st.pol[p] = !!on; return '';
  }
  function trade(st, res, n) {
    const price = PRICE[res]; if (!price || res === 'food') return false;
    if (n > 0) { if (st.money < price * n) return false; st.money -= price * n; st[res] += n; }
    else { if (st[res] < -n) return false; st[res] += n; st.money += Math.round(price / 2) * -n; }
    return true;
  }
  function explore(st, f) {
    if (st.explored === st.year || st.money < 300 || st.over) return null;
    st.money -= 300; st.explored = st.year;
    const ok = rnd(st) < 0.4, add = { coal: 120, oil: 80, gas: 70 }[f];
    if (ok) st.res[f].total += add;
    return { ok, add, f };
  }

  /* 퀴즈 */
  function pickQuiz(st, src) {
    const pool = QUIZ.filter(q => q.s === src && !st.recent.includes(q.id));
    const fresh = pool.filter(q => !st.solved[q.id]);
    const from = fresh.length ? fresh : pool.length ? pool : QUIZ.filter(q => q.s === src);
    const q = from[Math.floor(rnd(st) * from.length)];
    st.recent.unshift(q.id); st.recent = st.recent.slice(0, 10);
    return q.id;
  }
  function spawnQuizzes(st) {
    st.quizzes = [];
    const spots = (fn) => { const a = []; st.map.forEach((row, y) => row.forEach((t, x) => { if (fn(t)) a.push([x, y]); })); return a; };
    const taken = new Set();
    const place = (src, cand) => {
      cand = cand.filter(p => !taken.has(p.join()));
      if (!cand.length) cand = spots(t => t.b === 'hall');
      const p = cand[Math.floor(rnd(st) * cand.length)]; taken.add(p.join());
      st.quizzes.push({ id: pickQuiz(st, src), src, x: p[0], y: p[1] });
    };
    const homes = spots(t => t.b === 'house' || t.b === 'apt');
    const nres = 1 + (rnd(st) < 0.5 ? 1 : 0);
    for (let i = 0; i < nres; i++) place('res', homes);
    if (st.year % 2 === 0) place('biz', spots(t => t.b && t.b !== 'hall' && t.b !== 'house' && t.b !== 'apt'));
    if (st.year % 5 === 0 || st.govBonus) { place('gov', spots(t => t.b === 'hall')); st.govBonus = false; }
  }
  const quizById = id => QUIZ.find(q => q.id === id);
  function answer(st, i, ans) {
    const z = st.quizzes[i]; if (!z) return null;
    const q = quizById(z.id);
    let ok;
    if (q.t === 'ox') ok = ans === q.a;
    else if (q.t === 'mc') ok = ans === q.a;
    else ok = Array.isArray(ans) && ans.length === q.a.length && q.a.every(v => ans.includes(v));
    const S = SRC[z.src], half = st.solved[q.id] ? 0.5 : 1, out = { ok, q, src: z.src, coin: 0, rp: 0, mood: 0, repeat: half < 1 };
    if (ok) {
      out.coin = Math.round(S.coin * half); st.money += out.coin;
      if (S.rp) { out.rp = Math.round(S.rp * half); addRP(st, out.rp); }
      if (z.src === 'res') { out.mood = 2; st.mood = Math.min(5, st.mood + 2); }
      st.solved[q.id] = true;
    } else if (z.src === 'res') { out.mood = -1; st.mood = Math.max(-5, st.mood - 1); }
    st.quizzes.splice(i, 1);
    return out;
  }

  const Engine = {
    N, TERRAIN, LEVELS, DIFF, RULE, PRICE, FUEL, B, R, RORDER, P, EVENTS, SRC, FUTURE, QUIZ,
    newGame, calc, count, costOf, canBuild, lockReason, placeReason, build, demolish, endYear, choosePath, convert,
    setPolicy, trade, explore, answer, quizById, levelOf, fuelMult, rpGain, excellentCheck, futureReady
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else G.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
