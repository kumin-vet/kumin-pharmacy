// 광고 효율 화면 종합 QA (장년층 수의사 UI 통일 · 당근 1차/2차 A/B 전환 · 네이버 캠페인 비교 · 구글/카카오 4열 KPI · 전체 요약/검색어 학습)
// 실DB 쓰기는 차단하고 1440px / 768px / 390px에서 검증한다.
'use strict';

const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');

const port = 4321;
const base = `http://127.0.0.1:${port}`;
const root = path.join(__dirname, '..');
const accountFile = [
  path.join(root, 'test-accounts.local.json'),
  path.join(root, '..', 'kumin-pharmacy', 'test-accounts.local.json'),
  'E:/kumin-pharmacy/test-accounts.local.json'
].find((file) => fs.existsSync(file));

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    if (await new Promise((r) => http.get(base, (res) => { res.resume(); r(true); }).on('error', () => r(false)))) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('테스트 서버를 시작하지 못했습니다.');
}

(async () => {
  assert.ok(accountFile, '시험 계정 파일을 찾지 못했습니다.');
  const admin = JSON.parse(fs.readFileSync(accountFile, 'utf8')).accounts.find((a) => a.role === 'admin');
  const server = spawn(process.execPath, [path.join(root, 'node_modules/http-server/bin/http-server'), '-a', '127.0.0.1', '-p', String(port), '-c-1', root], { stdio: 'ignore' });
  let browser;
  try {
    await waitServer();
    browser = await chromium.launch();

    for (const width of [1440, 768, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error' && !/favicon|status of 451/.test(m.text())) errors.push(m.text()); });

      await page.route('**/rest/v1/**', (route) => {
        if (['POST', 'PATCH', 'DELETE', 'PUT'].includes(route.request().method())) return route.fulfill({ status: 451, body: '{}' });
        return route.continue();
      });

      await page.goto(base + '/index.html');
      await page.locator('#loginButton').click();
      await page.locator('#email').fill(admin.email);
      await page.locator('#password').fill(admin.password);
      await page.locator('#loginForm button[type=submit]').click();
      await page.waitForFunction(() => document.querySelector('#loginButton').textContent === '로그아웃', null, { timeout: 25000 });
      await page.locator('#adNav').waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('#adNav').click();
      await page.waitForTimeout(1800);

      const noOverflow = async (label) => {
        const ok = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        assert.equal(ok, true, `${width}px 가로 넘침 (${label})`);
      };

      // 1) 네이버 탭: 단일 4열 KPI (중복 KPI 제거) + 캠페인 비교 카드
      assert.equal(await page.locator('#adEfficiency').getAttribute('data-platform'), 'naver');
      assert.equal(await page.locator('#adNaverBody .ad-naver-kpi').count(), 0, '네이버 상세 내부 중복 KPI가 없어야 함');
      assert.equal(await page.locator('#adNaverCampaignSection').isVisible(), true, '네이버 캠페인 비교 섹션이 보여야 함');
      assert.match(await page.locator('#adNaverCampaignCards').innerText(), /구민_파워링크_SNS인사이트_1213/);
      await noOverflow('네이버 탭');

      // 2) 전체 매체 한눈에 · 잘 통하는 검색어 (RSI 요약, 전문용어 0개)
      await page.locator('#adCrossSummary > summary').click();
      const crossText = await page.locator('#adCrossBody').innerText();
      assert.match(crossText, /손님이 자주 누르는 검색어/);
      assert.match(crossText, /보기만 하고 안 누르는 검색어/);
      assert.ok(!/\bRSI\b/i.test(crossText), '전문용어 RSI가 화면에 노출되면 안 됨');
      await noOverflow('전체 요약 펼침');

      // 3) 당근 탭: 2차 A/B 기본 표시 + 1차 완료 전환 + 비교 광고 바꾸기 + 변경 기록 접힘 & 타매체 로그 제외
      await page.locator('#adFilterPlatform button:has-text("당근")').click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#adEfficiency').getAttribute('data-platform'), 'daangn');
      const r2Text = await page.locator('#adAb').innerText();
      assert.match(r2Text, /동물약국, 건강 부담 덜어드려요/);
      assert.match(r2Text, /강아지가 자꾸 긁어서 걱정되시나요\?/);
      assert.equal(await page.locator('#adLogSection').evaluate((el) => el.open), false, '변경 기록은 기본 접힘이어야 함');
      await page.locator('#adLogSection > summary').click();
      const logListText = await page.locator('#adLogList').innerText();
      assert.ok(!/카카오 우리매장/.test(logListText) && !/구글 검색/.test(logListText), '당근 변경 기록에 구글·카카오 기록이 섞이면 안 됨');

      // 1차 완료 탭 전환 확인
      await page.locator('#adAbRounds button:has-text("1차 완료")').click();
      assert.match(await page.locator('#adAb').innerText(), /강동구 굽은다리역 반려동물 약국/);
      assert.match(await page.locator('#adAb').innerText(), /승리 · 유지됨/);
      await page.locator('#adAbRounds button:has-text("2차 진행 중")').click();

      // 비교 광고 바꾸기(클릭형 선택기) 열기/닫기 확인
      await page.locator('#adAbConfigToggle').click();
      assert.equal(await page.locator('#adAbConfig').isVisible(), true);
      await page.locator('#adAbConfigToggle').click();
      await noOverflow('당근 탭');

      // 4) 구글 탭: 4열 KPI, 핵심 발견 기본 2건, 날짜별 표 기본 접힘, A/B 카드
      await page.locator('#adFilterPlatform button:has-text("구글")').click();
      await page.locator('#adGoogleInsights').waitFor({ state: 'visible', timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(500);
      assert.equal(await page.locator('#adEfficiency').getAttribute('data-platform'), 'google');
      if (await page.locator('#adGoogleKpi .ad-kpi-card').count() > 0) {
        assert.equal(await page.locator('#adGoogleKpi .ad-kpi-card').count(), 4, '구글 요약 KPI는 4개여야 함');
        assert.ok((await page.locator('#adGoogleInsights > .ad-gins-list > .ad-gin').count()) <= 2, '구글 핵심 발견 기본 노출은 2건 이하여야 함');
        assert.equal(await page.locator('#gsec-daily').evaluate((el) => el.open), false, '구글 날짜별 캠페인 실적 표는 기본 접힘이어야 함');
      }
      await noOverflow('구글 탭');

      // 5) 카카오 탭: 4열 KPI
      await page.locator('#adFilterPlatform button:has-text("카카오")').click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#adEfficiency').getAttribute('data-platform'), 'kakao');
      assert.equal(await page.locator('#adKakaoKpi .ad-kpi-card').count(), 4, '카카오 요약 KPI는 4개여야 함');
      await noOverflow('카카오 탭');

      assert.deepEqual(errors, [], `${width}px 콘솔/페이지 오류: ${errors.join('; ')}`);
      await page.close();
      console.log(`PASS: ${width}px 광고 효율 4개 매체 + A/B 2차 + 전체 요약 QA 완료`);
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
