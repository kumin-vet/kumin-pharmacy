// 당근 검색광고 2차. 오늘 성과를 고른 뒤 활성 문구가 하나인 그룹만 읽는다.
import { parseToday } from './ad-comparison.cjs';

const task = await createTaskSpace('Kumin today ' + Date.now());
try {
  const page = task.page('p1');
  await page.goto('https://ads-lite.business.daangn.com/advertisements');
  await page.waitForFunction(() => document.body.innerText.includes('구민동물병원 #3'), undefined, { timeout: 10000 });
  if (!(await page.snapshot({ scope: 'full_page' })).includes('오늘 성과')) throw Error('today');
  const before = await page.evaluate(() => document.body.innerText.split('오늘 성과').pop());
  await page.click('text="오늘 성과"');
  // 클릭 직후 로딩 중 DOM을 성급히 읽지 않도록 두 활성 그룹의 수치가 모두 렌더링될 때까지 확인한다.
  await page.waitForTimeout(500);
  let rows = null;
  const deadline = Date.now() + 9000;
  while (Date.now() < deadline) {
    const text = await page.evaluate((old) => {
      if (!document.querySelector('input[value="TODAY"]:checked')) return null;
      const after = document.body.innerText.split('오늘 성과').pop();
      return after && after !== old ? after : null;
    }, before);
    if (text) {
      rows = parseToday(text);
      if (rows) break;
    }
    await page.waitForTimeout(350);
  }
  if (!rows) throw Error('parse_today');
  console.log('KUMIN_TODAY ' + JSON.stringify(rows) + ' END');
} finally {
  await task.finish({ keep: [] });
}
