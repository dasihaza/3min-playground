/* ===== 몬수디 수학 문제 =====
   학년별로 '그 학년까지 배우는' 아주 간단한 연산만 내요.
   문제 한 개 = { t:[보여 줄 조각들], a:정답(숫자), key:겹침 확인용 }
     조각: 글자 / {n:분자, d:분모} / BOX(답 쓰는 칸)
     분수 답은 분모를 알려 주고 분자만 쓰게 해요. (예: 2/7 + 3/7 = □/7)
   새 문제 종류를 넣으려면 아래 TYPES 의 학년 목록에 [비중, 함수]를 더해 주세요. */
(function(root){
  var BOX = '□';
  function r(a, b){ return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(l){ return l[r(0, l.length - 1)]; }
  function tidy(v){ return Number(v.toFixed(4)); }             // 0.1+0.2 같은 오차 지우기
  function eq(parts, a){ return { t: parts.concat(['=', BOX]), a: tidy(a) }; }
  function fr(n, d){ return { n: n, d: d }; }
  function eqFr(parts, n, d){ return { t: parts.concat(['=', fr(BOX, d)]), a: n }; }

  /* ---------- 3학년 ---------- */
  function table(){ var a = r(2, 9), b = r(2, 9); return eq([a, '×', b], a * b); }
  function divTable(){ var a = r(2, 9), b = r(2, 9); return eq([a * b, '÷', a], b); }
  function add2(){ var a = r(11, 79), b = r(11, 99 - a > 11 ? 99 - a : 11); return eq([a, '+', b], a + b); }
  function sub2(){ var a = r(31, 99), b = r(11, a - 10); return eq([a, '−', b], a - b); }
  function add3(){ var a = r(11, 49) * 10, b = r(11, 49) * 10; return eq([a, '+', b], a + b); }
  function sub3(){ var a = r(40, 98) * 10, b = r(11, 30) * 10; return eq([a, '−', b], a - b); }
  function mul21(){ var b = r(2, 4), a = r(1, Math.floor(9 / b)) * 10 + r(1, Math.floor(9 / b)); return eq([a, '×', b], a * b); }

  /* ---------- 4학년 ---------- */
  function mulTens(){ var a = r(2, 9) * pick([10, 100]), b = r(2, 9) * 10; return eq([a, '×', b], a * b); }
  function mul21c(){ var a = r(12, 39), b = r(3, 6); return eq([a, '×', b], a * b); }
  function div21(){ var b = r(2, 6), q = r(11, Math.floor(96 / b)); return eq([b * q, '÷', b], q); }
  function divTens(){ var b = r(2, 9), q = r(2, 9); return eq([b * q * 10, '÷', b * 10], q); }
  function frAdd(){ var d = r(5, 12), a = r(1, d - 3), b = r(1, d - a - 1); return eqFr([fr(a, d), '+', fr(b, d)], a + b, d); }
  function frSub(){ var d = r(5, 12), a = r(3, d - 1), b = r(1, a - 1); return eqFr([fr(a, d), '−', fr(b, d)], a - b, d); }
  function decAdd(){ var a = r(1, 25), b = r(1, 9); return eq([a / 10, '+', b / 10], (a + b) / 10); }
  function decSub(){ var a = r(8, 29), b = r(1, 7); return eq([a / 10, '−', b / 10], (a - b) / 10); }

  /* ---------- 5학년 ---------- */
  function mixAdd(){ var a = r(2, 20), b = r(2, 9), c = r(2, 6); return eq([a, '+', b, '×', c], a + b * c); }
  function mixSub(){ var b = r(2, 6), c = r(2, 5), a = b * c + r(2, 20); return eq([a, '−', b, '×', c], a - b * c); }
  function mixParen(){ var a = r(2, 6), b = r(1, 4), c = r(2, 6); return eq(['(', a, '+', b, ')', '×', c], (a + b) * c); }
  function mixDiv(){ var b = r(2, 6), q = r(2, 6), a = r(3, 20); return eq([a, '+', b * q, '÷', b], a + q); }
  function decMul(){ var a = r(2, 9), b = r(2, 9); return Math.random() < .5 ? eq([a / 10, '×', b], a * b / 10) : eq([b, '×', a / 10], a * b / 10); }
  function decMulDec(){ var a = r(2, 9), b = r(2, 9); return eq([a / 10, '×', b / 10], a * b / 100); }
  function frAddDiff(){ var d = r(2, 5), k = r(2, 3), D = d * k, a = r(1, d - 1), b = r(1, Math.max(1, D - a * k - 1)); return eqFr([fr(a, d), '+', fr(b, D)], a * k + b, D); }
  function frMulInt(){ var d = r(2, 6), a = r(1, d - 1), k = r(2, 5); return eq([fr(a, d), '×', d * k], a * k); }
  function frMul(){ var b = r(2, 5), d = r(2, 5), a = r(1, b - 1), c = r(1, d - 1); return eqFr([fr(a, b), '×', fr(c, d)], a * c, b * d); }

  /* ---------- 6학년 ---------- */
  function frDivInt(){ var n = r(2, 4), q = r(1, 4), d = pick([5, 7, 9, 11, 13].filter(function(x){ return x > n * q; }).concat([17])); return eqFr([fr(n * q, d), '÷', n], q, d); }
  function frDivFr(){ var n = r(1, 4), q = r(2, 4), d = n * q + r(1, 4); return eq([fr(n * q, d), '÷', fr(n, d)], q); }
  function intDivUnit(){ var a = r(2, 9), d = r(2, 9); return eq([a, '÷', fr(1, d)], a * d); }
  function decDivInt(){ var b = r(2, 9), q = r(2, 9); return eq([b * q / 10, '÷', b], q / 10); }
  function decDivDec(){ var b = r(2, 9), q = r(2, 9); return eq([b * q / 10, '÷', b / 10], q); }

  var TYPES = {
    3: [[3, table], [3, divTable], [2, add2], [2, sub2], [1, add3], [1, sub3], [2, mul21]],
    4: [[1, table], [1, divTable], [2, mulTens], [2, mul21c], [2, div21], [2, divTens], [2, frAdd], [2, frSub], [2, decAdd], [2, decSub]],
    5: [[1, table], [1, div21], [1, divTens], [2, mixAdd], [2, mixSub], [2, mixParen], [1, mixDiv], [3, decMul], [1, decMulDec], [2, frAddDiff], [2, frMulInt], [1, frMul]],
    6: [[1, table], [1, mixAdd], [1, mixParen], [2, decMul], [1, frMulInt], [2, frAddDiff], [3, frDivInt], [3, frDivFr], [2, intDivUnit], [3, decDivInt], [3, decDivDec]]
  };

  function make(grade){
    var list = TYPES[grade], sum = 0, i;
    for(i = 0; i < list.length; i++) sum += list[i][0];
    var x = Math.random() * sum;
    for(i = 0; i < list.length; i++){ x -= list[i][0]; if(x < 0) break; }
    var q = list[Math.min(i, list.length - 1)][1]();
    q.key = JSON.stringify(q.t);
    return q;
  }
  /* 최근에 나온 문제(recent)는 피해서 내요 */
  function next(grade, recent){
    var q, n = 0;
    do { q = make(grade); n++; } while(recent && recent.indexOf(q.key) >= 0 && n < 40);
    if(recent){ recent.push(q.key); if(recent.length > 40) recent.shift(); }
    return q;
  }
  function check(q, text){ return text !== '' && text !== '.' && Math.abs(Number(text) - q.a) < 1e-9; }

  root.MonQuiz = { next: next, check: check, BOX: BOX, TYPES: TYPES };
})(typeof window !== 'undefined' ? window : globalThis);
