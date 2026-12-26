/* ===== 몬수디 게임 규칙 =====
   화면과 상관없는 규칙(시간, 적군, 공격, 상점, 조합, 점수)만 들어 있어요.
   밸런스를 고칠 때는 아래 CFG 숫자만 바꾸면 돼요. */
(function(root){
  var CFG = {
    STAGES: 10,
    PREP: 30, BATTLE: 30,           // 준비 30초 + 전투 30초
    ENEMIES: 66, SPAWN_GAP: .3,     // 20초 동안 0.3초에 하나씩
    WALK: 10.3,                     // 적이 길 끝까지 가는 시간(초). 느려지거나 기절하면 더 걸려요
    QUIZ: 10,                       // 한 스테이지(1분)에 푸는 문제 수
    HEARTS: 10, BOSS_HEARTS: 5,     // 성의 하트, 대장이 성에 닿으면 줄어드는 하트
    GOLD: 10,                       // 정답 하나에 받는 골드
    STRONG: 1.5, WEAK: 0.6,         // 상성이 좋을 때 / 나쁠 때 공격력 배수
    POWER: [0, 10, 23, 52, 115, 250],      // 등급별 공격력: 브론즈 → 다이아
    SPEED: [0, 1, 1.25, 1.55, 1.9, 2.3],   // 등급별 공격 속도 배수. 적이 떼로 오니 등급이 오르면 더 자주 때려요
    /* 속성별 스킬. hit = 한 번 맞힐 때 공격력 배수, cd = 공격 간격(초), fly = 날아가는 시간, show = 맞은 뒤 그림이 남는 시간 */
    SKILL: {
      fire:     { hit: .7,  cd: .8,  fly: .16, show: .26, burn: .22, burnTime: 3 },      // 화상: 3초 동안 1초마다 공격력 × burn
      water:    { hit: .45, cd: .5,  fly: .16, show: .24, slow: .5, slowTime: 1.5 },    // 느려짐: 속도 × slow
      grass:    { hit: .35, cd: .3,  fly: .09, show: .13 },                             // 가장 빠른 공격
      electric: { hit: .7,  cd: 1.05, fly: .06, show: .24, chain: .35, chainRange: 170 }, // 감전: 앞뒤 적에게도 공격력 × chain 배
      earth:    { hit: 2.9, cd: 1.5, fly: .5,  show: 0,   stun: .9, stunRest: .8 }     // 기절, 깨어난 뒤 stunRest초는 다시 기절하지 않음
    },
    RANGE: 275,
    HP: [0, 3, 6, 10, 18, 29, 42, 60, 80, 102, 115],   // 스테이지별 적 체력
    BOSS_HP: 2500,
    BOX: [
      { grade: 1, name: '브론즈 상자', price: 20, from: 1 },
      { grade: 2, name: '실버 상자',   price: 38, from: 4 },
      { grade: 3, name: '골드 상자',   price: 72, from: 7 }
    ],
    SCORE: { answer: 100, kill: 6, boss: 1000, mon: [0, 10, 50, 200, 600, 2000] }
  };

  var ELEMENTS = {
    fire:     { name: '불',   emoji: '🔥', hex: '#ff6b47', beats: 'grass', skill: '불 뿜기', desc: '맞은 적이 3초 동안 화상을 입어요' },
    grass:    { name: '풀',   emoji: '🌿', hex: '#3fbf7f', beats: 'earth', skill: '풀 채찍', desc: '약하지만 아주 빠르게 때려요' },
    earth:    { name: '대지', emoji: '🪨', hex: '#b67c46', beats: 'electric', skill: '바위 던지기', desc: '느리지만 가장 세고, 적을 잠깐 기절시켜요' },
    electric: { name: '전기', emoji: '⚡', hex: '#f2b90c', beats: 'water', skill: '번개 감전', desc: '앞뒤에 있는 적까지 함께 감전돼요' },
    water:    { name: '물',   emoji: '💧', hex: '#3a9ff5', beats: 'fire', skill: '물대포', desc: '약하지만 적을 느리게 만들어요' }
  };
  var EL = ['fire', 'grass', 'earth', 'electric', 'water'];
  var RANKS = [null,
    { name: '브론즈', color: '#cd7f32' }, { name: '실버', color: '#9fabbd' }, { name: '골드', color: '#f0b400' },
    { name: '플래티넘', color: '#35bfb0' }, { name: '다이아', color: '#9a6bff' }];

  /* 몬조운의 몬스터 65종 (브론즈 5 + 실버~다이아 15종씩) */
  var STARTER = { fire: ['hamster', '불씨햄찌'], water: ['otter', '방울수달'], grass: ['bunny', '새싹토끼'], electric: ['squirrel', '찌릿다람쥐'], earth: ['turtle', '몽돌거북'] };
  var POOL = {
    2: [['puppy', '멍멍이'], ['kitten', '야옹이'], ['owl', '부엉이']],
    3: [['fox', '꼬리여우'], ['redpanda', '레서판다'], ['fawn', '꽃사슴']],
    4: [['unicorn', '아기유니콘'], ['pegacat', '날개냥'], ['griffin', '아기그리폰']],
    5: [['dragon', '아기드래곤'], ['ninetail', '구미호'], ['phoenix', '아기봉황']]
  };
  var ADJ = { fire: '불씨', water: '방울', grass: '새싹', electric: '찌릿', earth: '몽돌' };

  function pick(l){ return l[Math.floor(Math.random() * l.length)]; }
  function shuffle(l){ l = l.slice(); for(var i = l.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } return l; }
  function mult(att, def){
    if(ELEMENTS[att].beats === def) return CFG.STRONG;
    if(ELEMENTS[def].beats === att) return CFG.WEAK;
    return 1;
  }
  function strongAgainst(el){ return EL.filter(function(e){ return ELEMENTS[e].beats === el; })[0]; }

  /* ---------- 길 (맵 그림 1280×720 기준) ---------- */
  var SEG = [
    { x0: -50, y: 128, x1: 1040, len: 1090 },
    { cx: 1040, cy: 244, r: 116, dir: 1, len: Math.PI * 116 },
    { x0: 1040, y: 360, x1: 245, len: 795 },
    { cx: 245, cy: 478, r: 118, dir: -1, len: Math.PI * 118 },
    { x0: 245, y: 596, x1: 1140, len: 895 }
  ];
  var PATH_LEN = SEG.reduce(function(s, g){ return s + g.len; }, 0);
  function pos(d){
    for(var i = 0; i < SEG.length; i++){
      var g = SEG[i];
      if(d <= g.len || i === SEG.length - 1){
        var k = Math.min(1, d / g.len);
        if(g.r){ var a = -Math.PI / 2 + Math.PI * k; return { x: g.cx + g.dir * Math.cos(a) * g.r, y: g.cy + Math.sin(a) * g.r, left: g.dir > 0 ? k > .5 : k < .5 }; }
        return { x: g.x0 + (g.x1 - g.x0) * k, y: g.y, left: g.x1 < g.x0 };
      }
      d -= g.len;
    }
  }
  var SLOTS = [[300, 245], [460, 245], [620, 245], [780, 245], [940, 245], [340, 478], [500, 478], [660, 478], [820, 478], [980, 478]]
    .map(function(p){ return { x: p[0], y: p[1] }; });

  /* ---------- 게임 한 판 ---------- */
  function Game(grade, emit){
    this.grade = grade; this.emit = emit || function(){};
    this.stage = 0; this.phase = 'prep'; this.left = CFG.PREP;
    this.gold = 0; this.hearts = CFG.HEARTS; this.over = false; this.clear = false;
    this.mons = []; this.slots = SLOTS.map(function(){ return null; });
    this.enemies = []; this.shots = [];
    this.nextId = 1; this.recent = [];
    this.stat = { solved: 0, correct: 0, kills: 0, boss: 0, best: 0, bestMon: null, made: [0, 0, 0, 0, 0, 0], answerPts: 0, killPts: 0, monPts: 0 };
    // 다섯 속성이 두 번씩, 같은 속성이 이어지지 않게
    var a = shuffle(EL), b; do { b = shuffle(EL); } while(b[0] === a[4]);
    this.order = a.concat(b);
    this.nextStage();
  }
  var P = Game.prototype;
  Object.defineProperty(P, 'score', { get: function(){ return this.stat.answerPts + this.stat.killPts + this.stat.monPts; } });

  P.elementOf = function(stage){ return this.order[stage - 1]; };
  P.nextStage = function(){
    this.stage++; this.phase = 'prep'; this.left = CFG.PREP;
    this.element = this.elementOf(this.stage);
    this.enemies = []; this.shots = []; this.spawned = 0;
    this.quizLeft = CFG.QUIZ; this.quiz = null;
    this.newQuiz();
    this.emit('stage');
  };
  P.newQuiz = function(){
    this.quiz = this.quizLeft > 0 ? root.MonQuiz.next(this.grade, this.recent) : null;
    this.emit('quiz');
  };
  /* 답 내기: 맞았는지 돌려주고, 다음 문제는 화면이 newQuiz()로 불러요 */
  P.answer = function(text){
    if(this.over || !this.quiz) return null;
    var ok = root.MonQuiz.check(this.quiz, text);
    this.quizLeft--; this.stat.solved++;
    if(ok){ this.stat.correct++; this.gold += CFG.GOLD; this.stat.answerPts += CFG.SCORE.answer; }
    this.quiz = null;
    return ok;
  };

  P.make = function(grade, el){
    el = el || pick(EL);
    var s = grade === 1 ? STARTER[el] : pick(POOL[grade]);
    return { id: this.nextId++, grade: grade, el: el, art: el + '-' + s[0], name: grade === 1 ? s[1] : ADJ[el] + s[1], cd: 0 };
  };
  P.gain = function(m, slot){
    this.mons.push(m);
    this.stat.made[m.grade]++; this.stat.monPts += CFG.SCORE.mon[m.grade];
    if(m.grade > this.stat.best){ this.stat.best = m.grade; this.stat.bestMon = m; }
    if(slot == null || slot < 0) slot = this.slots.indexOf(null);
    if(slot >= 0) this.slots[slot] = m;                 // 빈자리가 있으면 바로 출전
    return m;
  };
  P.canBuy = function(i){ var b = CFG.BOX[i]; return !this.over && this.stage >= b.from && this.gold >= b.price; };
  P.buy = function(i){
    if(!this.canBuy(i)) return null;
    this.gold -= CFG.BOX[i].price;
    return this.gain(this.make(CFG.BOX[i].grade));
  };
  P.find = function(id){ return this.mons.filter(function(m){ return m.id === id; })[0] || null; };
  P.slotOf = function(m){ return this.slots.indexOf(m); };
  P.canMix = function(a, b){ return !!a && !!b && a !== b && a.grade === b.grade && a.grade < 5 && !this.over; };
  /* 조합: 같은 등급 둘 → 한 등급 위, 실패 없음. 속성은 둘 중 하나를 물려받아요(몬조운과 같음) */
  P.mix = function(a, b){
    if(!this.canMix(a, b)) return null;
    var sa = this.slotOf(a), sb = this.slotOf(b);
    if(sa >= 0) this.slots[sa] = null;
    if(sb >= 0) this.slots[sb] = null;
    this.mons = this.mons.filter(function(m){ return m !== a && m !== b; });
    return this.gain(this.make(a.grade + 1, Math.random() < .5 ? a.el : b.el), sa >= 0 ? sa : sb);
  };
  P.place = function(m, slot){
    var from = this.slotOf(m), other = this.slots[slot];
    if(from === slot) return;
    this.slots[slot] = m;
    if(from >= 0) this.slots[from] = other;
  };
  P.power = function(m){ return CFG.POWER[m.grade] * mult(m.el, this.element); };
  /* 자동 배치: 이번 적에게 가장 센 몬스터부터 */
  P.autoPlace = function(){
    var g = this, best = this.mons.slice().sort(function(a, b){ return g.power(b) - g.power(a); }).slice(0, SLOTS.length);
    var order = [2, 7, 1, 6, 3, 8, 0, 5, 4, 9];
    this.slots = SLOTS.map(function(){ return null; });
    best.forEach(function(m, i){ g.slots[order[i]] = m; });
  };

  P.spawn = function(){
    this.spawned++;
    var boss = this.stage === CFG.STAGES && this.spawned === CFG.ENEMIES;
    var hp = boss ? CFG.BOSS_HP : CFG.HP[this.stage];
    this.enemies.push({ id: this.nextId++, boss: boss, el: this.element, hp: hp, max: hp, d: 0, coming: 0, hit: 0, slow: 0, stun: 0, stunRest: 0, burn: 0, burnDmg: 0, burnTick: 0, shock: 0, seed: Math.random() * 6 });
  };
  P.hurt = function(e, dmg, k, kind){
    if(e.dead) return;
    e.hp -= dmg; e.hit = .18;
    this.emit('hit', { e: e, dmg: dmg, k: k, kind: kind });
    if(e.hp <= 0){
      e.dead = true; this.stat.kills++;
      if(e.boss) this.stat.boss = 1;
      this.stat.killPts += e.boss ? CFG.SCORE.boss : CFG.SCORE.kill;
      this.emit('kill', e);
    }
  };
  /* 공격이 적에게 닿은 순간: 피해를 주고 속성별 효과를 걸어요. 대장은 느려지거나 기절하지 않아요 */
  P.land = function(s){
    var g = this, e = s.e, K = CFG.SKILL[s.el];
    e.coming -= s.dmg;
    this.emit('land', s);
    if(e.dead) return;
    if(s.el === 'water' && !e.boss) e.slow = K.slowTime;
    if(s.el === 'earth' && !e.boss && e.stunRest <= 0){ e.stun = K.stun; e.stunRest = K.stun + K.stunRest; }
    if(s.el === 'fire'){
      if(e.burn <= 0) e.burnTick = 1;
      e.burnDmg = Math.max(e.burn > 0 ? e.burnDmg : 0, CFG.POWER[s.grade] / CFG.SPEED[s.grade] * K.burn * s.k); e.burn = K.burnTime;
    }
    if(s.el === 'electric'){
      var front = null, back = null;
      this.enemies.forEach(function(o){
        if(o === e || o.dead || o.x == null || Math.hypot(o.x - e.x, o.y - e.y) > K.chainRange) return;
        if(o.d >= e.d){ if(!front || o.d < front.d) front = o; } else if(!back || o.d > back.d) back = o;
      });
      e.shock = .3;
      [front, back].forEach(function(o){ if(!o) return; o.shock = .3; g.emit('chain', { a: e, b: o }); g.hurt(o, s.dmg * K.chain, s.k, 'chain'); });
    }
    this.hurt(e, s.dmg, s.k, s.el);
  };
  P.update = function(dt){
    if(this.over) return;
    this.left -= dt;
    if(this.phase === 'prep'){
      if(this.left <= 0){ this.phase = 'battle'; this.left += CFG.BATTLE; this.emit('battle'); }
      return;
    }
    var g = this, t = CFG.BATTLE - this.left, i;
    while(this.spawned < CFG.ENEMIES && t >= this.spawned * CFG.SPAWN_GAP) this.spawn();
    for(i = 0; i < this.enemies.length; i++){
      var e = this.enemies[i];
      if(e.dead) continue;
      if(e.stun <= 0) e.d += PATH_LEN / CFG.WALK * (e.slow > 0 ? CFG.SKILL.water.slow : 1) * dt;
      e.hit = Math.max(0, e.hit - dt); e.slow -= dt; e.stun -= dt; e.stunRest -= dt; e.shock -= dt;
      if(e.burn > 0){
        e.burn -= dt; e.burnTick -= dt;
        if(e.burnTick <= 1e-6){ e.burnTick += 1; this.hurt(e, e.burnDmg, 1, 'burn'); }
      }
      var p = pos(e.d); e.x = p.x; e.y = p.y; e.left = p.left;
      if(!e.dead && e.d >= PATH_LEN){
        e.dead = true; this.hearts = Math.max(0, this.hearts - (e.boss ? CFG.BOSS_HEARTS : 1));
        this.emit('leak', e);
        if(this.hearts <= 0) return this.finish(false);
      }
    }
    this.slots.forEach(function(m, s){
      if(!m) return;
      m.cd -= dt;
      if(m.cd > 0) return;
      var best = null, S = SLOTS[s];
      g.enemies.forEach(function(e){
        if(e.dead || e.hp - e.coming <= 0) return;
        if(Math.hypot(e.x - S.x, e.y - S.y) > CFG.RANGE) return;
        if(!best || e.d > best.d) best = e;
      });
      if(!best){ m.cd = 0; return; }
      var K = CFG.SKILL[m.el]; m.cd = K.cd / CFG.SPEED[m.grade];
      var k = mult(m.el, best.el), dmg = CFG.POWER[m.grade] / CFG.SPEED[m.grade] * K.hit * k;
      best.coming += dmg;
      g.shots.push({ x: S.x, y: S.y - 24, tx: best.x, ty: best.y - 26, e: best, el: m.el, grade: m.grade, dmg: dmg, k: k, t: 0, fly: K.fly, show: K.show, flip: Math.random() < .5 });
      g.emit('shoot', { slot: s, m: m, e: best });
    });
    this.shots.forEach(function(s){
      s.t += dt;
      if(!s.e.dead){ s.tx = s.e.x; s.ty = s.e.y - 26; }   // 적을 따라가요
      if(!s.landed && s.t >= s.fly){ s.landed = true; g.land(s); }
    });
    this.shots = this.shots.filter(function(s){ return s.t < s.fly + s.show; });
    this.enemies = this.enemies.filter(function(e){ return !e.dead; });
    if(this.left <= 0){
      if(this.stage >= CFG.STAGES) this.finish(true);
      else this.nextStage();
    }
  };
  P.finish = function(clear){ this.over = true; this.clear = clear; this.quiz = null; this.emit('over'); };

  root.Monsudi = { CFG: CFG, ELEMENTS: ELEMENTS, EL: EL, RANKS: RANKS, SLOTS: SLOTS, Game: Game, mult: mult, strongAgainst: strongAgainst, pos: pos, PATH_LEN: PATH_LEN };
})(typeof window !== 'undefined' ? window : globalThis);
