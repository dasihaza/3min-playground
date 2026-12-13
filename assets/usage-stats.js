/* 3분 놀이터 — 콘텐츠 이용 통계 기록기 (밸런스게임 원그래프용 stats.js 와는 별개)
 *
 * 콘텐츠 페이지에 <script src="../assets/usage-stats.js" defer></script> 한 줄만 넣으면
 * 아래 숫자를 Firebase 에 모읍니다. 이름·IP 같은 개인정보는 저장하지 않습니다.
 *
 *   stats/daily/{날짜(한국시각)}/{콘텐츠}/v  방문 수 (페이지를 연 횟수)
 *   stats/daily/{날짜(한국시각)}/{콘텐츠}/u  이용자 수 (같은 기기는 하루 1번만)
 *   stats/daily/{날짜(한국시각)}/{콘텐츠}/s  이용 시간(초) — 화면을 실제로 보고 있던 시간만
 *   stats/live/{콘텐츠}/{임시번호}            지금 보고 있음 표시 (30초마다 갱신, 떠나면 지움)
 *
 * 통계 페이지(stats.html)에서 "이 기기 집계 제외"를 누르면 그 기기는 기록하지 않습니다.
 */
(function () {
  'use strict';

  var DB = 'https://min-playground-default-rtdb.asia-southeast1.firebasedatabase.app';
  var FLUSH_EVERY = 30;        // 30초마다 모아서 보냄
  var MAX_SESSION = 2 * 3600;  // 한 번 열어 두고 2시간이 넘으면 더 세지 않음 (켜 두고 잊은 탭)

  try {
    if (!/(^|\.)3min-playground\.com$/.test(location.hostname)) return; // 내 컴퓨터에서 미리보기할 때는 기록 안 함
    if (localStorage.getItem('stats-off') === '1') return;
  } catch (e) { /* localStorage 를 못 쓰는 환경이어도 계속 */ }

  var slug = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  try { slug = decodeURIComponent(slug); } catch (e) {}
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return;

  function kstDate() {
    return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function inc(field, n, keepalive) {
    var url = DB + '/stats/daily/' + kstDate() + '/' + slug + '/' + field + '.json';
    try {
      fetch(url, {
        method: 'PUT',
        body: JSON.stringify({ '.sv': { increment: n } }),
        keepalive: !!keepalive
      }).catch(function () {});
    } catch (e) {}
  }

  // 1) 방문 수 + 오늘 처음이면 이용자 수
  inc('v', 1);
  try {
    var key = 'stats-seen-' + slug;
    var today = kstDate();
    if (localStorage.getItem(key) !== today) {
      localStorage.setItem(key, today);
      inc('u', 1);
    }
  } catch (e) {}

  // 2) 이용 시간: 화면이 보이는 동안만 1초씩 셈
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
    if (pending >= FLUSH_EVERY) flush(false);
  }, 1000);

  // 3) 지금 접속 중: 화면이 보이는 동안 30초마다 "여기 있어요" 표시를 새로 고침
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
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { flush(true); liveSet(false, true); }
    else liveSet(true);
  });
  window.addEventListener('pagehide', function () { flush(true); liveSet(false, true); });
})();
