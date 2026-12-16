// 로컬 관리자 문구별 실적(구글·네이버 #adCopyResults) + 당근 오늘 실시간 조회 + 카카오 참고 카드 화면 검증(모의 데이터).
// 실행: node tests/ad-comparison-ui.test.cjs
'use strict';

const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');

const PORT = 4208;
const base = `http://127.0.0.1:${PORT}`;

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    if (await new Promise((r) => http.get(base, (res) => { res.resume(); r(true); }).on('error', () => r(false)))) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('테스트 서버를 시작하지 못했습니다.');
}

(async () => {
  const server = spawn(process.execPath, ['node_modules/http-server/bin/http-server', '-a', '127.0.0.1', '-p', String(PORT), '-c-1', '.'], { stdio: 'ignore' });
  let browser;
  try {
    await waitServer();
    browser = await chromium.launch();
    for (const width of [1440, 768, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.stack || e.message));
      page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });

      await page.route('**/functions/v1/ad-balances', (route) => route.fulfill({
        json: { balances: { naver: { amount: 2696, at: Date.now() }, daangn: { amount: 26340, at: Date.now() } } }
      }));
      await page.route('**/kakao-ab.local.json', (route) => route.fulfill({
        json: { test: '46821-47464', excludeDays: ['15'], pairs: { 15: { A: { i: 1820, c: 3, r: 0 }, B: { i: 1400, c: 2, r: 0 } } } }
      }));
      let daangnCalls = 0;
      await page.route('**/functions/v1/ad-comparison', (route) => {
        const body = JSON.parse(route.request().postData() || '{}');
        if (body.channel === 'naver') {
          return route.fulfill({
            json: {
              from: '2026-12-15', to: '2026-12-16',
              groups: [{
                name: '강아지피부 · 약주사상담',
                ads: [
                  { role: 'A안', title: '강아지 피부약 주사 상담', status: 'ELIGIBLE', impressions: 2, clicks: 0, spend: 0 },
                  { role: 'B안', title: '강아지 피부 가려움 진료', status: 'ELIGIBLE', impressions: 1, clicks: 0, spend: 0 }
                ]
              }]
            }
          });
        }
        if (body.channel === 'google') {
          return route.fulfill({
            json: {
              from: '2026-12-16', to: '2026-12-16',
              groups: [
                {
                  name: 'A그룹 안의 문구 비교',
                  ads: [
                    { role: 'A · 기존 지역 안내', title: '구민동물병원 · 굽은다리역 근처 동물병원', status: 'ELIGIBLE', impressions: 8, clicks: 1, spend: 1987 },
                    { role: 'A · 건강 부담', title: '동물약국, 건강 부담 덜어드려요 · 아이 건강 부담 덜어드려요', status: 'ELIGIBLE', impressions: 3, clicks: 0, spend: 0 }
                  ]
                },
                {
                  name: 'B그룹 · 다른 키워드로 운영',
                  ads: [
                    { role: 'B · 피부 상담', title: '동물약국, 건강 부담 덜어드려요 · 피부 가려움, 걱정 덜어드려요', status: 'ELIGIBLE', impressions: 7, clicks: 0, spend: 0 }
                  ]
                }
              ]
            }
          });
        }
        if (body.channel === 'daangn') {
          daangnCalls += 1;
          return route.fulfill({
            json: {
              at: Date.now(),
              rows: [
                { id: '1796124748222141000', title: '동물약국, 건강 부담 덜어드려요', impressions: 18 + daangnCalls, clicks: 3, spend: 270 },
                { id: '1797147933715515000', title: '강아지가 자꾸 긁어서 걱정되시나요?', impressions: 4, clicks: 0, spend: 0 }
              ]
            }
          });
        }
        return route.fulfill({ status: 400, json: {} });
      });

      await page.goto(base + '/index.html');
      await page.evaluate(() => {
        window.LOCAL_FUNCTIONS_URL = location.origin;
        currentProfile = { role: 'admin' };
        currentUser = { id: 'test' };
        accessToken = 'mock-token';
        window.__realDateNow = Date.now;
        Date.now = () => Date.parse('2026-12-16T16:50:00+09:00');
        apiAll = async (p) => {
          if (p.startsWith('ad_performance')) {
            return [
              { perf_date: '2026-12-15', platform: 'daangn', campaign_name: '', region_name: '천호동', creative_or_keyword: '1796124748222141000', memo: '동물약국, 건강 부담 덜어드려요', impressions: 53, clicks: 5, spend: 450 },
              { perf_date: '2026-12-15', platform: 'daangn', campaign_name: '', region_name: '천호동', creative_or_keyword: '1797147933715515000', memo: '강아지가 자꾸 긁어서 걱정되시나요?', impressions: 12, clicks: 0, spend: 0 }
            ];
          }
          return [];
        };
        window.AdApi.checkNaverStatus = async () => ({ connected: false });
        window.AdApi.fetchGoogleDetail = async () => ({ connected: false, detail: null, message: '미연결' });
        document.querySelector('#adNav').hidden = false;
        window.AdView.start();
        document.querySelector('#adNav').click();
      });

      const noOverflow = async (label) => assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true, `${width}px 가로 넘침: ${label}`
      );

      // 1) 네이버 문구별 실적 (#adCopyResults)
      await page.locator('#adCopyResults').getByText('강아지 피부 가려움 진료').waitFor({ timeout: 5000 });
      assert.match(await page.locator('#adCopyResults').innerText(), /네이버 파워링크 · 문구별 실적/);
      await noOverflow('네이버 문구별 실적');

      // 2) 구글 문구별 실적 (#adCopyResults)
      await page.locator('#adFilterPlatform button[data-value="google"]').click();
      await page.locator('#adCopyResults').getByText('A그룹 안의 문구 비교').waitFor({ timeout: 5000 });
      assert.match(await page.locator('#adCopyResults').innerText(), /동물약국, 건강 부담 덜어드려요/);
      await noOverflow('구글 문구별 실적');

      // 3) 당근 오늘 실시간 조회 + 새로고침
      await page.locator('#adFilterPlatform button[data-value="daangn"]').click();
      await page.locator('#adDaangnLiveBar').getByText(/당근 오늘 실시간/).waitFor({ timeout: 5000 });
      assert.match(await page.locator('#adAb').innerText(), /19회[\s\S]*3회/);
      assert.match(await page.locator('#adAb').innerText(), /오늘 잠정 실적/);
      await page.locator('#adDaangnLiveRefresh').click();
      await page.locator('#adAb').getByText('20회').waitFor({ timeout: 5000 });
      await noOverflow('당근 오늘 실시간');

      // 4) 카카오 12/15 참고 카드 (공식 비교 제외)
      await page.locator('#adFilterPlatform button[data-value="kakao"]').click();
      await page.locator('#adKakaoAB').getByText(/12\/15 참고 · 비교 제외/).first().waitFor({ timeout: 5000 });
      await noOverflow('카카오 참고 카드');

      assert.deepEqual(errors, [], `${width}px 콘솔 오류: ${errors.join('; ')}`);
      await page.close();
      console.log(`ad-comparison-ui 통과: ${width}px`);
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
