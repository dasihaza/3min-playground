/* 임진왜란: 난중일기 — 부대·건물·기술 자료
 * 수치를 고치면 게임 균형이 바뀝니다. 길이 단위는 칸(40px), 시간 단위는 초.
 * hp 는 체력이 아니라 '사기'입니다. 0이 되면 쓰러지지 않고 백기를 들고 물러납니다.
 */
(function () {
  'use strict';
  const D = window.IJ_DATA = {};

  /* dom: land/sea, cost: [식량, 나무, 철], pop: 인구, r: 사거리, cd: 공격 간격, sp: 이동 속도, sight: 시야
     proj: 날아가는 것(arrow/ball/shell/rocket), area: 범위 피해 반지름, vs: 상대별 배율, h: 화면 높이(px), w: 화면 너비(px) */
  D.units = {
    villager: { name: '백성', spr: 'villager', dom: 'land', hp: 45, dmg: 3, r: 1, cd: 1.5, sp: 1.7, sight: 6, cost: [50, 0, 0], pop: 1, time: 9, h: 46, work: true, key: 'B',
      desc: '자원을 모으고 건물을 짓고 고칩니다.', hist: '전쟁 중에도 농사를 짓고 군량을 나르며 성을 쌓은 것은 이름 없는 백성들이었습니다.' },
    militia: { ab: 'raid', name: '의병', spr: 'militia', dom: 'land', hp: 75, dmg: 8, r: 1.1, cd: 1.2, sp: 1.9, sight: 7, cost: [45, 10, 0], pop: 1, time: 7, h: 48, key: 'U',
      desc: '값싸고 빠르게 모이는 근접 부대.', hist: '나라가 위태롭자 양반, 농민, 노비가 신분을 넘어 스스로 일어난 군대입니다. 곽재우, 고경명, 조헌, 정문부 등이 이끌었습니다.' },
    spear: { ab: 'phalanx', name: '창병', spr: 'spear', dom: 'land', hp: 110, dmg: 10, r: 1.3, cd: 1.2, sp: 1.6, sight: 7, cost: [60, 20, 0], pop: 1, time: 10, h: 50, vs: { cav: 2 }, key: 'C',
      desc: '튼튼한 근접 부대. 기병에게 2배로 강합니다.', hist: '임진왜란 중인 1593년에 세워진 훈련도감에서는 창과 칼을 쓰는 군사를 살수, 활은 사수, 총은 포수라 불렀습니다.' },
    archer: { ab: 'rapid', name: '궁수', spr: 'archer', dom: 'land', hp: 65, dmg: 10, r: 5, cd: 1.4, sp: 1.65, sight: 8, cost: [45, 40, 0], pop: 1, time: 10, h: 50, proj: 'arrow', key: 'A',
      desc: '멀리서 활을 쏘는 부대. 가까이 붙으면 약합니다.', hist: '활은 조선군의 으뜸 무기였습니다. 물소 뿔로 만든 각궁과, 통에 넣어 쏘는 짧은 화살 편전(애기살)이 유명했습니다.' },
    gunner: { ab: 'salvo', name: '총통수', spr: 'gunner', dom: 'land', hp: 70, dmg: 24, r: 4.4, cd: 2.5, sp: 1.5, sight: 7, cost: [50, 15, 30], pop: 1, time: 13, h: 50, proj: 'ball', need: 'forge', vs: { bld: 1.5 }, key: 'G',
      desc: '승자총통을 쏘는 부대. 한 발이 묵직합니다.', hist: '승자총통은 1570년대에 김지가 만든 휴대용 화기입니다. 심지에 직접 불을 붙여야 해서, 방아쇠를 당기는 조총보다 조준이 어려웠습니다.' },
    cavalry: { ab: 'charge', name: '기병', spr: 'cavalry', dom: 'land', hp: 150, dmg: 14, r: 1.2, cd: 1.2, sp: 2.9, sight: 8, cost: [90, 0, 30], pop: 2, time: 15, h: 62, tag: 'cav', vs: { ranged: 1.6 }, key: 'H',
      desc: '빠른 돌격 부대. 활과 총 부대에 강하고 창병에 약합니다.', hist: '조선 기병은 북쪽 국경에서 여진족을 막던 정예 부대였습니다. 신립 장군이 이들을 이끌고 충주 탄금대에서 맞섰습니다.' },
    monk: { ab: 'unite', name: '승병', spr: 'monk', dom: 'land', hp: 135, dmg: 11, r: 1.2, cd: 1.1, sp: 1.7, sight: 7, cost: [75, 10, 10], pop: 1, time: 12, h: 50, regen: 1.2, key: 'M',
      desc: '스스로 사기를 되찾는 근접 부대.', hist: '서산대사 휴정이 격문을 보내자 전국의 승려들이 일어났습니다. 제자인 사명대사 유정과 처영이 크게 활약했습니다.' },
    medic: { name: '의원', spr: 'medic', dom: 'land', hp: 55, dmg: 0, r: 3.5, cd: 1, sp: 1.6, sight: 7, cost: [70, 0, 10], pop: 1, time: 13, h: 50, heal: 7, key: 'E',
      desc: '가까운 아군의 사기를 회복시킵니다.', hist: '전쟁 중 선조의 명으로 허준이 편찬을 시작한 「동의보감」은 1610년에 완성되었고, 지금은 유네스코 세계기록유산입니다.' },
    hwacha: { ab: 'barrage', name: '화차', spr: 'hwacha', dom: 'land', hp: 90, dmg: 15, r: 6.8, cd: 3.4, sp: 1, sight: 8, cost: [40, 80, 60], pop: 3, time: 22, h: 44, proj: 'rocket', area: 1.3, need: 'forge', tech: 'hwacha', key: 'W',
      desc: '한꺼번에 여러 발을 쏘아 넓은 곳을 공격합니다.', hist: '문종 때의 화차는 신기전 100발을 쏠 수 있었습니다. 임진왜란 때 변이중은 승자총통 40개를 단 화차를 만들어 행주산성에 보냈다고 전합니다.' },
    refugee: { name: '피란민', spr: 'refugee', dom: 'land', hp: 90, dmg: 0, r: 0, cd: 9, sp: 1.15, sight: 4, cost: [0, 0, 0], pop: 0, time: 1, h: 50, civ: true,
      desc: '안전한 곳으로 피해야 하는 백성 가족입니다.', hist: '전쟁은 군인만의 일이 아니었습니다. 수많은 백성이 집을 떠나야 했고, 일본으로 끌려간 사람도 많았습니다.' },
    mingcannon: { ab: 'salvo', name: '명나라 포병', spr: 'mingcannon', dom: 'land', hp: 110, dmg: 38, r: 6.5, cd: 3.4, sp: 1, sight: 8, cost: [60, 60, 70], pop: 3, time: 22, h: 50, proj: 'shell', area: 0.9, vs: { bld: 2.4 },
      desc: '성벽과 건물에 강한 대포 부대.', hist: '명나라군은 불랑기포, 호준포, 대장군포 같은 화포를 끌고 와 평양성 전투에서 큰 몫을 했습니다.' },
    mingcav: { ab: 'charge', name: '명나라 기병', spr: 'mingcav', dom: 'land', hp: 170, dmg: 15, r: 1.2, cd: 1.2, sp: 2.7, sight: 8, cost: [100, 0, 40], pop: 2, time: 16, h: 62, tag: 'cav', vs: { ranged: 1.5 },
      desc: '요동에서 온 기병 부대.', hist: '1592년 12월, 이여송이 이끄는 명나라 지원군 4만여 명(5만 명이라는 기록도 있습니다)이 압록강을 건넜습니다.' },

    hyeop: { ab: 'row', name: '협선', spr: 'hyeop', dom: 'sea', hp: 170, dmg: 9, r: 4.2, cd: 1.4, sp: 2.6, sight: 10, cost: [30, 70, 0], pop: 1, time: 11, w: 70, proj: 'arrow', fish: true, key: 'H',
      desc: '작고 빠른 배. 정찰과 고기잡이를 합니다.', hist: '큰 배를 따라다니며 연락, 정찰, 구조를 맡은 작은 배입니다. 옥포 해전 때는 15척이 함께했습니다.' },
    panok: { ab: 'broadside', name: '판옥선', spr: 'panok', dom: 'sea', hp: 600, dmg: 34, r: 6.2, cd: 2.5, sp: 1.35, sight: 9, cost: [70, 160, 40], pop: 3, time: 24, w: 116, proj: 'shell', area: 0.35, big: true, key: 'P',
      desc: '조선 수군의 주력 전함. 사거리가 길지만 느립니다.', hist: '1555년 무렵 만든 2층 전함입니다. 노 젓는 군사는 아래층, 싸우는 군사는 위층에 있었고, 바닥이 평평해 제자리에서 방향을 바꾸기 쉬웠습니다.' },
    geobuk: { ab: 'turtle', name: '거북선', spr: 'geobuk', dom: 'sea', hp: 950, dmg: 36, r: 3.6, cd: 1.8, sp: 1.65, sight: 8, cost: [100, 220, 90], pop: 4, time: 34, w: 118, proj: 'shell', area: 0.5, armor: 4, big: true, tech: 'geobuk', key: 'G',
      desc: '적진으로 돌격하는 배. 아주 튼튼해 앞장서기 좋습니다.', hist: '판옥선 위에 덮개를 씌우고 뾰족한 것을 꽂아 적이 올라타지 못하게 했습니다. 실전에는 1592년 5월 29일 사천 해전에 처음 나갔습니다.' },
    mingship: { ab: 'broadside', name: '명나라 전선', spr: 'mingship', dom: 'sea', hp: 500, dmg: 28, r: 5.2, cd: 2.4, sp: 1.6, sight: 9, cost: [70, 150, 40], pop: 3, time: 24, w: 116, proj: 'shell', area: 0.6, big: true,
      desc: '진린이 이끈 명나라 수군의 배.', hist: '1598년 7월 진린이 이끄는 명나라 수군이 고금도에서 조선 수군과 합류했습니다.' },

    jworker: { name: '왜군 짐꾼', spr: 'jworker', dom: 'land', hp: 45, dmg: 3, r: 1, cd: 1.5, sp: 1.7, sight: 6, cost: [50, 0, 0], pop: 1, time: 9, h: 46, work: true },
    jspear: { name: '왜군 창병', spr: 'jspear', dom: 'land', hp: 95, dmg: 9, r: 1.3, cd: 1.2, sp: 1.65, sight: 7, cost: [60, 20, 0], pop: 1, time: 10, h: 54, vs: { cav: 2 },
      desc: '긴 창을 든 보병(아시가루).', hist: '아시가루는 일본 전국 시대에 크게 늘어난 보병입니다. 긴 창을 들고 줄을 맞춰 싸웠습니다.' },
    jgun: { name: '왜군 조총병', spr: 'jgun', dom: 'land', hp: 65, dmg: 17, r: 4.6, cd: 2.2, sp: 1.55, sight: 7, cost: [55, 0, 30], pop: 1, time: 13, h: 48, proj: 'ball',
      desc: '조총을 쏘는 부대.', hist: '조총은 1543년 포르투갈 사람들에게서 일본에 전해졌습니다. 줄을 나누어 번갈아 쏘는 방법으로 약점인 느린 장전을 보완했습니다.' },
    jarcher: { name: '왜군 궁병', spr: 'jarcher', dom: 'land', hp: 60, dmg: 8, r: 4.6, cd: 1.4, sp: 1.6, sight: 7, cost: [45, 40, 0], pop: 1, time: 10, h: 54, proj: 'arrow',
      desc: '긴 활을 쓰는 부대.', hist: '일본 활은 사람 키보다 길고, 손잡이가 가운데보다 아래에 있습니다.' },
    jcav: { name: '왜군 기마 무사', spr: 'jcav', dom: 'land', hp: 145, dmg: 14, r: 1.2, cd: 1.2, sp: 2.7, sight: 8, cost: [90, 0, 30], pop: 2, time: 15, h: 60, tag: 'cav', vs: { ranged: 1.5 },
      desc: '말을 탄 무사.', hist: '바다를 건너야 했기 때문에 일본군 기병의 수는 많지 않았습니다.' },
    jlord: { name: '왜군 장수', spr: 'jlord', dom: 'land', hp: 420, dmg: 20, r: 1.3, cd: 1.2, sp: 1.6, sight: 8, cost: [200, 0, 100], pop: 4, time: 40, h: 60, armor: 2, boss: true,
      desc: '부대를 이끄는 장수.', hist: '도요토미 히데요시는 여러 지역의 다이묘(영주)들에게 군사를 내게 해 조선을 침략했습니다.' },
    kobaya: { name: '고바야', spr: 'kobaya', dom: 'sea', hp: 210, dmg: 9, r: 2.6, cd: 1.3, sp: 2.4, sight: 9, cost: [30, 70, 0], pop: 1, time: 11, w: 76, proj: 'ball',
      desc: '작고 빠른 왜선.', hist: '정찰과 연락을 맡은 작은 배입니다.' },
    seki: { name: '세키부네', spr: 'seki', dom: 'sea', hp: 470, dmg: 17, r: 2.4, cd: 1.2, sp: 1.95, sight: 9, cost: [60, 130, 20], pop: 2, time: 19, w: 96, proj: 'ball', big: true,
      desc: '빠르게 다가와 가까이에서 싸우는 중간 크기의 왜선.', hist: '일본 수군은 빠르게 다가가 상대 배에 올라타는 방법을 즐겨 썼습니다. 그래서 멀리서 대포를 쏘는 조선 수군에게 고전했습니다.' },
    atake: { name: '아타케부네', spr: 'atake', dom: 'sea', hp: 1050, dmg: 30, r: 3.6, cd: 2, sp: 1.2, sight: 9, cost: [100, 220, 60], pop: 4, time: 32, w: 124, proj: 'shell', area: 0.6, big: true, boss: true,
      desc: '누각이 있는 큰 왜선. 장수가 탑니다.', hist: '성의 누각을 얹은 듯한 큰 배로, 주로 지휘관이 탔습니다. 바닥이 뾰족한 배가 많아 좁은 곳에서 빨리 돌기 어려웠습니다.' },
    /* 이름 있는 적 장수. skills 를 쓰기 전에 cast 초 동안 준비하며, 그동안 혼란에 빠지면 명령이 끊깁니다. */
    konishi: { name: '고니시 유키나가', named: true, face: 8, line: '길을 열어라! 우리는 북쪽으로 가야 한다!', spr: 'jlord', dom: 'land', hp: 560, dmg: 20, r: 1.3, cd: 1.2, sp: 1.6, sight: 8, cost: [200, 0, 100], pop: 4, time: 40, h: 64, armor: 2, boss: true, skills: ['jvolley', 'jrally'] },
    kato: { name: '가토 기요마사', named: true, face: 10, line: '여기까지 오다니, 만만치 않은 상대로구나.', spr: 'jlord', dom: 'land', hp: 620, dmg: 24, r: 1.3, cd: 1.2, sp: 1.65, sight: 8, cost: [200, 0, 100], pop: 4, time: 40, h: 64, armor: 2, boss: true, skills: ['jrush', 'jvolley'] },
    wakizaka: { name: '와키자카 야스하루', named: true, face: 9, spr: 'atake', dom: 'sea', hp: 1300, dmg: 30, r: 3.6, cd: 2, sp: 1.35, sight: 9, cost: [100, 220, 60], pop: 4, time: 32, w: 130, proj: 'shell', area: 0.6, big: true, boss: true, skills: ['jchase', 'jvolley'] },
    kurushima: { name: '구루지마 미치후사', named: true, face: 11, line: '물살이라면 우리도 잘 안다. 노를 저어라!', spr: 'atake', dom: 'sea', hp: 1200, dmg: 30, r: 3.6, cd: 2, sp: 1.35, sight: 9, cost: [100, 220, 60], pop: 4, time: 32, w: 130, proj: 'shell', area: 0.6, big: true, boss: true, skills: ['jtide', 'jvolley'] },
    shimazu: { name: '시마즈 요시히로', named: true, face: 12, line: '길을 뚫어라! 고니시의 군대를 데리고 돌아간다!', spr: 'atake', dom: 'sea', hp: 1400, dmg: 32, r: 3.6, cd: 2, sp: 1.3, sight: 9, cost: [100, 220, 60], pop: 4, time: 32, w: 130, proj: 'shell', area: 0.6, big: true, boss: true, skills: ['jcannon', 'jrally'] },
    target: { name: '훈련용 표적배', spr: 'kobaya', dom: 'sea', hp: 150, dmg: 0, r: 0, cd: 9, sp: 0.5, sight: 1, cost: [0, 0, 0], pop: 0, time: 1, w: 66, desc: '화포 훈련에 쓰는 빈 배입니다.' }
  };

  /* 장수(영웅). 물러나면 본영에서 잠시 쉬고 돌아옵니다. skills: 단축키 순서대로 Z, X */
  D.heroes = {
    yi: { name: '이순신', title: '전라좌수사 · 삼도수군통제사', face: 0, spr: 'yi', dom: 'land', hp: 420, dmg: 24, r: 5.2, cd: 1.3, sp: 1.8, sight: 9, h: 58, proj: 'arrow',
      skills: ['drill', 'volley'],
      hist: '1545~1598. 임진왜란 7년 동안 조선 수군을 이끌었습니다. 싸움 전에 정보를 모으고 유리한 곳을 골라 싸웠으며, 전쟁 중에도 꾸준히 「난중일기」를 썼습니다.' },
    yiship: { name: '이순신 대장선', title: '삼도수군통제사', face: 0, spr: 'flagship', dom: 'sea', hp: 1300, dmg: 42, r: 6.6, cd: 2.2, sp: 1.5, sight: 11, w: 132, proj: 'shell', area: 0.5, armor: 3, big: true,
      skills: ['crane', 'volley'], hist: '이순신이 직접 탄 지휘선입니다. 깃발, 북, 나팔로 함대에 명령을 전했습니다.' },
    eokgi: { name: '이억기 함대', title: '전라우수사', face: 6, spr: 'flagship', dom: 'sea', hp: 950, dmg: 38, r: 6.2, cd: 2.4, sp: 1.45, sight: 10, w: 124, proj: 'shell', area: 0.8, armor: 2, big: true,
      skills: ['volley', 'shipheal'], hist: '1561~1597. 전라우수사로 이순신과 함께 여러 해전에서 싸웠습니다. 1597년 칠천량 해전에서 목숨을 잃었습니다.' },
    jinrin: { name: '진린 함대', title: '명나라 수군 도독', face: 14, spr: 'mingship', dom: 'sea', hp: 1050, dmg: 36, r: 5.6, cd: 2.3, sp: 1.5, sight: 10, w: 132, proj: 'shell', area: 0.8, armor: 2, big: true,
      skills: ['volley', 'shipheal'], hist: '명나라 수군 도독. 처음에는 이순신과 부딪치기도 했지만 나중에는 깊이 존경하게 되어, 노량에서 함께 싸웠습니다.' },
    gwon: { name: '권율', title: '전라도 순찰사 · 도원수', face: 1, spr: 'gwon', dom: 'land', hp: 480, dmg: 22, r: 1.4, cd: 1.1, sp: 1.7, sight: 9, h: 58, armor: 2,
      skills: ['stand', 'rocket'], hist: '1537~1599. 마흔여섯에 문과에 급제한 문신 출신 장수입니다. 이치와 행주산성에서 크게 이기고 도원수가 되었습니다.' },
    gwak: { name: '곽재우', title: '홍의장군 · 의병장', face: 2, spr: 'gwak', dom: 'land', hp: 400, dmg: 22, r: 1.4, cd: 1, sp: 2.9, sight: 10, h: 66, tag: 'cav',
      skills: ['trick', 'swift'], hist: '1552~1617. 경상도 의령의 선비로, 전쟁이 나자 재산을 털어 의병을 일으켰습니다. 붉은 옷을 입어 홍의장군이라 불렸습니다.' },
    kim: { name: '김시민', title: '진주 목사', face: 3, spr: 'kim', dom: 'land', hp: 420, dmg: 22, r: 5.6, cd: 1.2, sp: 1.8, sight: 9, h: 58, proj: 'arrow',
      skills: ['bomb', 'cheer'], hist: '1554~1592. 진주성에서 3,800여 명으로 훨씬 많은 적을 막아 냈습니다. 마지막 날 이마에 총탄을 맞고, 그 상처로 끝내 숨을 거두었습니다.' },
    samyeong: { name: '사명대사', title: '의승군 도대장 유정', face: 4, spr: 'samyeong', dom: 'land', hp: 460, dmg: 18, r: 1.4, cd: 1.1, sp: 1.8, sight: 9, h: 60, regen: 3,
      skills: ['cheer', 'monks'], hist: '1544~1610. 승병을 이끌고 평양성에서 싸웠습니다. 전쟁이 끝난 뒤 1604년 일본에 건너가 회담하고, 잡혀간 백성들을 데리고 돌아왔습니다.' },
    song: { name: '송상현', title: '동래 부사', face: 5, spr: 'song', dom: 'land', hp: 380, dmg: 12, r: 1.4, cd: 1.2, sp: 1.7, sight: 9, h: 58,
      skills: ['stand', 'cheer'], hist: '1551~1592. 동래성에서 길을 비켜 달라는 요구를 거절하고 끝까지 성을 지키다 순절했습니다.' },
    yeosong: { name: '이여송', title: '명나라 제독', face: 13, spr: 'mingcav', dom: 'land', hp: 480, dmg: 22, r: 1.4, cd: 1.1, sp: 2.6, sight: 9, h: 66, tag: 'cav', armor: 2,
      skills: ['bomb', 'swift'], hist: '1549~1598. 명나라 지원군을 이끌고 평양성을 되찾는 데 힘을 보탰습니다. 이어진 벽제관 전투에서는 패했습니다.' }
  };

  /* kind: buff(아군 강화) stun(적 혼란) volley(일제 사격) heal(회복) summon(부대 부르기) */
  D.skills = {
    drill: { name: '군령', icon: '令', kind: 'buff', rad: 7, dur: 12, dmg: 1.35, spd: 1.2, cd: 35, dom: 'land', desc: '주변 육군의 공격력과 속도를 12초 동안 높입니다.' },
    crane: { name: '학익진', icon: '鶴', kind: 'buff', rad: 9, dur: 14, dmg: 1.45, range: 1.2, cd: 38, dom: 'sea', desc: '학이 날개를 편 듯한 진형. 주변 함선의 공격력과 사거리를 14초 동안 높입니다.' },
    volley: { name: '일제 방포', icon: '砲', kind: 'volley', rad: 7.5, n: 10, dmg: 60, area: .5, proj: 'shell', cd: 26, desc: '천자총통과 지자총통을 한꺼번에 쏩니다.' },
    rocket: { name: '신기전', icon: '箭', kind: 'volley', rad: 8, n: 16, dmg: 26, area: 1.1, proj: 'rocket', cd: 28, desc: '불꽃 화살 신기전을 쏟아붓습니다.' },
    bomb: { name: '비격진천뢰', icon: '雷', kind: 'volley', rad: 7, n: 6, dmg: 60, area: 1.6, proj: 'shell', cd: 28, desc: '이장손이 만든, 떨어진 뒤 터지는 포탄입니다.' },
    stand: { name: '굳은 결의', icon: '守', kind: 'buff', rad: 8, dur: 13, def: 0.45, dom: 'land', cd: 36, desc: '주변 아군이 받는 피해를 13초 동안 절반 넘게 줄입니다.' },
    trick: { name: '위장 전술', icon: '幻', kind: 'stun', rad: 7.5, dur: 6, cd: 34, desc: '붉은 옷을 입은 여러 사람이 나타나 적을 6초 동안 혼란에 빠뜨립니다.' },
    swift: { name: '신출귀몰', icon: '風', kind: 'buff', rad: 8, dur: 12, spd: 1.5, dmg: 1.25, dom: 'land', cd: 30, desc: '주변 아군이 12초 동안 바람처럼 빨라집니다.' },
    cheer: { name: '사기 북돋기', icon: '鼓', kind: 'heal', rad: 8, amt: 90, cd: 32, desc: '북을 울려 주변 아군의 사기를 회복합니다.' },
    shipheal: { name: '선체 수리', icon: '修', kind: 'heal', rad: 8, amt: 170, cd: 36, desc: '주변 함선을 수리하고 사기를 회복합니다.' },
    monks: { name: '의승군 소집', icon: '僧', kind: 'summon', unit: 'monk', n: 3, cd: 60, desc: '승병 세 부대가 달려옵니다.' },

    /* 적 장수의 기술. cast: 준비하는 시간(초) */
    jvolley: { name: '조총 연사', kind: 'volley', rad: 6, n: 8, dmg: 16, proj: 'ball', cd: 24, cast: 1.8 },
    jcannon: { name: '집중 포격', kind: 'volley', rad: 6.5, n: 6, dmg: 34, area: .5, proj: 'shell', cd: 26, cast: 2 },
    jrush: { name: '돌격 명령', kind: 'buff', rad: 7, dur: 8, spd: 1.35, dmg: 1.25, cd: 30, cast: 1.4 },
    jrally: { name: '전열 정비', kind: 'heal', rad: 7, amt: 60, cd: 32, cast: 1.8 },
    jchase: { name: '추격 명령', kind: 'buff', rad: 8, dur: 8, spd: 1.35, dmg: 1.2, cd: 30, cast: 1.4 },
    jtide: { name: '물살 타기', kind: 'buff', rad: 8, dur: 8, spd: 1.55, cd: 26, cast: 1.4 }
  };

  /* 부대 기술. 고른 부대 가운데 같은 종류가 한꺼번에 씁니다.
     buff(자기 강화) heal(사기 회복) burst(몰아 쏘기, n발) charge(돌진: 닿으면 hit 피해, 둘레 rad칸 적이 stun초 혼란) */
  D.abils = {
    raid: { name: '기습', icon: '襲', kind: 'buff', dur: 5, spd: 1.6, dmg: 1.4, cd: 24, desc: '5초 동안 재빠르고 강하게 움직입니다.' },
    phalanx: { name: '방진', icon: '陣', kind: 'buff', dur: 8, spd: .55, def: .5, cd: 26, desc: '창을 모아 세워 8초 동안 받는 피해를 절반으로 줄입니다. 대신 느려집니다.' },
    rapid: { name: '연달아 쏘기', icon: '射', kind: 'buff', dur: 5, rate: 1.7, cd: 24, desc: '5초 동안 활을 훨씬 빠르게 쏩니다.' },
    salvo: { name: '한꺼번에 쏘기', icon: '放', kind: 'burst', n: 2, cd: 20, desc: '사거리 안의 적에게 곧바로 두 발을 몰아 쏩니다.' },
    barrage: { name: '화차 연발', icon: '火', kind: 'burst', n: 10, cd: 26, desc: '사거리 안의 적에게 열 발을 쏟아붓습니다.' },
    unite: { name: '한마음', icon: '心', kind: 'heal', amt: 45, cd: 26, desc: '숨을 고르고 사기를 45 되찾습니다.' },
    charge: { name: '돌격', icon: '突', kind: 'charge', reach: 9, dur: 3.5, spd: 1.7, hit: 32, rad: 1.4, stun: 1.2, cd: 22, desc: '가까운 적에게 달려들어 잠시 혼란에 빠뜨립니다.' },
    row: { name: '힘껏 노 젓기', icon: '速', kind: 'buff', dur: 6, spd: 1.7, cd: 20, desc: '6초 동안 아주 빨라집니다. 적을 꾀어내거나 피할 때 좋습니다.' },
    broadside: { name: '일제 포격', icon: '轟', kind: 'burst', n: 4, k: .6, cd: 24, desc: '한쪽 면의 화포를 한꺼번에 쏩니다.' },
    turtle: { name: '거북선 돌격', icon: '龜', kind: 'charge', reach: 12, dur: 5, spd: 2.2, def: .45, hit: 45, rad: 3, stun: 2.5, n: 6, cd: 28, desc: '적 한가운데로 뚫고 들어가 사방으로 포를 쏘고, 둘레의 적을 혼란에 빠뜨립니다.' }
  };

  /* size: [가로칸, 세로칸], dw: 화면 너비(px) */
  D.buildings = {
    hq: { name: '본영', spr: 'hq', size: [4, 3], dw: 196, hp: 1600, cost: [300, 300, 0], time: 60, pop: 10, drop: true, sight: 9, train: ['villager'], techs: ['dunjeon'], key: 'Q',
      desc: '백성을 모으고 자원을 받아들이는 중심 건물.', hist: '전라좌수영 본영은 지금의 전라남도 여수에 있었습니다. 그 자리에 선 진남관은 나라의 국보입니다.' },
    house: { name: '민가', spr: 'house', size: [2, 2], dw: 100, hp: 260, cost: [0, 50, 0], time: 12, pop: 8, sight: 5, key: 'E',
      desc: '인구 한도를 8 늘립니다.', hist: '백성 대부분은 볏짚으로 지붕을 이은 초가집에 살았고, 해마다 새 볏짚으로 갈아 주었습니다.' },
    paddy: { name: '논', spr: 'paddy', size: [3, 2], dw: 124, hp: 160, cost: [0, 60, 0], time: 10, sight: 3, flat: true, farm: true, key: 'F',
      desc: '백성 3명까지 일하며 식량을 계속 거둡니다.', hist: '이순신은 군량을 마련하려고 섬과 바닷가의 빈 땅에 둔전을 일구게 했습니다.' },
    granary: { name: '창고', spr: 'granary', size: [2, 2], dw: 96, hp: 420, cost: [0, 80, 0], time: 14, drop: true, sight: 6, key: 'R',
      desc: '모은 자원을 내려놓는 곳. 자원 가까이에 지으세요.', hist: '군량을 지키는 일은 전투만큼 중요했습니다. 보급이 끊긴 군대는 오래 버틸 수 없었습니다.' },
    barracks: { name: '훈련원', spr: 'barracks', size: [3, 2], dw: 142, hp: 700, cost: [0, 140, 0], time: 24, sight: 7, train: ['militia', 'spear', 'archer', 'gunner', 'cavalry'], key: 'T',
      desc: '육군을 훈련합니다.', hist: '훈련원은 군사들의 무예를 훈련하고 무과 시험을 맡아보던 관청입니다.' },
    forge: { name: '군기시', spr: 'forge', size: [3, 2], dw: 142, hp: 650, cost: [0, 160, 60], time: 26, sight: 6, train: ['hwacha'], techs: ['pyeonjeon', 'chongtong', 'armor', 'hwacha'], key: 'G',
      desc: '새 무기를 연구하고 화차를 만듭니다.', hist: '군기시는 무기를 만들고 관리하던 관청입니다. 서울시청 지하에서 군기시 터와 불탄 화포들이 발굴되었습니다.' },
    clinic: { name: '혜민서', spr: 'clinic', size: [3, 2], dw: 138, hp: 550, cost: [0, 130, 20], time: 22, sight: 6, train: ['medic', 'monk'], healR: 5, key: 'C',
      desc: '의원과 승병을 부르고 주변 육군을 천천히 회복시킵니다.', hist: '혜민서는 백성에게 약을 주고 병을 돌보던 관청입니다.' },
    shipyard: { name: '선소', spr: 'shipyard', size: [3, 3], dw: 156, hp: 900, cost: [0, 180, 20], time: 28, sight: 8, shore: true, train: ['hyeop', 'panok', 'geobuk'], techs: ['geobuk', 'hull'], healSea: 5, key: 'S',
      desc: '바닷가에 지어 배를 만들고 주변 배를 고칩니다.', hist: '여수 선소에는 거북선을 만들고 고치던 굴강(배를 대는 곳)이 지금도 남아 있습니다.' },
    tower: { name: '망루', spr: 'tower', size: [1, 1], dw: 56, hp: 420, cost: [0, 90, 10], time: 16, sight: 10, atk: { dmg: 12, r: 6.4, cd: 1.1, proj: 'arrow' }, key: 'V',
      desc: '멀리 보고 활을 쏘는 방어 건물.', hist: '높은 곳에서 적의 움직임을 먼저 알아채는 것이 방어의 시작이었습니다.' },
    cannon: { name: '포대', spr: 'cannon', size: [2, 1], dw: 76, hp: 480, cost: [0, 60, 100], time: 20, sight: 8, need: 'forge', atk: { dmg: 46, r: 7, cd: 3, proj: 'shell', area: 0.9 }, key: 'B',
      desc: '배와 육군을 함께 막는 강한 화포.', hist: '조선의 화포는 크기에 따라 천자문 순서로 천자, 지자, 현자, 황자총통이라 이름 붙였습니다.' },
    wall: { name: '성벽', spr: 'wall', size: [1, 1], dw: 60, hp: 750, cost: [0, 15, 8], time: 6, sight: 3, wall: true, key: 'W',
      desc: '길을 막는 튼튼한 돌벽.', hist: '조선의 성은 산과 강의 모양을 살려 쌓은 곳이 많았습니다. 진주성과 행주산성도 강가 언덕에 있었습니다.' },
    beacon: { name: '봉수대', spr: 'beacon', size: [1, 1], dw: 50, hp: 400, cost: [0, 60, 0], time: 12, sight: 17, key: 'D',
      desc: '아주 넓은 곳을 살펴봅니다. 적의 공격을 더 일찍, 더 자세히 알려 줍니다.', hist: '낮에는 연기, 밤에는 횃불로 소식을 전했습니다. 평소에는 하나, 적과 싸움이 시작되면 다섯을 올렸습니다.' },
    drum: { name: '전고', spr: 'drum', size: [1, 1], dw: 46, hp: 260, cost: [30, 60, 0], time: 12, sight: 5, aura: { rad: 6, rate: 1.25 }, key: 'X',
      desc: '북소리로 주변 아군의 공격 속도를 높입니다.', hist: '북은 나아가라는 신호, 징은 물러나라는 신호였습니다.' },

    jhq: { name: '왜군 본진', spr: 'jhq', size: [4, 3], dw: 184, hp: 1700, cost: [300, 300, 0], time: 60, pop: 60, drop: true, sight: 9, train: ['jworker'], desc: '왜군의 중심 건물.', hist: '일본군은 남해안 곳곳에 일본식 성인 왜성을 쌓았습니다. 순천, 울산, 서생포 등에 터가 남아 있습니다.' },
    jcamp: { name: '왜군 막사', spr: 'jcamp', size: [3, 2], dw: 146, hp: 650, cost: [0, 140, 0], time: 24, sight: 7, train: ['jspear', 'jgun', 'jarcher', 'jcav'], desc: '왜군 육군이 모이는 곳.' },
    jforge: { name: '왜군 조총 공방', spr: 'jforge', size: [3, 2], dw: 130, hp: 550, cost: [0, 160, 60], time: 24, sight: 6, desc: '조총을 고치는 곳.' },
    jstore: { name: '왜군 군량 창고', spr: 'jstore', size: [2, 2], dw: 104, hp: 420, cost: [0, 80, 0], time: 14, sight: 5, drop: true, desc: '왜군의 군량이 쌓인 곳. 무너뜨리면 식량을 얻습니다.', loot: [150, 50, 0] },
    jtower: { name: '왜군 망루', spr: 'jtower', size: [1, 1], dw: 74, hp: 420, cost: [0, 90, 10], time: 16, sight: 8, atk: { dmg: 11, r: 5.6, cd: 1.2, proj: 'arrow' }, desc: '활을 쏘는 왜군 망루.' },
    jdock: { name: '왜군 선착장', spr: 'jdock', size: [3, 3], dw: 156, hp: 850, cost: [0, 180, 20], time: 28, sight: 8, shore: true, train: ['kobaya', 'seki', 'atake'], desc: '왜선이 드나드는 곳.' }
  };
  D.buildMenu = ['house', 'paddy', 'granary', 'barracks', 'forge', 'clinic', 'shipyard', 'tower', 'cannon', 'wall', 'beacon', 'drum', 'hq'];

  D.techs = {
    dunjeon: { name: '둔전 일구기', cost: [150, 120, 0], time: 25, icon: '屯', desc: '논에서 거두는 식량이 40% 늘어납니다.', hist: '둔전은 군사와 백성이 함께 일구어 군량을 대던 땅입니다.' },
    pyeonjeon: { name: '편전', cost: [100, 100, 40], time: 25, icon: '片', desc: '궁수와 망루의 사거리가 1칸 늘어납니다.', hist: '편전은 ‘애기살’이라고도 부르는 짧은 화살입니다. 대나무 통(통아)에 넣어 쏘면 빠르고 멀리 날아갔습니다.' },
    chongtong: { name: '총통 개량', cost: [100, 80, 120], time: 30, icon: '銃', desc: '총통수, 화차, 포대, 함선의 화포 피해가 25% 늘어납니다.', hist: '이순신의 군관 정사준은 조총을 연구해 쇠로 만든 정철총통을 만들었습니다.' },
    armor: { name: '두정갑', cost: [150, 0, 100], time: 30, icon: '甲', desc: '육군이 받는 피해가 2씩 줄어듭니다.', hist: '옷감 안쪽에 쇠나 가죽 조각을 대고 둥근 못으로 고정한 갑옷입니다.' },
    hwacha: { name: '화차 제작', cost: [80, 150, 80], time: 28, icon: '車', desc: '군기시에서 화차를 만들 수 있습니다.', hist: '수레에 화기를 여러 개 실어 한꺼번에 쏘는 무기입니다.' },
    geobuk: { name: '거북선 설계', cost: [150, 200, 100], time: 30, icon: '龜', desc: '선소에서 거북선을 만들 수 있습니다.', hist: '군관 나대용이 거북선 만드는 일을 맡았습니다.' },
    hull: { name: '선체 보강', cost: [80, 180, 60], time: 28, icon: '船', desc: '모든 함선의 최대 사기가 20% 늘어납니다.', hist: '판옥선은 두꺼운 소나무와 나무못으로 튼튼하게 만들었습니다.' }
  };

  D.resNames = ['식량', '나무', '철'];
})();
