/* 미래직업체험 — 소리
   배경음악: title(시작 화면) · game(인생판) · result(결과 카드), 힉스필드(ElevenLabs Music)로 만든 mp3
   효과음: 파일 없이 Web Audio로 그 자리에서 합성해요 (가볍고 저작권 걱정 없음)
   Sound.bgm('game')  Sound.sfx('correct')  Sound.toggleMusic()  Sound.toggleSfx() */
window.Sound = (() => {
  const BASE = '../assets/future-job/';
  const KEY = 'futurejob_sound_v1';
  const VOL = { title: 0.32, game: 0.26, result: 0.34 };
  let pref = { music: true, sfx: true };
  try { Object.assign(pref, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  const savePref = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) {} };

  /* ───── 배경음악 ───── */
  const tracks = {};
  let want = null, cur = null, unlocked = false;
  function audio(name) {
    if (!tracks[name]) {
      const a = new Audio(BASE + 'bgm_' + name + '.mp3');
      a.loop = name !== 'result'; a.preload = 'auto'; a.volume = 0;
      if (name === 'result') a.onended = () => { if (want === 'result') bgm('game'); };
      tracks[name] = a;
    }
    return tracks[name];
  }
  function fade(a, to, ms, done) {
    clearInterval(a._f);
    const from = a.volume, t0 = performance.now();
    a._f = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) { clearInterval(a._f); done && done(); }
    }, 40);
  }
  function bgm(name) {
    want = name;
    if (!pref.music || !unlocked) return;
    if (cur === name) return;
    const old = cur && tracks[cur];
    if (old) fade(old, 0, 700, () => old.pause());
    cur = name;
    const a = audio(name);
    if (name === 'result') a.currentTime = 0;
    const p = a.play();
    if (p && p.catch) p.catch(() => { cur = null; });
    fade(a, VOL[name], 900);
  }
  function stopMusic() { for (const a of Object.values(tracks)) fade(a, 0, 400, () => a.pause()); cur = null; }
  // 브라우저는 첫 터치/클릭 뒤에야 소리를 내 줘요
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    ctx();
    if (want) bgm(want);
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    const a = cur && tracks[cur]; if (!a) return;
    document.hidden ? a.pause() : pref.music && a.play().catch(() => {});
  });

  /* ───── 효과음 (Web Audio 합성) ───── */
  let AC = null, master = null;
  function ctx() {
    if (!AC) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      AC = new C(); master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination);
    }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  // 음 하나: 주파수(또는 [시작,끝]), 시작 시각, 길이, 파형, 크기
  function tone(f, t, dur, type = 'sine', vol = 0.3, opt = {}) {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type;
    const t0 = AC.currentTime + t;
    if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], t0); o.frequency.exponentialRampToValueAtTime(f[1], t0 + dur); }
    else o.frequency.setValueAtTime(f, t0);
    if (opt.detune) o.detune.value = opt.detune;
    const atk = opt.atk || 0.008;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = o;
    if (opt.lp) { const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = opt.lp; o.connect(fl); node = fl; }
    node.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // 종소리(배음 2개를 겹쳐 반짝이게)
  function bell(f, t, dur = 0.6, vol = 0.22) { tone(f, t, dur, 'sine', vol); tone(f * 2.01, t, dur * 0.6, 'sine', vol * 0.35); tone(f * 3.98, t, dur * 0.3, 'sine', vol * 0.12); }
  function noise(t, dur, vol = 0.15, hp = 2000) {
    const len = Math.max(1, AC.sampleRate * dur | 0), buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
    s.buffer = buf; fl.type = 'highpass'; fl.frequency.value = hp; g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(master); s.start(AC.currentTime + t);
  }
  const N = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880, B5: 987.8, C6: 1046.5, E6: 1318.5, G6: 1568 };

  const FX = {
    click()  { tone([520, 880], 0, 0.07, 'sine', 0.18); },                                   // 버튼 톡
    select() { tone([660, 990], 0, 0.08, 'triangle', 0.2); tone(1320, 0.06, 0.12, 'sine', 0.12); }, // 캐릭터·선택 콕
    open()   { tone([300, 620], 0, 0.12, 'sine', 0.22); tone([600, 1000], 0.05, 0.1, 'sine', 0.1); }, // 카드 뿅
    spin() {                                                                                  // 룰렛 다르르륵 (점점 느려짐)
      let t = 0, gap = 0.035;
      for (let i = 0; i < 28 && t < 1.6; i++) { tone(1400 + (i % 2) * 300, t, 0.03, 'square', 0.05, { lp: 3000 }); t += gap; gap *= 1.09; }
    },
    step(i = 0) { const f = [N.C5, N.D5, N.E5][i % 3]; tone([f * 0.75, f * 1.25], 0, 0.14, 'triangle', 0.2); }, // 말 통통
    stop()   { bell(N.G5, 0, 0.5, 0.2); bell(N.E5, 0.16, 0.7, 0.2); },                          // 멈춤 칸 딩동
    correct(){ [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => bell(f, i * 0.09, 0.5, 0.2)); },       // 딩동댕
    gentle() { tone(N.G4, 0, 0.22, 'sine', 0.2); tone(N.E4, 0.2, 0.35, 'sine', 0.18); },         // 아쉬워요 (부드럽게)
    good()   { bell(N.E5, 0, 0.35, 0.16); bell(N.A5, 0.08, 0.5, 0.16); },                        // 일반 선택 완료
    spark()  { [N.C6, N.E6, N.G6, N.E6 * 2].forEach((f, i) => tone(f, 0.05 + i * 0.05, 0.25, 'sine', 0.09)); noise(0, 0.25, 0.05, 6000); }, // 💡 반짝
    lucky()  { [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6, N.D5 * 2, N.E6].forEach((f, i) => tone(f, i * 0.045, 0.4, 'triangle', 0.12)); }, // 행운 하프
    job() {                                                                                    // 직업 결정 빰빠밤
      const brass = (f, t, d) => { tone(f, t, d, 'sawtooth', 0.12, { lp: 1800, atk: 0.03 }); tone(f, t, d, 'sawtooth', 0.08, { lp: 1800, atk: 0.03, detune: 8 }); };
      brass(N.G4, 0, 0.15); brass(N.G4, 0.16, 0.15); brass(N.C5, 0.32, 0.6); brass(N.E5, 0.32, 0.6); brass(N.G5, 0.32, 0.7);
      noise(0.32, 0.4, 0.06, 5000);
    },
    party() {                                                                                  // 결과 카드 축하
      const seq = [N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6];
      seq.forEach((f, i) => bell(f, i * 0.1, 0.6, 0.18));
      noise(0.6, 0.6, 0.07, 4000);
    },
    toast()  { tone([880, 1320], 0, 0.1, 'sine', 0.12); }
  };
  function sfx(name, arg) {
    if (!pref.sfx || !FX[name]) return;
    if (!ctx()) return;
    try { FX[name](arg); } catch (e) {}
  }

  /* ───── 켜기/끄기 ───── */
  function toggleMusic() { pref.music = !pref.music; savePref(); if (pref.music) { unlocked = true; const w = want; cur = null; bgm(w || 'title'); } else stopMusic(); return pref.music; }
  function toggleSfx() { pref.sfx = !pref.sfx; savePref(); if (pref.sfx) sfx('click'); return pref.sfx; }
  return { bgm, sfx, toggleMusic, toggleSfx, get music() { return pref.music; }, get fx() { return pref.sfx; } };
})();
