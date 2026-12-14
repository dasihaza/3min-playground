# 3분 놀이터 작업 안내

## 새 콘텐츠 페이지를 만들 때
- `content/` 안에 새 `.html` 페이지를 만들면 `</body>` 바로 앞에 아래 한 줄을 꼭 넣어 주세요.
  이 줄이 없으면 이용 통계(`stats.html`)에 집계되지 않습니다.

  ```html
  <script src="../assets/usage-stats.js" defer></script>
  ```
- 파일 이름은 영문 소문자, 숫자, `-`만 써 주세요(예: `future-job.html`). 다른 글자가 들어가면 통계에 기록되지 않습니다.
- 통계 페이지의 콘텐츠 이름은 페이지의 `<title>`에서 `| 3분 놀이터` 앞부분을 자동으로 가져옵니다.
- `assets/stats.js`는 밸런스게임 원그래프용 파일입니다. 이용 통계 기록용인 `assets/usage-stats.js`와 헷갈리지 마세요.
