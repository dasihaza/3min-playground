/* 임진왜란: 난중일기 — 화면(제목, 캠페인 지도, 전투 조작, 퀴즈, 도감)과 소리 */
(function () {
  'use strict';
  const D = window.IJ_DATA, AT = window.IJ_ATLAS, { Game, View, T } = window.IJ;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const A = '../assets/imjin/';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  /* ── 저장 ── */
  const KEY = 'imjin-save-1';
  const save = Object.assign({ star: {}, opt: {}, quiz: {}, notes: [], diff: 1, all: false, mute: false, bgm: true, scores: Array(11).fill(0), sdiff: Array(11).fill(1), nick: '', rkey: '' }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 저장을 못 쓰는 환경 */ } };
  const merit = () => Math.min(30, Object.values(save.quiz).reduce((a, b) => a + b, 0));
  const stars = id => (save.star[id] ? 1 : 0) + (save.opt[id] ? 1 : 0) + (save.quiz[id] === 3 ? 1 : 0);
  /* 장 점수 = 가장 잘한 전투 점수 + 맞힌 퀴즈. 이긴 기록이 있어야 점수가 됨 (0번은 자유 대전, 종합에는 넣지 않음) */
  const R = window.IJ_RANK, esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), num = n => n.toLocaleString('ko-KR');
  /* 랭킹이 생기기 전에 이긴 장은 기본 점수(승리 1000, 추가 목표 300)를 한 번만 넣어 줌 */
  if (!(() => { try { return (JSON.parse(localStorage.getItem(KEY)) || {}).scores; } catch (e) { return 1; } })()) { D.missions.forEach(m => { if (save.star[m.id]) save.scores[m.id] = 1000 + (save.opt[m.id] ? 300 : 0); }); if (Object.keys(save.star).length) store(); }
  const chScore = id => save.scores[id] ? save.scores[id] + (id ? 100 * (save.quiz[id] || 0) : 0) : 0;
  const total = () => D.missions.reduce((a, m) => a + chScore(m.id), 0);
  const starHtml = n => '<span class="stars" aria-label="별 ' + n + '개">' + '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i></span>';

  /* ── 소리: 파일 없이 바로 만들어 냄 ── */
  const snd = {
    ac: null, last: {}, next: 0, step: 0, mood: 0,
    init() { if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ac = new C(); this.m = this.ac.createGain(); this.m.gain.value = save.mute ? 0 : .5; this.m.connect(this.ac.destination); const n = this.ac.sampleRate, b = this.nb = this.ac.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; setInterval(() => this.bgm(), 200); },
    tone(f, d, v, type, t, f2) { const a = this.ac, o = a.createOscillator(), g = a.createGain(); t = t || a.currentTime; o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(this.m); o.start(t); o.stop(t + d + .02); },
    noise(d, v, fq, t) { const a = this.ac, s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter(); t = t || a.currentTime; s.buffer = this.nb; f.type = 'lowpass'; f.frequency.setValueAtTime(fq, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, fq * .2), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f).connect(g).connect(this.m); s.start(t, Math.random() * .4); s.stop(t + d); },
    band(d, v, fq, q, t, at) { const a = this.ac, s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter(); t = t || a.currentTime; at = at || .002; s.buffer = this.nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = q; g.gain.setValueAtTime(.0008, t); g.gain.exponentialRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f).connect(g).connect(this.m); s.start(t, Math.random() * .4); s.stop(t + d + .02); },
    play(k) {
      if (!this.ac || save.mute) return; const n = this.ac.currentTime, gap = { shell: .12, arrow: .09, ball: .1, rocket: .3, clash: .12, hit: .2, chop: .13, build: .1, farm: .22, mine: .15, wave: 2.5 }[k] || .05; if (n - (this.last[k] || 0) < gap) return; this.last[k] = n;
      if (k === 'shell') { this.noise(.5, .32, 700); this.tone(95, .35, .3, 'sine', 0, 40); } else if (k === 'ball') this.noise(.16, .18, 1800); else if (k === 'arrow') this.noise(.09, .06, 4200); else if (k === 'rocket') this.noise(.7, .16, 2600);
      else if (k === 'clash') this.tone(900 + Math.random() * 500, .08, .035, 'square'); else if (k === 'drum') { for (let i = 0; i < 3; i++) { this.tone(130, .35, .5, 'sine', n + i * .16, 55); this.noise(.1, .1, 500, n + i * .16); } }
      else if (k === 'horn') { this.tone(196, .8, .12, 'sawtooth'); this.tone(294, 1, .1, 'sawtooth', n + .35); } else if (k === 'done') [392, 523, 659].forEach((f, i) => this.tone(f, .5, .13, 'triangle', n + i * .11)); else if (k === 'crumble') this.noise(1.1, .3, 420);
      else if (k === 'chop') { const p = .92 + Math.random() * .16; this.band(.07, .5, 1500 * p, 1.2); this.tone(210 * p, .13, .26, 'triangle', n, 95); this.tone(640 * p, .05, .07, 'sine', n); }          // 도끼: 쿵, 탁
      else if (k === 'build') { const p = (this.tok = !this.tok) ? 1 : 1.42; this.band(.035, .3, 2300 * p, 2); this.tone(480 * p, .075, .17, 'triangle', n, 400 * p); this.tone(1130 * p, .035, .05, 'sine', n); }   // 망치: 뚝, 딱
      else if (k === 'farm') { const p = .85 + Math.random() * .3; this.tone(125 * p, .09, .16, 'sine', n, 70); this.band(.24, .2, 620 * p, .8, n + .02, .06); this.band(.12, .05, 2600, .7, n + .05, .04); }     // 호미: 푹, 사각
      else if (k === 'mine') { const p = .94 + Math.random() * .12; [1720, 2790, 4130].forEach((f, i) => this.tone(f * p, .34 - i * .08, [.07, .045, .025][i], 'sine', n)); this.band(.04, .3, 3600, 1); this.tone(170, .07, .14, 'triangle', n, 90); }  // 곡괭이: 깡
      else if (k === 'wave') [[0, 1.9, .34, 760], [1.35, 2.3, .26, 620]].forEach(([t, d, v, f]) => { this.band(d, v, f, .5, n + t, d * .38); this.band(d * .8, v * .28, 2600, .5, n + t + .25, d * .4); });                      // 파도: 쏴아, 철썩
      else if (k === 'warn') [0, .3].forEach(d => { this.tone(147, .24, .22, 'sawtooth', n + d); this.tone(220, .24, .07, 'triangle', n + d); });
      else if (k === 'click') this.tone(520, .06, .06, 'triangle'); else if (k === 'order') this.tone(330, .09, .07, 'triangle'); else if (k === 'no') this.tone(150, .16, .09, 'square'); else if (k === 'alarm') { this.tone(240, .25, .16, 'square', n); this.tone(200, .35, .16, 'square', n + .27); } else if (k === 'page') this.noise(.18, .07, 3000);
      else if (k === 'win') [392, 440, 523, 659, 784].forEach((f, i) => this.tone(f, .9, .16, 'triangle', n + i * .17)); else if (k === 'lose') [330, 294, 220].forEach((f, i) => this.tone(f, .9, .14, 'triangle', n + i * .28));
    },
    bgm() { // 다섯 음(황·태·중·임·남)으로 느릿하게 뜯는 가락
      const a = this.ac; if (!a || !save.bgm || save.mute || document.hidden) { this.next = 0; return; } if (!this.next) this.next = a.currentTime + .2; const S = [196, 220, 262, 294, 330, 392, 440];
      if (this.mood) { // 싸울 때: 자진모리처럼 빠른 북 장단에 짧은 가락
        const BUK = [.42, 0, 0, .26, 0, .14, .34, 0, .14, .28, 0, .18], RIFF = [[220, 0, 262, 294, 0, 262, 220, 0, 196, 220, 0, 0], [294, 0, 330, 392, 0, 330, 294, 0, 262, 294, 0, 0], [220, 0, 220, 330, 0, 294, 262, 0, 220, 196, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]];
        while (this.next < a.currentTime + .4) { const n = this.step++, b = n % 12, v = BUK[b], r = RIFF[[0, 3, 1, 3, 2, 3, 0, 1][Math.floor(n / 12) % 8]][b]; if (v) { this.tone(b % 6 ? 120 : 92, .26, v * .42, 'sine', this.next, 46); this.noise(.05, v * .1, 900, this.next); } if (b % 3 === 2) this.band(.03, .05, 3200, 2, this.next); if (r) this.tone(r, .42, .055, 'triangle', this.next, r * .985); this.next += .158; }
        return;
      }
      while (this.next < a.currentTime + .6) { const b = this.step++ % 12, f = S[(Math.random() * S.length) | 0]; if (b % 3 === 0 || Math.random() < .34) { this.tone(f, 1.5, .05, 'triangle', this.next, f * .985); this.tone(f * 2, .6, .012, 'sine', this.next); } if (b === 0) this.tone(82, .7, .13, 'sine', this.next, 48); if (b === 7) this.tone(110, .3, .05, 'sine', this.next, 60); this.next += .36; }
    }
  };

  /* ── 그림 준비 ── */
  const img = {}; const load = (k, f) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { img[k] = i; ok(); }; i.onerror = () => no(new Error(f)); i.src = A + f; });
  const faceStyle = n => `background-image:url(${A}faces.webp);background-size:800% 200%;background-position:${(n % 8) / 7 * 100}% ${Math.floor(n / 8) * 100}%`;
  function icon(spr, s) { const a = AT[spr], c = el('canvas', 'ico'); c.width = c.height = s * 2; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const k = Math.min(s * 2 / a[2], s * 2 / a[3]); x.drawImage(img.atlas, a[0], a[1], a[2], a[3], s - a[2] * k / 2, s - a[3] * k / 2, a[2] * k, a[3] * k); return c; }

  /* ── 화면 바꾸기 ── */
  function show(id) { $$('.screen').forEach(s => s.classList.toggle('on', s.id === id)); snd.play('page'); const s = $('#' + id); s.scrollTop = 0; }
  document.addEventListener('pointerdown', () => snd.init()); document.addEventListener('keydown', () => snd.init());

  /* ═════════ 캠페인 지도 ═════════ */
  let pick = 1;
  const PX = (lon, lat) => [(lon - 124.2) * .788 * 130, (39.75 - lat) * 130];
  const unlocked = id => save.all || id === 1 || save.star[id - 1];
  function drawMap() {
    const pts = D.coast.map(p => PX(p[0], p[1]).map(v => v.toFixed(1)).join(',')).join(' ');
    let s = `<defs><filter id="ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter><filter id="soft"><feGaussianBlur stdDeviation="9"/></filter></defs>`;
    s += `<polygon points="${pts}" fill="none" stroke="#5b7687" stroke-width="22" opacity=".28" filter="url(#soft)"/><g filter="url(#ink)"><polygon points="${pts}" fill="#efe6cf" stroke="#2a241d" stroke-width="3" stroke-linejoin="round"/>`;
    D.islands.forEach(i => { const [x, y] = PX(i[0], i[1]); s += `<ellipse cx="${x}" cy="${y}" rx="${i[2] * .788 * 130}" ry="${i[3] * 130}" fill="#efe6cf" stroke="#2a241d" stroke-width="2.4"/>`; });
    [[128.4, 38.1], [128.75, 37.5], [128.9, 36.95], [128.3, 36.75], [127.85, 36.3], [127.7, 35.8], [127.65, 35.35], [127.2, 38.6], [126.8, 39.2]].forEach(([a, b], i) => { const [x, y] = PX(a, b), k = 1 + (i % 3) * .2; s += `<path d="M${x - 24 * k} ${y + 9} Q${x - 9 * k} ${y - 17 * k} ${x} ${y - 11} Q${x + 8 * k} ${y - 22 * k} ${x + 25 * k} ${y + 9}" fill="rgba(60,66,56,.13)" stroke="#4a4a40" stroke-width="2" stroke-linecap="round" opacity=".55"/>`; }); s += '</g>';
    [['한양', 126.98, 37.56, 14, 4], ['부산', 129.05, 35.1, 16, 16]].forEach(c => { const [x, y] = PX(c[1], c[2]); s += `<circle cx="${x}" cy="${y}" r="3.4" fill="#2a241d"/><text x="${x + c[3]}" y="${y + c[4]}" class="city">${c[0]}</text>`; });
    let label = ''; D.missions.forEach(m => { const [x, y] = PX(m.lon, m.lat), ok = unlocked(m.id), n = stars(m.id), cur = m.id === pick; s += `<g class="pin${ok ? '' : ' lock'}${cur ? ' cur' : ''}${save.star[m.id] ? ' done' : ''}" data-id="${m.id}" tabindex="0" role="button" aria-label="${m.id}장 ${m.name}${ok ? '' : ' (잠김)'}" transform="translate(${x} ${y})"><circle r="${cur ? 18 : 13}"/><text y="5">${m.id}</text></g>`; if (cur) label = `<g transform="translate(${x} ${y})" class="pl" pointer-events="none"><text y="${m.id === 1 ? 38 : -26}" text-anchor="${x > 470 ? 'end' : 'middle'}">${m.place.split(' ').pop()}</text></g>`; }); s += label;
    $('#kmap').innerHTML = s;
    $$('#kmap .pin').forEach(p => { const f = () => { pick = +p.dataset.id; snd.play('click'); drawMap(); drawCard(); }; p.onclick = f; p.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); $(`#kmap .pin[data-id="${pick}"]`).focus(); } }; });
    $('#chips').innerHTML = ''; D.missions.forEach(m => { const b = el('button', 'chip' + (m.id === pick ? ' on' : '') + (unlocked(m.id) ? '' : ' lock'), `<b>${m.id}</b>${m.name}${save.star[m.id] ? starHtml(stars(m.id)) : ''}`); b.onclick = () => { pick = m.id; snd.play('click'); drawMap(); drawCard(); }; $('#chips').append(b); });
    $('#meritN').textContent = merit();
  }
  function drawCard() {
    const m = pick ? D.missions[pick - 1] : D.skirmish, ok = m.free || unlocked(m.id), c = $('#card');
    c.innerHTML = `<div class="art" style="background-image:url(${A}${m.img}.webp)"></div>
      <div class="cbody"><p class="when">${m.free ? '' : m.id + '장 · '}${m.date} · ${m.place} <span class="kind">${m.kind}</span></p><h2>${m.name}</h2>
      ${m.diary ? `<blockquote><span class="lab">상상 일기</span>${m.diary}</blockquote>` : ''}
      ${m.brief.map(b => `<p>${b}</p>`).join('')}
      <h3>작전 도움말</h3><ul>${m.tips.map(t => `<li>${t}</li>`).join('')}</ul></div>
      <div class="go"><div class="diff" role="group" aria-label="난이도">${['쉬움', '보통', '어려움'].map((d, i) => `<button data-d="${i}" class="${save.diff === i ? 'on' : ''}" aria-pressed="${save.diff === i}">${d}</button>`).join('')}</div>
      <button class="seal" id="start" ${ok ? '' : 'disabled'}>${ok ? (m.kind === '준비' ? '시작하기' : '출전하기') : '앞 장을 먼저 끝내세요'}</button></div>`;
    c.querySelector('.cbody').scrollTop = 0;
    c.querySelectorAll('.diff button').forEach(b => b.onclick = () => { save.diff = +b.dataset.d; store(); snd.play('click'); c.querySelectorAll('.diff button').forEach(x => { const o = x === b; x.classList.toggle('on', o); x.setAttribute('aria-pressed', o); }); });
    $('#start').onclick = () => startGame(m);
  }
  function campaign(id) { pick = id == null ? (D.missions.find(m => !save.star[m.id]) || D.missions[9]).id : id; $('#camp').classList.toggle('free', !pick); drawMap(); drawCard(); show('camp'); }

  /* ═════════ 전투 화면 ═════════ */
  let g = null, view = null, raf = 0, lastT = 0, acc = 0, mode = null, cmds = [], menu = null, boxMode = false, hudT = 0, sayQ = [], sayT = 0, keys = {}, mouse = { x: 0, y: 0, in: false }, lastAlarm = null, dirty = true;
  const ui = { box: null, ghost: null, sel: e => g.sel.includes(e) };
  const cv = $('#cv'), mini = $('#mini');

  function startGame(def) {
    snd.init(); $('#notes').innerHTML = ''; $('#toasts').innerHTML = ''; $('#warn').hidden = true; warnSig = ''; heat = 0; snd.mood = 0; sayQ = []; sayT = 0; $('#say').hidden = true; mode = null; menu = null; ui.ghost = null; ui.box = null; $('#mission').textContent = def.free ? '자유 대전' : def.id + '장 ' + def.name;
    $('#load').hidden = false; show('game'); document.body.classList.add('playing');
    setTimeout(() => {
      g = new Game(def, { diff: save.diff, merit: merit(), on: {
        say: (f, n, t) => sayQ.push([f, n, t]), note: addNote, toast: t => toast(t), goals: () => { dirty = true; drawGoals(); }, sel: () => dirty = true, trained: u => { dirty = true; if (u && u.sea) snd.play('wave'); }, built: () => dirty = true, res: () => dirty = true,
        tech: id => { toast('연구를 마쳤습니다: ' + D.techs[id].name); addNote(D.techs[id].name, D.techs[id].hist); snd.play('done'); dirty = true; },
        work: (k, e) => { if (Math.abs(e.x * T - g.camX) < view.W / g.zoom * .55 && Math.abs(e.y * T - g.camY) < view.H / g.zoom * .55) snd.play(k); },
        sound: k => snd.play(k), shot: (k, e) => { if (Math.abs(e.x * T - g.camX) < view.W / g.zoom * .6 && Math.abs(e.y * T - g.camY) < view.H / g.zoom * .6) snd.play(k); },
        alarm: (x, y) => { lastAlarm = [x, y]; if (g && g.t > 1) { snd.play('alarm'); } }, hit: o => { if (g && g.t - (g.lastHit || -9) > 9 && (Math.abs(o.x * T - g.camX) > view.W / g.zoom * .55 || Math.abs(o.y * T - g.camY) > view.H / g.zoom * .55)) { g.lastHit = g.t; lastAlarm = [o.x, o.y]; toast('아군이 공격받고 있습니다! 여기를 누르면 그곳으로 갑니다.', [o.x, o.y]); snd.play('alarm'); } },
        end: finish } });
      window.IJ.game = g; g.zoom = innerWidth < 800 ? .75 : 1; view = new View(cv, img); window.IJ.view = view; view.resize(); view.bake(g); $('#build').hidden = !!def.noBuild; $('#game').classList.toggle('nob', !!def.noBuild);
      sizeMini(); drawGoals(); dirty = true; $('#load').hidden = true; setPause(false); $('#speed').textContent = '1배속'; lastT = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
      const h = g.ents.filter(e => e.hero); if (h.length) g.sel = [h[0]];
    }, 60);
  }
  function sizeMini() { const r = mini.getBoundingClientRect(); mini.width = Math.round(r.width * 2); mini.height = Math.round(r.height * 2); }
  function setPause(p, menuOn) { if (!g) return; g.paused = p; $('#pausebtn').textContent = p ? '계속' : '멈춤'; $('#pausebtn').setAttribute('aria-pressed', p); $('#paused').hidden = !(p && !menuOn); }
  function quit() { cancelAnimationFrame(raf); raf = 0; g = null; snd.mood = 0; document.body.classList.remove('playing'); }

  function loop(now) {
    if (!g) return; raf = requestAnimationFrame(loop); const dt = Math.min(.1, (now - lastT) / 1000); lastT = now; frame(dt, now / 1000);
  }
  function frame(dt, now) {
    if (!g.paused && !g.over) { acc += dt * g.speed; let n = 0; while (acc > 1 / 30 && n++ < 7) { g.update(1 / 30); acc -= 1 / 30; if (g.over) break; } if (n >= 7) acc = 0; }
    pan(dt); view.draw(g, ui, now); hudT -= dt; if (hudT <= 0) { hudT = .15; hud(); view.minimap(g, mini); }
    if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('#say').hidden = true; } if (sayT <= 0 && sayQ.length) { const [f, n, t] = sayQ.shift(); $('#say .face').style.cssText = faceStyle(f); $('#say b').textContent = n; $('#say p').textContent = t; $('#say').hidden = false; sayT = 3 + t.length * .09; }
  }
  function pan(dt) {
    const v = 900 * dt / g.zoom; let x = 0, y = 0; if (keys.ArrowLeft) x--; if (keys.ArrowRight) x++; if (keys.ArrowUp) y--; if (keys.ArrowDown) y++;
    const [ex, ey] = edge(dt); x += ex; y += ey; if (!mode) cv.style.cursor = ex || ey ? (ey < 0 ? 'n' : ey > 0 ? 's' : '') + (ex < 0 ? 'w' : ex > 0 ? 'e' : '') + '-resize' : '';
    if (!x && !y) return; g.camX += x * v; g.camY += y * v; if (mode && mode.k === 'build' && mouse.on) ghostAt(mouse.x, mouse.y);
  }
  /* 마우스가 전장 가장자리(위 막대 아래, 아래 판 위, 양 옆)에 머물면 그쪽으로 움직임. 끝에 가까울수록 빠르고, 창 밖으로 나가도 잠시 이어짐 */
  const EDGE = 56; let edgeT = 0;
  function edge(dt) {
    if (mouse.touch || ui.box || (down && down.moved) || md || $('dialog[open]')) { edgeT = 0; return [0, 0]; }
    if (!mouse.in) { if (!(mouse.out > 0)) return [0, 0]; mouse.out -= dt; return mouse.dir; }
    const W = innerWidth, H = innerHeight, k = d => d >= EDGE ? 0 : .3 + .7 * Math.min(1, (EDGE - d) / (EDGE - 12)); let x = 0, y = 0;
    if (mouse.on) { x = k(W - 1 - mouse.x) - k(mouse.x); y = k($('#bot').offsetTop - mouse.y) - k(mouse.y - $('#top').offsetHeight); }
    if (mouse.x < 8) x = -1; else if (mouse.x > W - 9) x = 1; if (mouse.y < 6) y = -1; else if (mouse.y > H - 7) y = 1;
    if (!x && !y) { edgeT = 0; return [0, 0]; } edgeT += dt; return edgeT < .15 ? [0, 0] : [x, y];          // 단추로 지나가는 길에는 움직이지 않게
  }
  function toast(t, at) { const b = $('#toasts'), e = el(at ? 'button' : 'div', at ? 'toast go' : 'toast', t); if (at) e.onclick = () => { if (g) g.cam(...at); e.remove(); }; b.append(e); while (b.children.length > 4) b.firstChild.remove(); setTimeout(() => e.remove(), 4200); }
  function addNote(title, text) {
    if (!save.notes.some(n => n[0] === title)) { save.notes.push([title, text]); store(); }
    const e = el('div', 'note', `<button aria-label="쪽지 닫기">✕</button><span class="lab">역사 쪽지</span><b>${title}</b><p>${text}</p>`), b = $('#notes'); e.querySelector('button').onclick = () => e.remove(); b.append(e); while (b.children.length > 2) b.firstChild.remove(); setTimeout(() => e.classList.add('bye'), 19000); setTimeout(() => e.remove(), 20000); snd.play('page');
  }
  function drawGoals() { if (!g || !g.goals) return; $('#goals').innerHTML = g.goals.filter(o => o.shown && (!o.done || o.g.stage === g.goalStage)).map(o => `<li class="${o.done ? 'ok' : ''}${o.g.opt ? ' opt' : ''}">${o.g.opt ? '<em>추가</em> ' : ''}${o.g.text}${o.done ? ' ✓' : o.g.max > 1 ? ` <b>${o.g.time ? fmt(Math.max(0, o.g.max - o.cur)) + ' 남음' : Math.floor(o.cur) + '/' + o.g.max}</b>` : ''}</li>`).join(''); }

  /* ── 적의 공격 예고 ── 누르면 적이 올 곳을 보여 줌 */
  let warnSig = '', heat = 0;
  function drawWarn() {
    const w = g.warns.filter(w => g.t >= w.show && g.t < w.at).sort((a, b) => a.at - b.at)[0], b = $('#warn'); if (!w || g.over) { b.hidden = true; warnSig = ''; return; }
    const sig = w.at + w.label; if (sig !== warnSig) {
      warnSig = sig; b.innerHTML = `<b><i></i>초 뒤</b><span>${w.label}에서 적이 옵니다</span>`; if (w.units) { const u = el('span', 'us'); Object.keys(w.units).forEach(k => { if (w.units[k] < 1) return; const x = el('span', D.units[k].named ? 'nm' : '', `${D.units[k].named ? D.units[k].name : w.units[k]}`); x.title = D.units[k].name; x.prepend(icon(D.units[k].spr, 12)); u.append(x); }); b.append(u); }
      b.setAttribute('aria-label', w.label + '에서 적이 옵니다. 누르면 그곳을 봅니다'); b.onclick = () => { const s = w.spots[0]; g.cam(Math.max(4, Math.min(g.w - 4, s[0])), Math.max(4, Math.min(g.h - 4, s[1]))); }; b.hidden = false; snd.play('warn');
    }
    b.querySelector('i').textContent = Math.max(1, Math.ceil(w.at - g.t));
  }
  /* ── 부대 번호 ── 빈 번호를 누르면 묶고, 묶은 번호를 누르면 고르고, 길게 누르면 다시 묶음 */
  function drawGroups() {
    $$('#groups button').forEach(b => { const n = b.dataset.n, L = (g.groups[n] || []).filter(u => !u.out), s = L.length ? L.length : '+'; b.querySelector('small').textContent = s; b.classList.toggle('has', L.length > 0); b.classList.toggle('on', L.length > 0 && L.length === g.sel.length && L.every(u => g.sel.includes(u))); b.setAttribute('aria-label', L.length ? n + '번 부대 ' + L.length + ' 고르기, 길게 누르면 다시 묶기' : '고른 부대를 ' + n + '번으로 묶기'); });
  }
  function setGroup(n) { const L = g.sel.filter(u => !u.team && !u.node && !u.bld); if (!L.length) { toast('먼저 묶을 부대를 고르세요'); snd.play('no'); return; } g.groups[n] = L; toast(n + '번 부대로 묶었습니다'); snd.play('click'); drawGroups(); }
  function useGroup(n) { const L = (g.groups[n] || []).filter(u => !u.out); if (!L.length) return false; if (L.every(u => g.sel.includes(u)) && g.sel.length === L.length) g.cam(L[0].x, L[0].y); g.sel = L; menu = null; hudT = 0; snd.play('click'); return true; }

  /* ── 아래쪽 정보판 ── */
  function hud() {
    drawWarn(); drawGroups();
    if (g.ents.some(e => !e.out && e.hurt > 3 && e.type !== 'target')) heat = 7; else heat -= .15; const md = heat > 0 && !g.paused && !g.over ? 1 : 0; if (md !== snd.mood) { snd.mood = md; snd.step = 0; }

    const r = g.rsc[0]; ['#r0', '#r1', '#r2'].forEach((s, i) => { $(s).textContent = Math.floor(r[i]); }); const p = g.pop(0), pc = g.popCap(0); $('#rp').textContent = p + '/' + pc; $('#rp').classList.toggle('full', p >= pc); $('#time').textContent = fmt(g.t);
    g.sel = g.sel.filter(e => !e.out && (e.node ? e.amt > 0 : true)); const idle = g.ents.filter(e => !e.team && e.d.work && !e.out && e.ord === 'idle').length; $('#idle').hidden = !idle; $('#idle b').textContent = idle;
    const sig = g.sel.map(e => e.id + (e.prog < 1 ? 'b' : '') + (e.q ? e.q.length : '')).join() + '|' + menu + '|' + (mode && mode.k) + Object.keys(g.tech[0]).length; if (sig !== hud.sig || dirty) { hud.sig = sig; dirty = false; drawSel(); drawCmds(); drawHeroes(); } liveSel();
  }
  function drawHeroes() { const b = $('#heroes'); b.innerHTML = ''; g.ents.filter(e => e.hero && !e.out && !e.team).forEach(h => { const e = el('button', 'hbtn' + (g.sel.includes(h) ? ' on' : ''), `<span class="face" style="${faceStyle(h.d.face)}"></span><i></i>`); e.title = h.d.name; e.setAttribute('aria-label', h.d.name + ' 선택'); e.onclick = () => { if (g.sel.length === 1 && g.sel[0] === h) g.cam(h.x, h.y); g.sel = [h]; menu = null; snd.play('click'); hudT = 0; }; e.h = h; b.append(e); }); }
  function liveSel() {
    $$('#heroes .hbtn').forEach(b => { b.querySelector('i').style.width = Math.max(0, b.h.hp / b.h.max * 100) + '%'; });
    const s = g.sel[0]; if (s && g.sel.length === 1) { const f = $('#sel .hp i'); if (f) { f.style.width = (s.node ? s.amt / s.max : s.hp / s.max) * 100 + '%'; $('#sel .hp span').textContent = s.node ? '남은 양 ' + Math.ceil(s.amt) : '사기 ' + Math.min(Math.round(s.max), Math.ceil(s.hp)) + ' / ' + Math.round(s.max); } const q = $('#sel .q i'); if (q) { const k = s.prog < 1 ? s.prog : s.q[0] ? s.q[0].t / s.q[0].d : 0; q.style.width = k * 100 + '%'; } }
    $$('#cmds button').forEach(b => { const c = b.c; if (!c) return; if (c.cd) { const k = typeof c.cd === 'function' ? c.cd() : c.cd[0].cds[c.cd[1]]; b.classList.toggle('off', k > 0); b.querySelector('.cdt').textContent = k > 0 ? Math.ceil(k) : ''; } else if (c.cost) b.classList.toggle('off', !g.afford(0, c.cost) || !!c.lock); });
  }
  function drawSel() {
    const b = $('#sel'); b.innerHTML = ''; const L = g.sel;
    if (!L.length) { b.innerHTML = `<p class="hint">${g.def.tips[Math.floor(g.t / 20) % g.def.tips.length]}</p><p class="hint sm">부대를 누르거나 끌어서 고르고, 갈 곳이나 적을 오른쪽 클릭하세요.</p>`; return; }
    if (L.length === 1) {
      const e = L[0]; if (e.node) { b.innerHTML = `<div class="one"><div class="txt"><b>${{ tree: '나무', ore: '철광석', fish: '물고기 떼' }[e.kind]}</b><p>${{ tree: '백성이 나무를 얻습니다.', ore: '백성이 철을 얻습니다.', fish: '협선이 식량을 얻습니다.' }[e.kind]}</p><div class="hp"><i></i><span></span></div></div></div>`; b.firstChild.prepend(icon({ tree: 'pine', ore: 'ore', fish: 'fish' }[e.kind], 34)); return; }
      const d = e.d, foe = e.team === 1; const w = el('div', 'one'); if (e.hero) w.append(el('span', 'face big')), w.firstChild.style.cssText = faceStyle(d.face); else w.append(icon(d.spr, 38));
      const st = e.bld ? (d.atk ? `공격 ${d.atk.dmg} · 사거리 ${d.atk.r}` : '') : d.dmg ? `공격 ${d.dmg} · 사거리 ${d.r < 2 ? '근접' : d.r}` : ''; const t = el('div', 'txt', `<b class="${foe ? 'foe' : ''}">${d.name}</b>${d.title ? `<small>${d.title}</small>` : ''}<div class="hp${foe ? ' foe' : ''}"><i></i><span></span></div><p>${e.prog < 1 ? '짓고 있습니다. 백성이 많을수록 빨라요.' : (d.desc || '') + (st ? ` <small>${st}</small>` : '')}</p>`); w.append(t); b.append(w);
      if (e.bld && !e.team && (e.q.length || e.prog < 1)) { const q = el('div', 'qrow'); q.append(el('div', 'q', '<i></i>')); e.q.forEach((o, i) => { const x = el('button', 'qi', o.tech ? `<span>${D.techs[o.tech].icon}</span>` : ''); if (o.unit) x.append(icon(D.units[o.unit].spr, 15)); x.title = '누르면 취소하고 자원을 돌려받습니다'; x.setAttribute('aria-label', (o.unit ? D.units[o.unit] : D.techs[o.tech]).name + ' 취소'); x.onclick = () => { g.cancel(e, i); dirty = true; }; q.append(x); }); t.append(q); }
      else if (d.hist) t.append(el('p', 'hist', d.hist)); return;
    }
    const m = new Map(); L.forEach(e => m.set(e.type, (m.get(e.type) || []).concat(e))); const w = el('div', 'many'); m.forEach((v, k) => { const d = v[0].d, x = el('button', 'mi', `<b>${v.length}</b><small>${d.name}</small>`); x.prepend(icon(d.spr, 20)); x.title = d.name + '만 고르기'; x.onclick = () => { g.sel = v; hudT = 0; }; w.append(x); }); b.append(w);
  }
  const tipOf = c => `<b>${c.name}${c.key ? ` <kbd>${c.key}</kbd>` : ''}</b>${c.cost ? `<span class="cost">${c.cost.map((v, i) => v ? `<i class="rs r${i}"></i>${v}` : '').join(' ')}${c.pop ? ` <i class="rs rp"></i>${c.pop}` : ''}</span>` : ''}<p>${c.desc || ''}</p>${c.lock ? `<p class="lock">${c.lock}</p>` : ''}`;
  function drawCmds() {
    const L = g.sel.filter(e => !e.node && !e.team), b = $('#cmds'); cmds = []; b.innerHTML = ''; $('#tip').hidden = true; if (!L.length) return; const f = L[0];
    if (mode) { cmds.push({ name: '취소', key: 'Esc', txt: '✕', desc: mode.k === 'build' ? '지을 곳을 누르세요.' : '공격하며 갈 곳을 누르세요.', fn: cancelMode }); }
    else if (menu === 'build') { D.buildMenu.forEach(id => { const d = D.buildings[id]; cmds.push({ name: d.name, key: d.key, spr: d.spr, cost: d.cost, desc: d.desc, lock: g.lockOf(id, 0), fn: () => startBuild(id) }); }); cmds.push({ name: '뒤로', key: 'Esc', txt: '↩', fn: () => { menu = null; } }); }
    else if (f.bld) {
      if (L.length === 1 && f.prog >= 1) { (f.d.train || []).forEach(id => { const d = D.units[id]; cmds.push({ name: d.name, key: d.key, spr: d.spr, cost: d.cost, pop: d.pop, desc: d.desc, lock: g.lockOf(id, 0), fn: () => say1(g.train(f, id)) }); }); (f.d.techs || []).forEach((id, i) => { const d = D.techs[id]; if (!g.tech[0][id]) cmds.push({ name: d.name, key: ['Z', 'X', 'V', 'N'][i], txt: d.icon, tech: true, cost: d.cost, desc: d.desc + ' ' + d.hist, fn: () => say1(g.research(f, id)) }); }); }
    } else {
      const M = L.filter(e => !e.bld); const hs = M.filter(e => e.hero); if (hs.length) { const h = hs[0]; h.d.skills.forEach((id, i) => { const s = D.skills[id]; cmds.push({ name: s.name, key: 'ZX'[i], txt: s.icon, skill: true, cd: [h, i], desc: s.desc + ` (다시 쓰기까지 ${s.cd}초)`, fn: () => { if (h.cds[i] > 0) { snd.play('no'); return; } g.skill(h, i); } }); }); }
      Object.keys(D.abils).filter(id => M.some(e => e.d.ab === id)).slice(0, 6).forEach((id, i) => {
        const s = D.abils[id], T0 = [...new Set(M.filter(e => e.d.ab === id).map(e => e.type))], us = () => M.filter(e => !e.out && e.d.ab === id), left = () => Math.max(0, us().reduce((a, e) => Math.min(a, e.acd), 99));
        cmds.push({ name: s.name, key: 'QWERTY'[i], txt: s.icon, abil: true, cd: left, desc: T0.map(t => D.units[t].name).join('·') + ' 기술. ' + s.desc + ` (다시 쓰기까지 ${s.cd}초)`, fn: () => {
          if (!us().length || left() > 0) { snd.play('no'); return; } const n = T0.reduce((a, t) => a + g.ability(M, t), 0);
          if (!n) { toast(s.kind === 'heal' ? '사기가 이미 가득합니다' : s.kind === 'charge' ? '돌격할 만한 가까운 적이 없습니다' : '사거리 안에 적이 없습니다'); snd.play('no'); } } });
      });
      if (M.some(e => e.d.work) && !g.def.noBuild) cmds.push({ name: '건물 짓기', key: 'B', txt: '築', desc: '지을 건물을 고릅니다.', fn: () => { menu = 'build'; } });
      cmds.push({ name: '공격하며 이동', key: 'A', txt: '攻', desc: '가는 길에 만나는 적과 싸웁니다.', fn: () => { mode = { k: 'amove' }; cv.style.cursor = 'crosshair'; } }, { name: '멈추기', key: 'S', txt: '止', desc: '하던 일을 멈춥니다.', fn: () => g.stop(M) }, { name: '자리 지키기', key: 'H', txt: '守', desc: '움직이지 않고 사거리 안의 적만 공격합니다.', fn: () => { g.stop(M, true); toast('자리를 지킵니다'); } });
    }
    cmds.forEach(c => {
      const x = el('button', (c.skill ? 'sk ' : '') + (c.abil ? 'ab ' : '') + (c.tech ? 'tc ' : '') + (c.lock ? 'off' : ''), (c.txt ? `<span class="han">${c.txt}</span>` : '') + `<small>${c.name}</small>${c.key && c.key !== 'Esc' ? `<kbd>${c.key}</kbd>` : ''}<span class="cdt"></span>`); if (c.spr) x.prepend(icon(c.spr, 21)); x.c = c; x.setAttribute('aria-label', c.name);
      const over = () => { $('#tip').innerHTML = tipOf(c); $('#tip').hidden = false; }; x.onmouseenter = over; x.onfocus = over; x.onmouseleave = x.onblur = () => $('#tip').hidden = true; x.onclick = () => run(c); b.append(x);
    });
  }
  function run(c) { if (c.lock) { toast(c.lock); snd.play('no'); return; } snd.play('click'); c.fn(); dirty = true; hudT = 0; }
  function say1(err) { if (err) { toast(err); snd.play('no'); } dirty = true; }
  function startBuild(id) { if (!g.afford(0, D.buildings[id].cost)) { toast('자원이 모자랍니다'); snd.play('no'); return; } mode = { k: 'build', id }; ghostAt(mouse.x, mouse.y); }
  function cancelMode() { mode = null; menu = null; ui.ghost = null; cv.style.cursor = ''; dirty = true; }
  function ghostAt(px, py) { if (!mode || mode.k !== 'build') return; const [x, y] = view.toWorld(g, px, py), s = D.buildings[mode.id].size, tx = Math.round(x - s[0] / 2), ty = Math.round(y - s[1] / 2); ui.ghost = { type: mode.id, tx, ty, err: g.canPlace(mode.id, tx, ty) }; }

  /* ── 누르기와 끌기 ── */
  function select(px, py, add, dbl) {
    const [x, y] = view.toWorld(g, px, py), e = g.pick(x, y); menu = null;
    if (dbl && e && !e.team && !e.bld && !e.node) { const [a, b] = view.toWorld(g, 0, 0), [c, d] = view.toWorld(g, view.W, view.H); g.sel = g.ents.filter(o => !o.out && !o.team && o.type === e.type && o.x > a && o.x < c && o.y > b && o.y < d); }
    else if (add && e && !e.team && !e.node) g.sel = g.sel.includes(e) ? g.sel.filter(o => o !== e) : g.sel.filter(o => !o.bld && !o.team && !o.node).concat(e); else if (!add) g.sel = e ? [e] : [];
    if (e) snd.play('click'); hudT = 0;
  }
  function boxSel(add) { const [a, b, c, d] = ui.box, p = view.toWorld(g, Math.min(a, c), Math.min(b, d)), q = view.toWorld(g, Math.max(a, c), Math.max(b, d)); let L = g.ents.filter(e => !e.out && !e.team && !e.bld && !e.auto && e.x > p[0] && e.x < q[0] && e.y - .3 > p[1] && e.y - .5 < q[1]); if (L.some(e => !e.d.work)) L = L.filter(e => !e.d.work); if (L.length || !add) g.sel = add ? [...new Set(g.sel.concat(L))].filter(e => !e.bld && !e.node && !e.team) : L; menu = null; hudT = 0; }
  function command(px, py, kind) {
    const [x, y] = view.toWorld(g, px, py); const own = g.sel.filter(e => !e.team && !e.node); if (!own.length) return false; const t = g.pick(x, y);
    if (own[0].bld) { if (own[0].d.train) { own[0].rally = { x, y, id: t && (t.node || t.bld) ? t.id : 0 }; g.ping(x, y, '#2c5c8a'); snd.play('order'); toast('모일 곳을 정했습니다'); } return true; }
    g.order(own, kind || 'smart', x, y, kind === 'amove' && !(t && t.team === 1) ? null : t && (t.team === 1 || t.node || t.bld) ? t : null); if (kind === 'amove' && t && t.team === 1) g.order(own, 'smart', x, y, t);
    g.ping(x, y, kind === 'amove' || (t && t.team === 1) ? '#b8392f' : '#2f7d4f'); snd.play('order'); return true;
  }
  function useMode(px, py, keep) {
    if (mode.k === 'amove') { command(px, py, 'amove'); cancelMode(); return; }
    ghostAt(px, py); const gh = ui.ghost, L = g.sel.filter(e => e.d && e.d.work && !e.team), err = g.place(gh.type, gh.tx, gh.ty, L); if (err) { toast(err); snd.play('no'); return; } snd.play('done'); if (!keep || !g.afford(0, D.buildings[gh.type].cost)) cancelMode(); else ghostAt(px, py);
  }
  const ptr = new Map(); let down = null, lastTap = [0, 0, 0], pinch = null;
  const xy = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (!g) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* 이미 끝난 터치 */ } const [x, y] = xy(e), tch = e.pointerType !== 'mouse'; ptr.set(e.pointerId, [x, y]); mouse.x = x; mouse.y = y; mouse.touch = tch;
    if (tch && ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: g.zoom, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; down = null; ui.box = null; return; }
    if (e.button === 2) { if (mode) cancelMode(); else command(x, y); return; }
    down = { x, y, b: e.button, tch, moved: false, shift: e.shiftKey };
  });
  cv.addEventListener('pointermove', e => {
    if (!g) return; const [x, y] = xy(e), o = ptr.get(e.pointerId); mouse.x = x; mouse.y = y; mouse.in = true; mouse.touch = e.pointerType !== 'mouse'; if (o) ptr.set(e.pointerId, [x, y]);
    if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.camX -= (c[0] - pinch.c[0]) / g.zoom; g.camY -= (c[1] - pinch.c[1]) / g.zoom; pinch.c = c; g.zoom = Math.max(.5, Math.min(1.7, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); return; }
    if (mode) ghostAt(x, y); if (!down) return; if (!down.moved && Math.hypot(x - down.x, y - down.y) > (down.tch ? 10 : 5)) down.moved = true; if (!down.moved) return;
    if (down.b === 1 || (down.tch && !boxMode && !mode)) { if (o) { g.camX -= (x - o[0]) / g.zoom; g.camY -= (y - o[1]) / g.zoom; } } else if (!mode) ui.box = [down.x, down.y, x, y];
  });
  const up = e => {
    ptr.delete(e.pointerId); if (!g) return; if (pinch) { if (!ptr.size) pinch = null; return; } const d = down; down = null; if (!d || e.type === 'pointercancel') { ui.box = null; return; } const [x, y] = xy(e); if (d.b === 1) return;
    if (ui.box) { boxSel(d.shift); ui.box = null; if (d.tch) setBox(false); return; } if (d.moved && d.tch && !mode) return; if (mode) { useMode(x, y, e.shiftKey); return; }
    const now = performance.now(), dbl = now - lastTap[0] < 320 && Math.hypot(x - lastTap[1], y - lastTap[2]) < 14; lastTap = [now, x, y];
    if (d.tch && !dbl) { const own = g.sel.filter(u => !u.team && !u.node && !u.bld), [wx, wy] = view.toWorld(g, x, y), t = g.pick(wx, wy), mine = t && !t.node && !t.team; if (own.length && !(mine && !(t.bld && own.some(u => u.d.work) && (t.prog < 1 || t.hp < t.max || t.d.farm)))) { command(x, y); return; } } select(x, y, e.shiftKey, dbl);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  document.addEventListener('mouseleave', e => { mouse.in = false; const x = e.clientX, y = e.clientY; mouse.dir = [x <= 4 ? -1 : x >= innerWidth - 5 ? 1 : 0, y <= 4 ? -1 : y >= innerHeight - 5 ? 1 : 0]; mouse.out = g && !mouse.touch ? 3 : 0; }); document.addEventListener('mousemove', e => { mouse.in = true; mouse.on = e.target === cv; if (g && e.target !== cv) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.touch = false; } });
  cv.addEventListener('wheel', e => { if (!g) return; e.preventDefault(); const [x, y] = xy(e), a = view.toWorld(g, x, y); g.zoom = Math.max(.5, Math.min(1.7, g.zoom * (e.deltaY < 0 ? 1.1 : .91))); const b = view.toWorld(g, x, y); g.camX += (a[0] - b[0]) * T; g.camY += (a[1] - b[1]) * T; }, { passive: false });
  const mm = e => { if (!g) return; const r = mini.getBoundingClientRect(), k = mini.width / r.width, x = ((e.clientX - r.left) * k - mini.ox) / mini.k, y = ((e.clientY - r.top) * k - mini.oy) / mini.k; return [x, y]; }; let md = false;
  mini.addEventListener('contextmenu', e => e.preventDefault());
  mini.addEventListener('pointerdown', e => { if (!g) return; const [x, y] = mm(e); if (e.button === 2 || (mode && mode.k === 'amove')) { const L = g.sel.filter(u => !u.team && !u.bld && !u.node); g.order(L, mode ? 'amove' : 'move', x, y); g.ping(x, y); snd.play('order'); if (mode) cancelMode(); return; } md = true; mini.setPointerCapture(e.pointerId); g.cam(x, y); }); mini.addEventListener('pointermove', e => { if (md && g) g.cam(...mm(e)); }); mini.addEventListener('pointerup', () => md = false);

  /* ── 자판 ── */
  addEventListener('keydown', e => {
    if (!g || !$('#game').classList.contains('on') || g.over) return; if ($('dialog[open]')) return; keys[e.key] = true; if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
    if (e.key === 'Escape') { if (mode || menu) cancelMode(); else if (g.sel.length) { g.sel = []; hudT = 0; } else openMenu(); return; }
    if (e.key === ' ') { if (e.target.tagName === 'BUTTON') e.target.blur(); const a = lastAlarm || (g.sel[0] && [g.sel[0].x, g.sel[0].y]); if (a) g.cam(...a); return; } if (e.code === 'KeyP') return setPause(!g.paused); if (e.key === 'F2') { e.preventDefault(); return army(); } if (e.key === 'Tab') { e.preventDefault(); return idleOne(); }
    const n = /^Digit([1-9])$/.exec(e.code); if (n) { e.preventDefault(); if (e.ctrlKey || e.metaKey) { g.groups[n[1]] = g.sel.filter(u => !u.team && !u.node); toast(n[1] + '번 부대로 묶었습니다'); drawGroups(); } else if (g.groups[n[1]]) { const L = g.groups[n[1]].filter(u => !u.out); if (L.length && L.every(u => g.sel.includes(u)) && g.sel.length === L.length) g.cam(L[0].x, L[0].y); g.sel = L; menu = null; hudT = 0; } return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const k = /^Key([A-Z])$/.exec(e.code); if (k) { const c = cmds.find(c => c.key === k[1]); if (c) { e.preventDefault(); run(c); } }
  }); addEventListener('keyup', e => { keys[e.key] = false; }); addEventListener('blur', () => { keys = {}; mouse.in = false; mouse.out = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && g && !g.over) setPause(true); }); addEventListener('resize', () => { if (g && view) { view.resize(); view.cache = {}; sizeMini(); } });
  function army() { const L = g.ents.filter(e => !e.out && !e.team && !e.bld && !e.d.work && !e.auto && !e.d.fish); g.sel = L; menu = null; hudT = 0; }
  let ii = 0; function idleOne() { const L = g.ents.filter(e => !e.out && !e.team && e.d.work && e.ord === 'idle'); if (!L.length) return; const e = L[ii++ % L.length]; g.sel = [e]; g.cam(e.x, e.y); menu = null; hudT = 0; }
  function setBox(v) { boxMode = v; $('#boxb').classList.toggle('on', v); $('#boxb').setAttribute('aria-pressed', v); }
  $$('#groups button').forEach(b => { const n = b.dataset.n; let tm = 0, held = false; b.oncontextmenu = e => e.preventDefault(); b.onpointerdown = () => { held = false; tm = setTimeout(() => { held = true; if (g) setGroup(n); }, 550); }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => clearTimeout(tm); b.onclick = () => { if (held) { held = false; return; } if (g && !useGroup(n)) setGroup(n); }; });
  $('#idle').onclick = idleOne; $('#army').onclick = army; $('#boxb').onclick = () => setBox(!boxMode); $('#pausebtn').onclick = () => setPause(!g.paused); $('#paused').onclick = () => setPause(false);
  $('#speed').onclick = () => { g.speed = g.speed === 1 ? 1.5 : g.speed === 1.5 ? 2 : 1; $('#speed').textContent = g.speed + '배속'; }; $('#say').onclick = () => { sayT = .01; };
  function openMenu() { if (!g) return; setPause(true, true); $('#mdlg').showModal(); } $('#menub').onclick = openMenu; $('#mdlg').addEventListener('close', () => { const v = $('#mdlg').returnValue; $('#mdlg').returnValue = ''; if (!g) return; if (v === 'quit') { const id = g.def.id; quit(); campaign(id); } else if (v === 'retry') { const d = g.def; quit(); startGame(d); } else setPause(false); });
  const muteBtns = () => { $$('.mute').forEach(b => { b.textContent = save.mute ? '소리 켜기' : '소리 끄기'; }); }; $$('.mute').forEach(b => b.onclick = e => { e.preventDefault(); save.mute = !save.mute; if (snd.m) snd.m.gain.value = save.mute ? 0 : .5; store(); muteBtns(); }); muteBtns();

  /* ═════════ 결과와 퀴즈 ═════════ */
  function finish(win, why) {
    const def = g.def, game = g; snd.play(win ? 'win' : 'lose'); if (win && !def.free) { save.star[def.id] = 1; if (game.goals.every(o => o.done)) save.opt[def.id] = 1; store(); }
    const sc = win ? R.battle(game, game.opt.diff) : null, old = save.scores[def.id] || 0; if (sc && sc.sum > old) { save.scores[def.id] = sc.sum; save.sdiff[def.id] = game.opt.diff; store(); }
    setTimeout(() => {
      if (g !== game) return; const s = game.stats, r = game.vars.kill; quit();
      $('#res').innerHTML = `<div class="paper"><p class="when">${def.free ? '자유 대전' : def.id + '장 · ' + def.date}</p><h2 class="${win ? '' : 'lost'}">${win ? (def.id === 1 ? '준비 완료' : '지켜 냈습니다') : '다시 도전해 보세요'}</h2>${win ? `<p class="lead">${def.after}</p>` : `<p class="lead">${why} 실제 역사 속 사람들도 여러 번 실패하고 다시 일어섰습니다. 도움말: ${def.tips[0]}</p>`}
        <dl class="stat"><div><dt>걸린 시간</dt><dd>${fmt(game.t)}</dd></div><div><dt>물러난 적</dt><dd>${r}</dd></div><div><dt>물러난 아군</dt><dd>${s.lost}</dd></div><div><dt>모은 식량</dt><dd>${Math.floor(s.gath[0])}</dd></div></dl>
        ${sc ? `<h3>이번 점수</h3><div class="pts"><span>승리 <b>${sc.win}</b></span>${def.free ? '' : `<span>추가 목표 <b>${sc.opt}</b></span>`}<span>지켜 낸 아군 <b>${sc.keep}</b></span>${sc.hasFast ? `<span>빠르기 <b>${sc.fast}</b></span>` : ''}<span>${['쉬움', '보통', '어려움'][sc.diff]} <b>×${sc.mul}</b></span><strong>${num(sc.sum)}점${sc.sum > old ? `<em>${old ? '최고 기록!' : '첫 기록'}</em>` : ''}</strong></div>${def.free ? '' : '<p class="fine">역사 퀴즈를 맞히면 한 문제에 100점씩 더해집니다.</p>'}` : ''}
        ${win && def.compare.length ? `<h3>게임과 실제 역사는 이렇게 달라요</h3><div class="cmp">${def.compare.map(c => `<div><p><span class="lab">게임</span>${c[0]}</p><p><span class="lab red">역사</span>${c[1]}</p></div>`).join('')}</div>` : ''}
        <div class="btns">${win && def.quiz.length ? '<button class="seal" data-a="quiz">역사 퀴즈 풀기</button>' : ''}<button data-a="again" class="${win ? '' : 'seal'}">다시 하기</button>${win ? '<button data-a="rank">랭킹에 올리기</button>' : ''}<button data-a="map">${def.free ? '처음 화면' : '지도로'}</button></div></div>`;
      $('#res').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'quiz') quiz(def); else if (a === 'rank') ranking(def.free ? 0 : -1); else if (a === 'again') startGame(def); else if (def.free) show('title'); else campaign(def.id); }); show('res');
    }, 1600);
  }
  function quiz(def) {
    let i = 0, ok = 0; const next = () => {
      if (i >= def.quiz.length) {
        save.quiz[def.id] = Math.max(save.quiz[def.id] || 0, ok); store(); const last = def.id === D.missions.length;
        $('#res').innerHTML = `<div class="paper mid"><p class="when">${def.id}장 마침</p><h2>${def.quiz.length}문제 중 ${ok}문제</h2><p class="big">${starHtml(stars(def.id))}</p><p class="lead">별은 승리, 추가 목표, 퀴즈 만점으로 하나씩 얻습니다. 맞힌 문제는 ‘공훈’이 되어 아군의 사기를 높여 줍니다. 지금 공훈 ${merit()}점, 아군 사기 +${merit()}%</p>${save.scores[def.id] ? `<div class="pts"><span>전투 <b>${num(save.scores[def.id])}</b></span><span>퀴즈 <b>${100 * save.quiz[def.id]}</b></span><strong>${num(chScore(def.id))}점</strong><span>종합 <b>${num(total())}</b></span></div>` : ''}${last ? '<p class="lead">7년 전쟁의 끝까지 함께해 주어 고맙습니다. 평화는 기억하고 준비하는 사람들이 지킵니다.</p>' : ''}<div class="btns">${last ? '' : '<button class="seal" data-a="n">다음 장으로</button>'}<button data-a="rank">랭킹에 올리기</button><button data-a="r">퀴즈 다시 풀기</button><button data-a="m">지도로</button></div></div>`;
        $('#res').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a; a === 'rank' ? ranking(-1) : a === 'r' ? quiz(def) : campaign(a === 'n' ? def.id + 1 : def.id); }); return;
      }
      const q = def.quiz[i], o = q.a.map((t, k) => [t, k === q.c]).map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
      $('#res').innerHTML = `<div class="paper mid"><p class="when">역사 퀴즈 ${i + 1} / ${def.quiz.length}</p><h2 class="qq">${q.q}</h2><div class="ans">${o.map(v => `<button>${v[0]}</button>`).join('')}</div><div class="exp" hidden aria-live="polite"></div></div>`; const B = [...$('#res').querySelectorAll('.ans button')];
      B.forEach((b, k) => b.onclick = () => { const good = o[k][1]; if (good) ok++; snd.play(good ? 'done' : 'no'); B.forEach((x, n) => { x.disabled = true; if (o[n][1]) x.classList.add('good'); else if (x === b) x.classList.add('bad'); }); const e = $('#res .exp'); e.hidden = false; e.innerHTML = `<p><b>${good ? '맞았습니다.' : '아쉬워요.'}</b> ${q.e}</p><button class="seal">${i + 1 < def.quiz.length ? '다음 문제' : '결과 보기'}</button>`; e.querySelector('button').onclick = () => { i++; next(); }; e.querySelector('button').focus(); });
    }; next(); show('res');
  }

  /* ═════════ 랭킹 ═════════ */
  let rtab = -1, rdata = null, rerr = false;                                    // -1 종합, 0 자유 대전, 1~10 장
  const rname = i => i < 0 ? '종합' : i === 0 ? '자유 대전' : i + '장';
  function ranking(t) { if (t != null) rtab = t; drawMine(); drawBoard(); show('rank'); loadBoard(); }
  async function loadBoard() { rerr = false; try { rdata = await R.read(); } catch (e) { rerr = true; } drawBoard(); }
  function drawBoard() {
    const T = $('#rkt'); T.innerHTML = ''; [-1, ...D.missions.map(m => m.id), 0].forEach(i => { const b = el('button', i === rtab ? 'on' : '', rname(i)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === rtab); b.onclick = () => { rtab = i; snd.play('click'); drawBoard(); }; T.append(b); });
    const on = T.querySelector('.on'); T.scrollLeft = on.offsetLeft - 60;
    $('#rkh').textContent = rtab < 0 ? '종합 순위' : rtab === 0 ? '자유 대전 순위' : rtab + '장 ' + D.missions[rtab - 1].name;
    const b = $('#rkl'); if (!rdata) { b.innerHTML = rerr ? '<p class="fine">순위표를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p><button id="rkre">다시 불러오기</button>' : '<p class="fine">순위표를 펼치고 있습니다…</p>'; const r = $('#rkre'); if (r) r.onclick = () => { rerr = false; drawBoard(); loadBoard(); }; return; }
    const L = rdata[rtab < 0 ? 'top' : 'c' + rtab]; if (!L.length) { b.innerHTML = '<p class="fine">아직 기록이 없습니다. 첫 번째로 이름을 올려 보세요.</p>'; return; }
    let rk = 0; b.innerHTML = (rerr ? '<p class="fine">새 순위를 불러오지 못해 조금 전 순위를 보여 줍니다.</p>' : '') + '<ol class="rkol">' + L.map((r, i) => { if (!i || r.s !== L[i - 1].s) rk = i + 1; return `<li class="${r.k === save.rkey ? 'me' : ''}${rk < 4 ? ' t' + rk : ''}"><i>${rk}</i><span><b>${esc(r.n)}</b>${r.k === save.rkey ? '<span class="lab red">나</span>' : ''}<small>${rtab < 0 ? R.title(r.s).name : ['쉬움', '보통', '어려움'][r.d]}</small></span><strong>${num(r.s)}</strong></li>`; }).join('') + '</ol>';
  }
  function drawMine(msg, bad) {
    const s = total(), t = R.title(s), any = s > 0, b = $('#rkm');
    b.innerHTML = `<h3>내 기록</h3><p class="mt"><strong>${num(s)}점</strong> <b>${t.name}</b>${t.grade ? ` <small>${t.grade}</small>` : ''}</p>${t.next ? `<p class="fine">${num(t.next[0] - s)}점을 더 모으면 <b>${t.next[1]}</b>${t.next[2] ? ' (' + t.next[2] + ')' : ''}</p>` : '<p class="fine">이순신이 올랐던 가장 높은 수군 벼슬입니다.</p>'}
      <form id="rkf"><label for="rkn">별명 <small>(8글자까지, 본명은 쓰지 마세요)</small></label><div><input id="rkn" maxlength="8" autocomplete="off" value="${esc(save.nick)}" ${any ? '' : 'disabled'}><button class="seal" ${any ? '' : 'disabled'}>${save.sent ? '기록 새로 올리기' : '랭킹에 올리기'}</button></div><p id="rkmsg" class="${bad ? 'bad' : ''}" role="status">${msg || (any ? '' : '캠페인에서 한 장을 이기면 이름을 올릴 수 있습니다.')}</p></form>
      <ul class="mych">${[...D.missions.map(m => m.id), 0].map(i => `<li><span>${i ? i + '장 ' + D.missions[i - 1].name : '자유 대전 <small>(종합에 넣지 않음)</small>'}</span><b>${chScore(i) ? num(chScore(i)) : '–'}</b></li>`).join('')}</ul>
      <details><summary>점수는 이렇게 셉니다</summary><p>승리 1000점, 추가 목표 300점, 지켜 낸 아군은 최대 400점입니다. 빨리 이기면 최대 300점을 더 받습니다. 정해진 시간을 버티는 장에는 빠르기 점수가 없고, 지켜 낸 아군이 최대 700점입니다.</p><p>여기에 난이도(쉬움 0.8, 보통 1, 어려움 1.3)를 곱하고, 맞힌 역사 퀴즈마다 100점을 더합니다. 장마다 가장 좋은 점수를 모두 더한 것이 종합 점수입니다.</p></details>
      <details><summary>다른 사람이 이어서 할 때</summary><p>이 기기의 별, 점수, 퀴즈 기록, 모은 쪽지를 지우고 처음부터 시작합니다. 이미 올린 랭킹은 그대로 남습니다.</p><button type="button" id="rknew">새 사람으로 시작하기</button></details>
      ${R.live ? '' : '<p class="fine">지금은 미리보기라서 이 기기에만 저장됩니다. 3분 놀이터 사이트에 올리면 모두 함께 쓰는 순위표가 됩니다.</p>'}`;
    $('#rkf').onsubmit = async e => {
      e.preventDefault(); const n = $('#rkn').value.replace(/\s+/g, ' ').trim(); if (!n) { say('별명을 써 주세요.', true); return; } if (window.Badwords && window.Badwords.has(n)) { say(window.Badwords.MESSAGE, true); snd.play('no'); return; }
      const bt = $('#rkf button'); bt.disabled = true; say('올리고 있습니다…'); save.nick = n; if (!save.rkey) save.rkey = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); store();
      try { rdata = await R.submit({ k: save.rkey, n, total: total(), ch: Array.from({ length: 11 }, (_, i) => chScore(i)), d: save.sdiff }); rerr = false; save.sent = true; store(); snd.play('done'); const p = rdata.top.findIndex(r => r.k === save.rkey); drawBoard(); drawMine(p >= 0 ? `올렸습니다. 지금 종합 ${rdata.top.filter(r => r.s > rdata.top[p].s).length + 1}위입니다.` : total() ? '올렸습니다. 종합 50위 안에 들면 순위표에 보입니다.' : '올렸습니다.'); }
      catch (x) { bt.disabled = false; say(x.message === 'busy' ? '지금 올리는 친구가 많습니다. 잠시 뒤에 다시 눌러 주세요.' : '올리지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.', true); snd.play('no'); }
    };
    $('#rknew').onclick = () => { if (!confirm('이 기기에 저장된 별, 점수, 퀴즈 기록, 쪽지를 모두 지울까요?\n지우면 되돌릴 수 없습니다.')) return; Object.assign(save, { star: {}, opt: {}, quiz: {}, notes: [], scores: Array(11).fill(0), sdiff: Array(11).fill(1), nick: '', rkey: '', sent: false }); store(); drawMine('새로 시작합니다.'); drawBoard(); };
    function say(m, x) { const p = $('#rkmsg'); p.textContent = m; p.className = x ? 'bad' : ''; }
  }

  /* ═════════ 역사 도감 ═════════ */
  let tab = 'hero';
  function codex() {
    const b = $('#cxb'); b.innerHTML = ''; b.className = 'cx-' + tab; $$('#cxt button').forEach(x => { x.classList.toggle('on', x.dataset.t === tab); x.setAttribute('aria-selected', x.dataset.t === tab); });
    const card = (spr, d, extra) => { const c = el('article', 'cxc', `<div><h3>${d.name}</h3>${extra || ''}<p>${d.desc || ''}</p>${d.hist ? `<p class="hist">${d.hist}</p>` : ''}</div>`); if (spr) c.prepend(icon(spr, 44)); return c; };
    if (tab === 'hero') { Object.entries(D.heroes).forEach(([k, h]) => { if (k === 'yiship') return; b.append(el('article', 'cxc', `<span class="face big" style="${faceStyle(h.face)}"></span><div><h3>${h.name.replace(' 함대', '')}</h3><small>${h.title}</small><p class="hist">${h.hist}</p></div>`)); }); [[8, '고니시 유키나가', '일본군 1군 장수', '부산에 가장 먼저 상륙했고 평양까지 올라갔습니다. 전쟁을 끝내는 회담에도 나섰습니다.'], [9, '와키자카 야스하루', '일본 수군 장수', '용인 전투에서 이겼지만 한산도에서 이순신에게 크게 졌습니다.'], [10, '가토 기요마사', '일본군 2군 장수', '함경도까지 올라갔다가 정문부의 의병에게 밀려 물러났습니다.'], [11, '구루지마 미치후사', '일본 수군 장수', '물살이 센 바다에 익숙한 장수였지만 명량에서 목숨을 잃었습니다.'], [12, '시마즈 요시히로', '일본군 장수', '노량에서 고니시를 구하려고 큰 함대를 이끌었습니다.'], [7, '유성룡', '영의정', '이순신과 권율을 추천한 재상입니다. 전쟁의 잘못을 돌아보며 「징비록」을 썼습니다.']].forEach(h => b.append(el('article', 'cxc', `<span class="face big" style="${faceStyle(h[0])}"></span><div><h3>${h[1]}</h3><small>${h[2]}</small><p class="hist">${h[3]}</p></div>`))); b.append(el('p', 'fine', '초상은 힉스필드(AI)로 그린 상상화입니다. 실제 얼굴과 다릅니다. 이순신의 얼굴을 그린 당시 그림은 남아 있지 않습니다.')); }
    else if (tab === 'unit') Object.entries(D.units).forEach(([k, d]) => { if (k !== 'target' && k !== 'jworker' && !d.named) b.append(card(d.spr, d, d.ab ? `<small>기술 ‘${D.abils[d.ab].name}’: ${D.abils[d.ab].desc}</small>` : '')); });
    else if (tab === 'bld') { Object.values(D.buildings).forEach(d => { if (d.hist) b.append(card(d.spr, d)); }); Object.values(D.techs).forEach(d => { const c = card(null, d); c.prepend(el('span', 'han', d.icon)); b.append(c); }); }
    else if (tab === 'time') { const o = el('ol', 'tl'); D.timeline.forEach(t => o.append(el('li', t[2] ? 'big' : '', `<time>${t[0]}</time><span>${t[1]}</span>`))); b.append(o, el('p', 'fine', '날짜는 모두 음력입니다.')); }
    else { if (!save.notes.length) b.append(el('p', 'fine', '전투 중에 나타나는 역사 쪽지가 이곳에 모입니다. 캠페인을 시작해 보세요.')); save.notes.forEach(n => b.append(el('article', 'cxc', `<div><h3>${n[0]}</h3><p class="hist">${n[1]}</p></div>`))); }
  }
  $$('#cxt button').forEach(b => b.onclick = () => { tab = b.dataset.t; snd.play('click'); codex(); });

  $('#bCamp').onclick = () => campaign(); $('#bFree').onclick = () => campaign(0); $('#bDex').onclick = () => { codex(); show('dex'); }; $('#rkmap').onclick = () => campaign(); $('#bRank').onclick = () => ranking(); $('#cRank').onclick = () => ranking(-1); $('#bHow').onclick = () => $('#how').showModal(); $$('.home').forEach(b => b.onclick = () => show('title'));
  $('#all').onclick = () => { save.all = !save.all; store(); $('#all').textContent = save.all ? '차례대로 열기' : '모든 장 열기 (선생님용)'; drawMap(); drawCard(); }; $('#all').textContent = save.all ? '차례대로 열기' : '모든 장 열기 (선생님용)';
  Promise.all([load('atlas', 'atlas.webp'), load('land', 'land.webp'), load('sea', 'sea.webp'), load('worker', 'worker.webp'), load('motion', 'motion.webp'), document.fonts ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]) : 0]).then(() => { $('#boot').hidden = true; $$('#title .menu button').forEach(b => b.disabled = false); }).catch(() => { $('#boot').textContent = '그림을 불러오지 못했습니다. 새로고침해 주세요.'; });
  window.IJ.ui = { startGame, frame, state: ui, save };
})();
