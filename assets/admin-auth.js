/* ===== 관리자 확인 (구글 로그인) =====
   순위 초기화 전구를 누르면 비밀번호 대신 구글 로그인 창이 떠요.
   선생님 계정으로 로그인했을 때만 초기화하고, 끝나면 바로 로그아웃해요.
   진짜 잠금은 파이어베이스 보안 규칙(firebase/firestore.rules)이 해요.
   이 파일은 화면 안내만 맡고, 규칙이 선생님 계정이 아닌 초기화를 거절해요.

   사용법 (게임 페이지의 게임 스크립트보다 뒤에서 불러 주세요)
     SambunAdmin.run({
       bulb: 전구 버튼,
       ask: () => confirm("…지울까요?"),      // 취소하면 아무것도 안 해요. 값을 돌려주면 action에 넘겨줘요
       action: (answer, idToken) => Promise,  // 실제로 지우는 일
       done: "✅ 순위를 초기화했어요."
     }); */
(function(){
  var ADMIN_EMAIL = "dasihaza@gmail.com";
  var CDN = "https://www.gstatic.com/firebasejs/10.4.0/";
  var CONFIG = {
    apiKey: "AIzaSyAqXsG8npxettrCRH3MbZwFZGLg5aehxdw",
    authDomain: "min-playground.firebaseapp.com",
    projectId: "min-playground",
    storageBucket: "min-playground.firebasestorage.app",
    messagingSenderId: "472071492052",
    appId: "1:472071492052:web:00263046925133e55a4641"
  };

  function load(src){
    return new Promise(function(res, rej){
      var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  // 로그인 창은 전구를 누른 그 순간에 바로 열어야 막히지 않아서, 로그인 도구를 미리 불러 둬요
  var ready = false;
  (window.firebase ? Promise.resolve() : load(CDN + "firebase-app-compat.js"))
    .then(function(){ return firebase.auth ? null : load(CDN + "firebase-auth-compat.js"); })
    .then(function(){ ready = true; })
    .catch(function(){});

  function why(e){
    var code = e && e.code || "";
    if(code === "auth/popup-blocked") return "로그인 창이 막혔어요. 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요.";
    if(code === "auth/unauthorized-domain") return "이 주소에서는 구글 로그인을 쓸 수 없어요.\n파이어베이스 콘솔 > Authentication > 설정 > 승인된 도메인에 3min-playground.com을 넣어 주세요.";
    if(code === "auth/operation-not-allowed") return "구글 로그인이 꺼져 있어요.\n파이어베이스 콘솔 > Authentication > 로그인 방법에서 Google을 켜 주세요.";
    if(code === "permission-denied" || /permission|PERMISSION_DENIED|403/.test(e && e.message || "")) return "순위 서버가 초기화를 거절했어요.\n선생님 계정으로 로그인했는지, 보안 규칙을 게시했는지 확인해 주세요.";
    return "초기화하지 못했어요.\n" + (e && e.message ? e.message : "");
  }

  function run(opts){
    if(!ready){ alert("로그인 도구를 불러오는 중이에요. 잠시 후 다시 눌러 주세요."); return; }
    if(!firebase.apps.length) firebase.initializeApp(CONFIG);
    var auth = firebase.auth();
    var provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    var bulb = opts.bulb;
    var CANCEL = {};
    auth.signInWithPopup(provider).then(function(r){
      var email = r.user && r.user.email;
      if(email !== ADMIN_EMAIL || !r.user.emailVerified){
        throw { message: "선생님 계정으로만 초기화할 수 있어요." + (email ? "\n(로그인한 계정: " + email + ")" : "") };
      }
      var answer = opts.ask ? opts.ask() : true;
      if(answer === null || answer === false || answer === undefined) throw CANCEL;
      if(bulb) bulb.classList.add("on");
      return r.user.getIdToken().then(function(token){ return opts.action(answer, token); });
    }).then(function(){
      alert(opts.done || "✅ 순위를 초기화했어요.");
    }).catch(function(e){
      if(e === CANCEL || (e && e.code === "auth/popup-closed-by-user") || (e && e.code === "auth/cancelled-popup-request")) return;
      // 로그인·서버 오류는 알기 쉬운 말로, 그 밖의 안내(선생님 계정 아님 등)는 그대로 보여 줘요
      var known = e && (e.code || /permission|403/i.test(e.message || ""));
      alert(known || !(e && e.message) ? why(e) : e.message);
    }).then(function(){
      if(bulb) bulb.classList.remove("on");
      auth.signOut().catch(function(){});
    });
  }

  window.SambunAdmin = { run: run };
})();
