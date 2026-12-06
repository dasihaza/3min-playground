// 마을 키우기 활동지 PDF 만들기: node scripts/maeul-worksheet/build.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const src = 'file://' + path.join(__dirname, 'worksheet.html');
  const out = [
    [false, path.join(__dirname, '../../assets/maeul-kiugi/worksheet.pdf')],
    [true, path.join(__dirname, 'worksheet-answer.pdf')]
  ];
  const b = await chromium.launch();
  for (const [key, file] of out) {
    const p = await b.newPage();
    await p.goto(src, { waitUntil: 'networkidle' });
    if (key) await p.evaluate(() => document.body.classList.add('key'));
    await p.evaluate(async () => { await document.fonts.ready; drawMatch(); });
    await p.pdf({ path: file, format: 'A4', printBackground: true, preferCSSPageSize: true });
    console.log('wrote', file);
  }
  await b.close();
})();
