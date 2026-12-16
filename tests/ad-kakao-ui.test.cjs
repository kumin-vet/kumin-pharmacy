// 카카오 광고 화면(칩·빈 상태·실적·핵심 발견·가로 넘침)을 모의 데이터로 확인한다(실제 DB는 쓰지 않는다).
// 실행: node tests/ad-kakao-ui.test.cjs   (화면 캡처가 필요하면 AD_SHOT_DIR=폴더)
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');

const PORT = 4206;
const base = `http://127.0.0.1:${PORT}`;
async function waitServer() {
  for (let i = 0; i < 50; i++) {
    if (await new Promise((resolve) => http.get(base, (r) => { r.resume(); resolve(true); }).on('error', () => resolve(false)))) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('테스트 서버를 시작하지 못했습니다.');
}

async function main() {
  const server = spawn(process.execPath, ['node_modules/http-server/bin/http-server', '-a', '127.0.0.1', '-p', String(PORT), '-c-1', '.'], { stdio: 'ignore' });
  let browser;
  try {
    await waitServer(); browser = await chromium.launch();
    for (const width of [1440, 768, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = []; page.on('pageerror', (error) => errors.push(error.message));
      await page.route('**/kakao-ab.local.json', route => route.fulfill({json:{test:'46821-47464',pairs:{}}}));
      await page.goto(base);
      await page.evaluate(() => {
        window.__kakao = { mode: 'empty' };
        currentProfile = { role: 'admin' }; currentUser = { id: 'test' };
        apiAll = async (path) => {
          if (!path.startsWith('ad_kakao_')) return [];
          if (window.__kakao.mode === 'fail') throw new Error('x');
          if (window.__kakao.mode === 'empty') return [];
          const today = getLocalDate(); const add = window.AdCore.addDays;
          const days = [4, 3, 2, 1].map((n) => add(today, -n));
          if (path.startsWith('ad_kakao_daily')) return days.map((d, i) => ({ perf_date: d, users: 700 + i * 10, impressions: 2000, clicks: 30, reactions: 5, cost_won: 1000, cost_source: 'estimated' }));
          if (path.startsWith('ad_kakao_place')) return days.flatMap((d) => [{ perf_date: d, place: '카카오맵', impressions: 1500 }, { perf_date: d, place: '카카오톡', impressions: 500 }]);
          if (path.startsWith('ad_kakao_area')) return days.flatMap((d) => [{ perf_date: d, area: '천호제1동', impressions: 1500, users: 300 }, { perf_date: d, area: '명일제1동', impressions: 500, users: 100 }]);
          if (path.startsWith('ad_kakao_age')) return days.map((d) => ({ perf_date: d, gender: '여성', age_group: '50대', click_share_pct: 60 }));
          if (path.startsWith('ad_kakao_reaction')) return days.flatMap((d) => [{ perf_date: d, kind: '길찾기', share_pct: 80, count_est: 4 }, { perf_date: d, kind: '공유하기', share_pct: 20, count_est: 1 }]);
          return [];
        };
        window.AdApi.checkNaverStatus = async () => ({ connected: false });
        window.AdApi.fetchGoogleDetail = async () => ({ connected: false, detail: null, message: '아직 연결되지 않았어요.' });
        document.querySelector('#adNav').hidden = false;
        window.AdView.start(); document.querySelector('#adNav').click();
      });
      const noOverflow = async (label) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px 가로 넘침: ${label}`);
      const reload = async () => { await page.evaluate(() => document.querySelector('#adNav').click()); await page.waitForTimeout(400); };

      // 칩: 네이버·당근·구글·카카오 4개
      assert.deepEqual(await page.locator('#adFilterPlatform button').allInnerTexts(), ['네이버', '당근', '구글', '카카오']);
      await page.locator('#adFilterPlatform button[data-value="kakao"]').click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#adKakaoDetail').isVisible(), true);
      assert.equal(await page.locator('#adGoogleDetail').isVisible(), false);
      assert.equal(await page.locator('#adKpi').isVisible(), false, '공통 요약은 가린다');

      // 빈 상태
      assert.match(await page.locator('#adKakaoStatus').innerText(), /아직 저장된 카카오 숫자가 없어요/);
      assert.match(await page.locator('#adKakaoBody').innerText(), /숫자가 쌓이면 여기에 알려 드릴게요/);
      assert.match(await page.locator('#adKakaoBody').innerText(), /아직 반응이 없어요/);
      await noOverflow('빈 상태');
      await page.locator('#adKakaoAB').getByText(/이 PC의 수집 결과/).waitFor({timeout:3000});
      await page.evaluate(() => document.documentElement.dataset.theme='dark');
      await page.locator('#adKakaoAB').screenshot({path:require('path').join(require('os').tmpdir(),'kakao-dark-'+width+'.png')});
      await page.evaluate(() => document.documentElement.dataset.theme='light');

      const ab = page.locator('#adKakaoAB');
      assert.match(await ab.innerText(), /매장 기본 자동 문구[\s\S]*강아지가 자꾸 긁나요/);
      assert.equal(await ab.locator('dd').first().innerText(), '—');
      await page.evaluate(() => { window.__realDateNow = Date.now; Date.now = () => Date.parse('2026-12-19T10:00:00+09:00'); });
      const upload = pairs => ab.locator('input[type=file]').setInputFiles({
        name: 'kakao-ab.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({test:'46821-47464', pairs}))
      });
      const a = { i: 1000, c: 10, r: 0 }, b = { i: 2000, c: 0 };
      await page.route('**/kakao-ab.local.json', route => route.fulfill({json:{test:'46821-47464',pairs:{15:{A:a,B:b},16:{A:a,B:b},17:{A:a},18:{A:b,B:a},19:{A:a,B:b}}}}));
      await ab.getByText('저장된 실적 새로고침').click();
      await ab.getByText(/공통 집계 2\/13일/).waitFor();
      assert.match(await ab.innerText(), /12\/15 제외/);
      assert.deepEqual(await ab.locator('.ad-ab-hero strong,dd').allTextContents(), ['0.33%','—','3,000','10','0.33%','—','3,000','10']);
      await upload({16:{A:a,B:b}});
      await ab.getByText(/공통 집계 1\/13일/).waitFor();
      assert.deepEqual(await ab.locator('.ad-ab-hero strong,dd').allTextContents(), ['1.00%','0','1,000','10','0.00%','—','2,000','0']);
      await noOverflow('A/B 실적');
      await upload({16:{A:a,B:{i:-5,c:1}}});
      await ab.getByText(/파일을 확인/).waitFor();
      assert.equal(await ab.locator('dd').first().innerText(), '1,000');
      await page.evaluate(() => { Date.now = window.__realDateNow; });
      // 실적이 있는 상태
      await page.evaluate(() => { window.__kakao.mode = 'rich'; });
      await reload();
      const kpi = await page.locator('#adKakaoKpi').innerText();
      assert.match(kpi, /노출[\s\S]*8,000회/); assert.match(kpi, /클릭[\s\S]*120회/); assert.match(kpi, /광고비\(예상\)[\s\S]*4,000원/); assert.match(kpi, /반응[\s\S]*20건/);
      assert.match(kpi, /하루 7\d\d명/);
      const body = await page.locator('#adKakaoBody').innerText();
      assert.match(body, /핵심 발견/);
      assert.equal(await page.locator('#adKakaoInsights .ad-gin').count() > 0, true);
      assert.match(body, /카카오맵[\s\S]*75%/);
      assert.match(body, /길찾기[\s\S]*80%/);
      assert.match(body, /천호제1동[\s\S]*75%/);
      assert.equal(await page.locator('#ksec-settings').evaluate((n) => n.open), false, '설정은 접혀 있다');
      assert.equal(await page.locator('#ksec-age').evaluate((n) => n.open), false);
      await page.locator('#ksec-settings > summary').click();
      assert.match(await page.locator('#ksec-settings').innerText(), /하루 예산[\s\S]*1,000원/);
      assert.match(await page.locator('#ksec-settings').innerText(), /천호제1동, 명일제1동/);
      await page.locator('#ksec-age > summary').click();
      assert.match(await page.locator('#ksec-age').innerText(), /50대 여성/);
      await page.locator('#ksec-daily > summary').click();
      assert.equal(await page.locator('#adKakaoTable tbody tr').count(), 4);
      assert.match(await page.locator('#adKakaoTable thead').innerText(), /노출[\s\S]*클릭[\s\S]*반응[\s\S]*손님[\s\S]*광고비/);
      assert.match(await page.locator('#adKakaoTable tbody').innerText(), /\(예상\)/);
      assert.doesNotMatch(await page.locator('#adKakaoDetail, #adKakaoBreakdown').first().innerText() + body, /undefined|NaN|\[object/);
      assert.doesNotMatch(body, /쿠폰|할인|이벤트/);
      await noOverflow('실적 상태');
      if (process.env.AD_SHOT_DIR) await page.locator('#adEfficiency').screenshot({ path: `${process.env.AD_SHOT_DIR}/kakao-${width}.png` });

      // 다른 매체로 돌아가면 카카오 구역이 사라진다
      await page.locator('#adFilterPlatform button[data-value="naver"]').click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('#adKakaoDetail').isVisible(), false);
      assert.equal(await page.locator('#adKakaoBreakdown').isVisible(), false);

      // 읽기 실패
      await page.locator('#adFilterPlatform button[data-value="kakao"]').click();
      await page.evaluate(() => { window.__kakao.mode = 'fail'; });
      await reload();
      assert.match(await page.locator('#adKakaoStatus').innerText(), /불러오지 못했어요/);
      await noOverflow('읽기 실패');

      assert.deepEqual(errors, [], `${width}px 콘솔 오류`);
      await page.close();
    }
    console.log('ad-kakao-ui: 통과(1440/768/390)');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
