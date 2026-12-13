// 고객·진료·판매 화면 실사용 전 종합 QA:
// 1) 보호자 이름·초성 검색 지원 2) 반려동물 전환/닫기/반려동물없이판매 전환 시 이전 장바구니·알림일 잔류 방지
// 3) 1440px 버튼 패널 이탈 방지(containment) 4) 390px 장바구니 삭제 버튼 노출 & 진료기록 날짜폭 확보
// 5) 장바구니 추가 후 안내 문구 갱신 (1440px / 768px / 390px, 콘솔 오류 0건).
'use strict';

const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');

const port = 4316;
const base = `http://127.0.0.1:${port}`;
const root = path.join(__dirname, '..');
const accountFile = [
  path.join(root, 'test-accounts.local.json'),
  path.join(root, '..', 'kumin-pharmacy', 'test-accounts.local.json'),
  'E:/kumin-pharmacy/test-accounts.local.json'
].find((file) => fs.existsSync(file));

const petRows = [
  { id: 608, name: '가루', species: 'dog', breed: '포메', sex: 'male', neutered: false, birth_date: '2012-06-26', last_visit_on: '2026-08-29', owner: { name: '이원탁' } },
  { id: 609, name: '초코', species: 'cat', breed: '코숏', sex: 'female', neutered: true, birth_date: '2021-03-10', last_visit_on: '2026-10-01', owner: { name: '김영희' } }
];
const details = {
  608: { pet_id: 608, pet_name: '가루', species: 'dog', breed: '포메', sex: 'male', neutered: false, birth_date: '2012-06-26', coat_color: null, weight_kg: 4.7, notes: null, last_visit_on: '2026-08-29', owner_name: '이원탁', owner_phone: '010-1111-2222' },
  609: { pet_id: 609, pet_name: '초코', species: 'cat', breed: '코숏', sex: 'female', neutered: true, birth_date: '2021-03-10', coat_color: '치즈', weight_kg: 3.8, notes: null, last_visit_on: '2026-10-01', owner_name: '김영희', owner_phone: '010-3333-4444' }
};
const visits = [
  { visit_date: '2026-08-29', record: '레날어드2', detail: null },
  { visit_date: '2026-06-27', record: '레날어드1', detail: null }
];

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
        const req = route.request();
        const url = new URL(req.url());
        const name = url.pathname.split('/').pop();
        const select = url.searchParams.get('select') || '';
        const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
        if (req.method() === 'GET') {
          if (name === 'pets' && select.includes('species')) return json(petRows);
          if (name === 'pets' && select.startsWith('id,name,owner')) return json(petRows.map(({ id, name: n, owner }) => ({ id, name: n, owner })));
          if (name === 'pet_visits' && url.searchParams.get('pet_id')) return json(visits);
          if (name === 'sale_items' && url.searchParams.get('pet_id')) return json([]);
          if (name === 'sale_customers') return json([]);
          return route.continue();
        }
        if (req.method() === 'POST' && name === 'rpc_get_pet_detail') {
          const body = req.postDataJSON();
          return json([details[body.p_pet_id] || details[608]]);
        }
        if (['POST', 'PATCH', 'DELETE', 'PUT'].includes(req.method())) return route.fulfill({ status: 451, body: '{}' });
        return route.continue();
      });

      await page.goto(base + '/index.html');
      await page.locator('#loginButton').click();
      await page.locator('#email').fill(admin.email);
      await page.locator('#password').fill(admin.password);
      await page.locator('#loginForm button[type=submit]').click();
      await page.waitForFunction(() => document.querySelector('#loginButton').textContent === '로그아웃', null, { timeout: 20000 });
      await page.waitForFunction(() => products.length > 0, null, { timeout: 15000 });

      await page.locator('.sidebar [data-view=pets]').click();
      const noOverflow = async (label) => {
        const ok = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        assert.equal(ok, true, `${width}px 가로 넘침 (${label})`);
      };

      // 1) 검색 카드가 최상단에 위치 (신규 등록 배너보다 위)
      const findBox = await page.locator('.pet-find-banner').boundingBox();
      const newBox = await page.locator('.pet-new-banner').boundingBox();
      assert.ok(findBox.y < newBox.y, `${width}px 검색 카드가 신규 등록 카드보다 위에 있어야 함`);
      await noOverflow('초기 화면');

      // 2) 보호자 이름 및 초성으로 검색 가능
      await page.locator('#petSearchInput').fill('ㅇㅇㅌ');
      await page.locator('#petSearchButton').click();
      await page.locator('#petCandidateRows tr').first().waitFor({ state: 'visible', timeout: 8000 });
      assert.match(await page.locator('#petCandidateRows').innerText(), /가루/);
      // 품종 열 정렬 확인 (left)
      const breedAlign = await page.locator('#petCandidateRows tr:first-child td:nth-child(3)').evaluate((el) => getComputedStyle(el).textAlign);
      assert.equal(breedAlign, 'left', `${width}px 품종 열은 왼쪽 정렬이어야 함`);

      // 3) 가루 선택 -> 오늘 판매 패널 내부에 담기 버튼이 완전히 수납되어야 함 (1440px 탈출 버그 재발 방지)
      await page.locator('#petCandidateRows .pet-candidate-select').first().click();
      await page.waitForFunction(() => !document.querySelector('#petSalePanel').hidden && document.querySelector('#salePetId').value === '608', null, { timeout: 8000 });

      const panelBox = await page.locator('#petSalePanel').boundingBox();
      const addBtnBox = await page.locator('#addSaleItem').boundingBox();
      assert.ok(addBtnBox.x + addBtnBox.width <= panelBox.x + panelBox.width + 1, `${width}px 담기 버튼이 판매 패널 우측 테두리를 벗어나면 안 됨`);

      // 판매가 우측에 원가 배치 확인
      const priceBox = await page.locator('#salePrice').boundingBox();
      const costBox = await page.locator('#saleUnitCost').boundingBox();
      assert.ok(costBox.x >= priceBox.x + priceBox.width - 1 && Math.abs(costBox.y - priceBox.y) < 10, `${width}px 원가는 판매가 우측 같은 행에 있어야 함`);

      // 4) 상품 담기 -> 안내 문구 갱신 + 390px 삭제 버튼 화면 내 노출 + 진료기록 날짜폭 확인
      await page.locator('#saleProductSearch').click();
      await page.locator('#saleProductSuggestions .product-suggestion').first().click();
      await page.locator('#salePrice').fill('15000');
      await page.locator('#addSaleItem').click();
      assert.match(await page.locator('#saleMessage').innerText(), /저장하기/);
      assert.equal(await page.locator('#saleRows tr').count(), 1);
      if (width === 390) {
        const delBox = await page.locator('#saleRows button').first().boundingBox();
        assert.ok(delBox && delBox.x + delBox.width <= 390, '390px 모바일에서 장바구니 삭제 버튼이 화면 안에 완전히 보여야 함');
        const dateBox = await page.locator('#petTimeline tr:first-child td:first-child').boundingBox();
        assert.ok(dateBox && dateBox.width >= 96, '390px 모바일에서 진료기록 날짜 열이 겹치지 않도록 96px 이상이어야 함');
      }
      await noOverflow('상품 담은 상태');

      // 5) 다른 반려동물(초코)로 전환 -> 이전 아이(가루) 장바구니 & 진료기록 자동 비움
      await page.locator('#petSearchInput').fill('김영희');
      await page.locator('#petSearchButton').click();
      await page.locator('#petCandidateRows .pet-candidate-select').first().click();
      await page.waitForFunction(() => document.querySelector('#salePetId').value === '609', null, { timeout: 8000 });
      assert.equal(await page.locator('#saleRows tr').count(), 0, '다른 반려동물로 전환 시 이전 장바구니가 남아있으면 안 됨');
      assert.equal(await page.locator('#saleVisitRecord').inputValue(), '', '다른 반려동물로 전환 시 이전 진료기록이 남아있으면 안 됨');

      // 6) 초코에 상품 담은 뒤 [반려동물 없이 판매] 클릭 -> 장바구니·다음 알림일 잔류 방지
      await page.locator('#saleProductSearch').click();
      await page.locator('#saleProductSuggestions .product-suggestion').first().click();
      await page.locator('#salePrice').fill('10000');
      await page.locator('#addSaleItem').click();
      assert.equal(await page.locator('#saleRows tr').count(), 1);
      await page.locator('#petSaleNoPetButton').click();
      assert.equal(await page.locator('#saleRows tr').count(), 0, '반려동물 없이 판매 전환 시 이전 반려동물 장바구니가 비워져야 함');
      assert.equal(await page.locator('#saleNextDue').isHidden(), true, '반려동물 없이 판매 전환 시 이전 다음 알림일이 숨겨져야 함');

      // 7) 담고 닫기 클릭 -> 장바구니 정리 확인
      await page.locator('#saleProductSearch').click();
      await page.locator('#saleProductSuggestions .product-suggestion').first().click();
      await page.locator('#salePrice').fill('8000');
      await page.locator('#addSaleItem').click();
      assert.equal(await page.locator('#saleRows tr').count(), 1);
      await page.locator('#petSaleClose').click();
      await page.locator('#petSaleNoPetButton').click();
      assert.equal(await page.locator('#saleRows tr').count(), 0, '닫기 후 다시 열었을 때 이전 장바구니가 남아있으면 안 됨');

      await noOverflow('마무리');
      assert.deepEqual(errors, [], `${width}px 콘솔/페이지 오류: ${errors.join('; ')}`);
      await page.close();
      console.log(`PASS: ${width}px 고객·진료·판매 종합 QA 완료`);
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
