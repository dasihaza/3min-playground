/* 3분 놀이터 — 콘텐츠 이용 통계 기록기 (밸런스게임 원그래프용 stats.js 와는 별개)
 *
 * 콘텐츠 페이지에 <script src="../assets/usage-stats.js" defer></script> 한 줄만 넣으면
 * 아래 숫자를 Firebase 에 모읍니다. 이름·IP 같은 개인정보는 저장하지 않습니다.
 *
 *   stats/daily/{날짜(한국시각)}/{콘텐츠}/v  방문 수 (같은 기기에서 30분 안에 다시 열면 1번으로 셈)
 *   stats/daily/{날짜(한국시각)}/{콘텐츠}/u  이용자 수 (같은 기기는 콘텐츠마다 하루 1번만)
 *   stats/daily/{날짜(한국시각)}/{콘텐츠}/s  이용 시간(초) — 화면을 실제로 보고 있던 시간만
 *   stats/site/{날짜(한국시각)}/u            사이트 전체 순 이용자 (같은 기기는 콘텐츠를 여러 개 써도 하루 1번만)
 *   stats/live/{콘텐츠}/{임시번호}            지금 보고 있음 표시 (30초마다 갱신, 떠나면 지움)
 *
 * 기록하지 않는 경우
 *   - 3min-playground.com 이 아닌 곳(내 컴퓨터에서 미리보기 등)
 *   - 통계 페이지에서 "이 기기 집계 제외"를 누른 기기
 *   - 검색 로봇·광고 로봇·자동 프로그램
 *   - 크롬이 미리 불러오기만 하고 실제로 열지 않은 페이지 (실제로 열리는 순간부터 셈)
 */
(function () {
  'use strict';

  var DB = 'https://min-playground-default-rtdb.asia-southeast1.firebasedatabase.app';
  var FLUSH_EVERY = 30;                 // 30초마다 모아서 보냄
  var MAX_SESSION = 2 * 3600;           // 한 번 열어 두고 2시간이 넘으면 더 세지 않음 (켜 두고 잊은 탭)
  var VISIT_GAP = 30 * 60 * 1000;       // 30분 안에 같은 콘텐츠를 다시 열면(새로고침, 다시하기) 같은 방문
  var BOT_RE = /bot[\/;)+_-]|crawl|scrap|spider|slurp|mediapartners|adsbot|google-inspectiontool|lighthouse|headless|phantom|puppeteer|playwright|selenium|facebookexternalhit|yeti|daumoa|bingpreview/i;

  try {
    if (!/(^|\.)3min-playground\.com$/.test(location.hostname)) return;
    if (localStorage.getItem('stats-off') === '1') return;
  } catch (e) { /* localStorage 를 못 쓰는 환경이어도 계속 */ }
  if (navigator.webdriver || BOT_RE.test(navigator.userAgent || '')) return;

  var slug = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  try { slug = decodeURIComponent(slug); } catch (e) {}
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return;

  // 크롬이 미리 불러온 페이지는 실제로 화면에 나타날 때 시작
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', start, { once: true });
  } else {
    start();
  }

  function start() {
    function kstDate() {
      return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    }
    function put(path, body, keepalive) {
      try {
        fetch(DB + '/' + path + '.json', {
          method: 'PUT',
          body: JSON.stringify(body),
          keepalive: !!keepalive
        }).catch(function () {});
      } catch (e) {}
    }
    function inc(field, n, keepalive) {
      put('stats/daily/' + kstDate() + '/' + slug + '/' + field, { '.sv': { increment: n } }, keepalive);
    }
    function store(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
    function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

    var today = kstDate();

    // 1) 방문 수: 30분 넘게 쉬었다가 열었거나, 날짜가 바뀌었을 때만 새 방문
    //    (마지막으로 화면을 보고 있던 때를 기준으로 하므로 새로고침·다시하기는 같은 방문)
    var lastKey = 'stats-last-' + slug;
    var last = (read(lastKey) || '').split('|'); // "날짜|시각"
    var lastTime = parseInt(last[1], 10) || 0;
    if (last[0] !== today || Date.now() - lastTime > VISIT_GAP) inc('v', 1);
    store(lastKey, today + '|' + Date.now());

    // 2) 이용자 수: 콘텐츠마다 하루 1번, 사이트 전체로도 하루 1번
    if (read('stats-seen-' + slug) !== today) {
      store('stats-seen-' + slug, today);
      inc('u', 1);
    }
    if (read('stats-seen-site') !== today) {
      store('stats-seen-site', today);
      put('stats/site/' + today + '/u', { '.sv': { increment: 1 } });
    }

    // 3) 이용 시간: 화면이 보이는 동안만 1초씩 셈
    var pending = 0;  // 아직 안 보낸 초
    var total = 0;    // 이번에 연 뒤로 센 초

    function flush(keepalive) {
      if (pending <= 0) return;
      var n = Math.min(pending, 120);
      pending -= n;
      inc('s', n, keepalive);
    }

    setInterval(function () {
      if (document.visibilityState !== 'visible' || total >= MAX_SESSION) return;
      pending++;
      total++;
      if (pending >= FLUSH_EVERY) {
        flush(false);
        store(lastKey, kstDate() + '|' + Date.now()); // 보고 있는 동안은 방문이 이어짐
      }
    }, 1000);

    // 4) 지금 접속 중: 화면이 보이는 동안 30초마다 "여기 있어요" 표시를 새로 고침
    //    임시번호는 페이지를 열 때마다 새로 만들어서 누구인지 알 수 없습니다.
    var sid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    var liveUrl = DB + '/stats/live/' + slug + '/' + sid + '.json';
    var liveOn = false;
    function liveSet(on, keepalive) {
      if (on && total >= MAX_SESSION) on = false;
      if (!on && !liveOn) return;
      liveOn = on;
      try {
        fetch(liveUrl, on
          ? { method: 'PUT', body: JSON.stringify({ '.sv': 'timestamp' }) }
          : { method: 'DELETE', keepalive: !!keepalive }
        ).catch(function () {});
      } catch (e) {}
    }
    if (document.visibilityState === 'visible') liveSet(true);
    setInterval(function () {
      if (document.visibilityState === 'visible') liveSet(true);
    }, 30000);

    // 다른 탭으로 가거나 창을 닫을 때 남은 시간을 보내고, 접속 중 표시를 지움
    function leave() {
      flush(true);
      liveSet(false, true);
      if (total > 0) store(lastKey, kstDate() + '|' + Date.now());
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') leave();
      else liveSet(true);
    });
    window.addEventListener('pagehide', leave);
  }
})();
