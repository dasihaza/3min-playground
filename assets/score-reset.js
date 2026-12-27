/* ===== 웹게임 전체 순위 초기화 =====
   메인 화면 맨 아래 전구를 누르면 모든 웹게임의 순위표를 지우고,
   초기화 표시(farm_rankings/score_reset)를 새로 남겨요.
   이 파일을 불러오는 페이지는 열릴 때 그 표시를 확인해서,
   이 기기에 남은 예전 점수(최고 기록·단계별 점수·별)도 지워요. */
(function(){
  var API_KEY = "AIzaSyAqXsG8npxettrCRH3MbZwFZGLg5aehxdw";
  var BASE = "projects/min-playground/databases/(default)/documents/";
  var DOCS_URL = "https://firestore.googleapis.com/v1/" + BASE;
  var MARK = "farm_rankings/score_reset";
  var SEEN_KEY = "sambun-score-reset";

  /* 지울 순위표 : [문서 경로, 순위 목록 칸 이름] */
  var BOARDS = [
    ["farm_rankings/getbeol_top5", "top5"],         // 갯벌을 지키자! (보통)
    ["farm_rankings/getbeol_easy_top5", "top5"],    // 갯벌을 지키자! (쉬움)
    ["farm_rankings/baramgil_top", "top"],          // 바람길
    ["farm_rankings/balloon_prince_top", "top"],    // 딱 맞게 부풀려라
    ["farm_rankings/gas_hero_top", "top"],          // 기체 히어로 출동!
    ["farm_rankings/sound_post_top", "top"],        // 또롱이의 소리 우체국
    ["farm_rankings/climate_hero_top", "top"],      // 기후 히어로: 지구를 구해 줘!
    ["farm_rankings/clinic_top", "top"],            // 튼튼 소아과 병원놀이
    ["farm_rankings/winter_home_top", "top"],       // 우리 집 겨울나기
    ["farm_rankings/eco_rich_top5_v2", "top5"],     // 친환경 농부
    ["farm_rankings/maeul_kiugi_top", "top"],       // 마을 키우기
    ["farm_rankings/monjoun_top", "top"],           // 몬조운
    ["farm_rankings/monsudi_top_3", "top"],         // 몬수디 3학년
    ["farm_rankings/monsudi_top_4", "top"],         // 몬수디 4학년
    ["farm_rankings/monsudi_top_5", "top"],         // 몬수디 5학년
    ["farm_rankings/monsudi_top_6", "top"],         // 몬수디 6학년
    ["farm_rankings/imjin_war_top", "top"],         // 임진왜란: 난중일기
    ["flag_rankings/diff_8", "top3"],               // 세계 국기 짝 맞추기
    ["flag_rankings/diff_15", "top3"],
    ["flag_rankings/diff_25", "top3"]
  ];

  /* 이 기기에 남은 점수 : 최고 기록은 지우고, 진행 기록은 열린 단계만 남겨요
     (기후 히어로 이어 하기 기록 climateHeroSave는 긴 게임이라 지우지 않아요) */
  var BEST_KEYS = ["getbeol-best", "getbeol-best-easy", "climateHeroRank", "clinicBest", "clinicRank", "eco-rich-local-top5-v2", "monjoun-best"];
  var PROGRESS_KEYS = ["bubble-prince-v1", "gas-hero-v1", "sound-post-progress", "winter-home-progress", "baramgil", "imjin-save-1"];

  function clearLocal(){
    var changed = false;
    BEST_KEYS.forEach(function(k){
      if(localStorage.getItem(k) !== null){ localStorage.removeItem(k); changed = true; }
    });
    PROGRESS_KEYS.forEach(function(k){
      var p = null;
      try{ p = JSON.parse(localStorage.getItem(k) || "null"); }catch(e){}
      if(!p || typeof p !== "object") return;
      var had = false;
      if(Array.isArray(p.scores) && p.scores.some(function(s){ return s > 0; })){ had = true; p.scores = p.scores.map(function(){ return 0; }); }
      if(Array.isArray(p.stars) && p.stars.some(function(s){ return s > 0; })){ had = true; p.stars = []; }
      if(had){ localStorage.setItem(k, JSON.stringify(p)); changed = true; }
    });
    return changed;
  }

  function readMark(){
    return fetch(DOCS_URL + MARK + "?key=" + API_KEY).then(function(r){
      if(r.status === 404) return "";
      if(!r.ok) throw new Error("HTTP " + r.status);
      return r.json().then(function(d){ return (d.fields && d.fields.id && d.fields.id.stringValue) || ""; });
    });
  }

  /* 페이지가 열릴 때 : 초기화 표시가 바뀌었으면 이 기기 점수도 지워요 */
  function syncLocal(reloadIfChanged){
    readMark().then(function(id){
      if(!id) return;
      var seen = null;
      try{ seen = localStorage.getItem(SEEN_KEY); }catch(e){ return; }
      if(seen === id) return;
      var changed = false;
      try{ changed = clearLocal(); localStorage.setItem(SEEN_KEY, id); }catch(e){ return; }
      // 게임은 시작할 때 점수를 이미 읽어 두었으니, 지운 게 있으면 새로 불러와요
      if(changed && reloadIfChanged) location.reload();
    }).catch(function(){});
  }

  /* 관리자 전구 : 모든 순위표와 초기화 표시를 한 번에 써요 (하나라도 실패하면 아무것도 안 바뀌어요) */
  function resetAll(idToken){
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var writes = BOARDS.map(function(b){
      var fields = {}; fields[b[1]] = { arrayValue: {} };
      return { update: { name: BASE + b[0], fields: fields } };
    });
    writes.push({ update: { name: BASE + MARK, fields: {
      id: { stringValue: id },
      at: { timestampValue: new Date().toISOString() }
    } } });
    return fetch(DOCS_URL.slice(0, -1) + ":commit?key=" + API_KEY, {
      method: "POST",
      // 선생님 계정 로그인 표(토큰)를 함께 보내야 보안 규칙이 초기화를 허락해요
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
      body: JSON.stringify({ writes: writes })
    }).then(function(r){
      if(!r.ok) return r.text().then(function(t){ throw new Error("HTTP " + r.status + " " + t.slice(0, 200)); });
      try{ clearLocal(); localStorage.setItem(SEEN_KEY, id); }catch(e){}
    });
  }

  /* 관리자 확인은 구글 로그인으로 해요 (assets/admin-auth.js) */
  function adminResetAll(){
    SambunAdmin.run({
      bulb: document.getElementById("resetBulb"),
      ask: function(){ return confirm("모든 웹게임의 순위를 지울까요?\n학생들 기기에 저장된 최고 기록과 점수도 다음에 접속할 때 함께 지워져요.\n지우면 되돌릴 수 없어요."); },
      action: function(_, idToken){ return resetAll(idToken); },
      done: "✅ 모든 웹게임 순위를 초기화했어요."
    });
  }

  var bulb = document.getElementById("resetBulb");
  if(bulb){
    bulb.onclick = adminResetAll;
    syncLocal(false);
  } else {
    syncLocal(true);
  }
})();
