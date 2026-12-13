// 고객·진료·판매 > 오늘 판매: 판매가 우측 원가 자동 표시 + 잠금 해제(원가 수정) + 미등록 상품 입고관리 안내
// + 입고 관리 > 상품 매입단가 조회 인라인 원가 수정 검증 (1440px / 768px / 390px, admin + staff).
// 실제 쓰기 요청은 모두 mock으로 가로채서 실DB에 쓰지 않는다.
'use strict';

const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');

const port = 4309;
const base = `http://127.0.0.1:${port}`;
const root = path.join(__dirname, '..');
const accountFile = [
  path.join(root, 'test-accounts.local.json'),
  path.join(root, '..', 'kumin-pharmacy', 'test-accounts.local.json'),
  'E:/kumin-pharmacy/test-accounts.local.json'
].find((file) => fs.existsSync(file));

function createMockProducts() {
  return [
    {
      id: 101,
      code: 'M101',
      name: '아포퀠 5.4mg',
      sale_price: 25000,
      track_stock: true,
      supplier_id: null,
      product_stock: [{ quantity: 12 }],
      product_costs: { purchase_price: 14500, updated_at: '2026-12-01', list_price: 25000, supplier_name_raw: '도매A' },
      product_categories: { name: '의약품' }
    },
    {
      id: 102,
      code: 'M102',
      name: '레나메진 캡슐',
      sale_price: 42000,
      track_stock: true,
      supplier_id: null,
      product_stock: [{ quantity: 8 }],
      product_costs: null,
      product_categories: { name: '의약품' }
    },
    {
      id: 103,
      code: 'M103',
      name: '원가미등록 샘플약',
      sale_price: 15000,
      track_stock: true,
      supplier_id: null,
      product_stock: [{ quantity: 3 }],
      product_costs: null,
      product_categories: { name: '의약품' }
    }
  ];
}

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    if (await new Promise((resolve) => http.get(base, (r) => { r.resume(); resolve(true); }).on('error', () => resolve(false)))) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('테스트 서버를 시작하지 못했습니다.');
}

(async () => {
  assert.ok(accountFile, '시험 계정 파일을 찾지 못했습니다.');
  const accounts = JSON.parse(fs.readFileSync(accountFile, 'utf8')).accounts;
  const adminAccount = accounts.find((a) => a.role === 'admin');
  const staffAccount = accounts.find((a) => a.role === 'staff');
  const server = spawn(process.execPath, [path.join(root, 'node_modules/http-server/bin/http-server'), '-a', '127.0.0.1', '-p', String(port), '-c-1', root], { stdio: 'ignore' });
  let browser;
  try {
    await waitServer();
    browser = await chromium.launch();

    for (const width of [1440, 768, 390]) {
      const mockProducts = createMockProducts();
      const capturedSalePayloads = [];
      const capturedCostUpdates = [];

      const page = await browser.newPage({ viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|status of 451/.test(m.text())) errors.push(m.text());
      });

      await page.route('**/rest/v1/**', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const parts = url.pathname.split('/');
        const name = parts.pop();
        const parent = parts.pop();
        const select = url.searchParams.get('select') || '';
        const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

        if (request.method() === 'GET') {
          if (name === 'products' && select.includes('product_stock')) return json(mockProducts);
          if (name === 'purchase_items' && url.searchParams.get('product_id') === 'eq.102') {
            assert.equal(select, 'unit_cost', 'purchase_items 조회는 존재하는 컬럼(unit_cost)만 요청해야 함');
            assert.equal(url.searchParams.get('order'), 'id.desc', 'purchase_items 정렬은 id.desc여야 함');
            return json([{ unit_cost: 28400 }]);
          }
          if (name === 'purchase_items' && url.searchParams.get('product_id') === 'eq.103') {
            assert.equal(select, 'unit_cost', 'purchase_items 조회는 존재하는 컬럼(unit_cost)만 요청해야 함');
            return json([]);
          }
          return route.continue();
        }

        if (request.method() === 'POST' && parent === 'rpc' && name === 'rpc_create_sale') {
          const body = JSON.parse(request.postData() || '{}');
          capturedSalePayloads.push(body);
          for (const item of body.p_items || []) {
            if (item.unit_cost != null) {
              const found = mockProducts.find((p) => p.id === item.product_id);
              if (found) found.product_costs = { ...(found.product_costs || {}), purchase_price: item.unit_cost, updated_at: '2026-12-13' };
            }
          }
          return json(9991);
        }

        if (request.method() === 'POST' && parent === 'rpc' && name === 'rpc_update_product_cost') {
          const body = JSON.parse(request.postData() || '{}');
          capturedCostUpdates.push(body);
          const found = mockProducts.find((p) => p.id === body.p_product_id);
          if (found) found.product_costs = { ...(found.product_costs || {}), purchase_price: body.p_unit_cost, updated_at: '2026-12-13' };
          return json(body.p_unit_cost);
        }

        if (['POST', 'PATCH', 'DELETE', 'PUT'].includes(request.method())) {
          return route.fulfill({ status: 451, body: '{}' });
        }
        return route.continue();
      });

      await page.goto(base + '/index.html');
      await page.locator('#loginButton').click();
      await page.locator('#email').fill(adminAccount.email);
      await page.locator('#password').fill(adminAccount.password);
      await page.locator('#loginForm button[type=submit]').click();
      await page.waitForFunction(() => document.querySelector('#loginButton').textContent === '로그아웃', null, { timeout: 20000 });
      await page.waitForFunction(() => products.length === 3, null, { timeout: 15000 });

      await page.locator('.sidebar [data-view=pets]').click();
      await page.locator('#petSaleNoPetButton').click();
      await page.locator('#petSalePanel').waitFor({ state: 'visible' });

      const noOverflow = async (label) => {
        const ok = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        assert.equal(ok, true, `${width}px 가로 넘침 (${label})`);
      };

      // 1) 판매가 우측 원가 배치 & 초기 잠금 확인
      const priceBox = await page.locator('#salePrice').boundingBox();
      const costBox = await page.locator('#saleUnitCost').boundingBox();
      assert.ok(priceBox && costBox, `${width}px 판매가/원가 입력창 표시 확인`);
      assert.ok(costBox.x >= priceBox.x + priceBox.width - 1, `${width}px 원가가 판매가 우측에 배치되어야 함`);
      assert.ok(Math.abs(costBox.y - priceBox.y) < 10, `${width}px 원가와 판매가가 같은 행에 정렬되어야 함`);
      assert.equal(await page.locator('#saleUnitCost').inputValue(), '—');
      assert.equal(await page.locator('#saleUnitCost').getAttribute('readonly'), '');
      assert.equal(await page.locator('#saleUnitCostEdit').isVisible(), true);
      assert.equal(await page.locator('#saleUnitCostEdit').isDisabled(), true);
      await noOverflow('초기 상태');

      // 2) 상품 선택 -> 원가 자동 표시 + 잠금 유지 + 원가 수정 버튼 활성화
      await page.locator('#saleProductSearch').fill('아포');
      await page.locator('#saleProductSuggestions .product-suggestion').first().click();
      assert.equal(await page.locator('#salePrice').inputValue(), '25000');
      assert.equal(await page.locator('#saleUnitCost').inputValue(), '14,500원');
      assert.equal(await page.locator('#saleUnitCost').getAttribute('readonly'), '');
      assert.equal(await page.locator('#saleUnitCostEdit').isDisabled(), false);

      // 3) 원가 수정 버튼 클릭 -> 잠금 해제 -> Escape 취소 -> 원상복구 및 재잠금
      await page.locator('#saleUnitCostEdit').click();
      assert.equal(await page.locator('#saleUnitCost').getAttribute('readonly'), null);
      assert.equal(await page.locator('#saleUnitCostEdit').innerText(), '수정 완료');
      await page.locator('#saleUnitCost').fill('19999');
      await page.locator('#saleUnitCost').press('Escape');
      assert.equal(await page.locator('#saleUnitCost').getAttribute('readonly'), '');
      assert.equal(await page.locator('#saleUnitCost').inputValue(), '14,500원');

      // 4) 원가 수정 버튼 클릭 -> 16000 입력 -> 수정 완료 -> 장바구니 반영 & 판매 등록 payload 검증
      await page.locator('#saleUnitCostEdit').click();
      await page.locator('#saleUnitCost').fill('16000');
      await page.locator('#saleUnitCostEdit').click();
      assert.equal(await page.locator('#saleUnitCost').getAttribute('readonly'), '');
      assert.equal(await page.locator('#saleUnitCost').inputValue(), '16,000원');
      assert.equal(await page.locator('#saleUnitCost').evaluate((el) => el.classList.contains('is-modified')), true);
      await noOverflow('원가 수정 완료');

      await page.locator('#addSaleItem').click();
      assert.equal(await page.locator('#saleUnitCost').inputValue(), '—');
      assert.equal(await page.locator('#saleUnitCostEdit').isDisabled(), true);
      assert.match(await page.locator('#saleRows').innerText(), /원가 수정: 16,000원/);

      await page.locator('#submitSale').click();
      await page.waitForFunction(() => document.querySelector('#saleMessage').textContent.includes('판매 번호: 9991'), null, { timeout: 10000 });
      assert.equal(capturedSalePayloads.length, 1);
      assert.equal(capturedSalePayloads[0].p_items[0].unit_cost, 16000, '판매 등록 시 수정된 unit_cost가 서버로 전달되어야 함');

      // 5) 최근 입고 단가(purchase_items) 폴백 및 미등록 표시 확인
      await page.locator('#saleProductSearch').fill('레나메진');
      await page.locator('#saleProductSuggestions .product-suggestion').first().click();
      await page.waitForFunction(() => document.querySelector('#saleUnitCost').value === '28,400원', null, { timeout: 5000 });

      await page.locator('#saleProductSearch').fill('원가미등록');
      await page.locator('#saleProductSuggestions .product-suggestion').first().click();
      await page.waitForFunction(() => document.querySelector('#saleUnitCost').value === '미등록', null, { timeout: 5000 });

      // 6) 미등록 상품명 입력 -> 입고 관리 선등록 안내 + 입고 관리 이동
      await page.locator('#saleProductSearch').fill('미등록신약999');
      assert.match(await page.locator('#saleProductSuggestions .suggestion-empty').innerText(), /입고 관리/);
      assert.match(await page.locator('#saleProductHint').innerText(), /입고 관리/);
      await page.locator('#addSaleItem').click();
      assert.match(await page.locator('#saleMessage').innerText(), /입고 관리/);
      await page.locator('#saleProductSearch').focus();
      await page.locator('#saleProductSuggestions .suggestion-go-purchase').click();
      assert.equal(await page.locator('#purchases').evaluate((el) => el.classList.contains('active')), true);

      // 7) 입고 관리 > 상품 매입단가 조회 인라인 수정 검증
      await page.locator('#costLookupSearch').fill('아포');
      await page.locator('#costLookupRows .cost-edit-btn').first().click();
      await page.locator('#costLookupRows .cost-inline-input').fill('17200');
      await page.locator('#costLookupRows .cost-save-btn').click();
      await page.waitForFunction(() => document.querySelector('#costLookupMessage').textContent.includes('17,200원'), null, { timeout: 5000 });
      assert.equal(capturedCostUpdates.length, 1);
      assert.deepEqual(capturedCostUpdates[0], { p_product_id: 101, p_unit_cost: 17200 });
      assert.match(await page.locator('#costLookupRows').innerText(), /17,200원/);
      await noOverflow('입고 관리 원가 수정');

      assert.deepEqual(errors, [], `${width}px 콘솔/페이지 오류: ${errors.join('; ')}`);
      await page.close();
      console.log(`PASS: ${width}px 판매 원가 표시·잠금해제 수정 + 미등록 안내 + 입고관리 원가 수정 검증 완료`);
    }

    // 8) 직원(staff) 계정: 원가 수정 버튼 숨김 확인
    if (staffAccount) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Seoul' });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/favicon|status of 451/.test(m.text())) errors.push(m.text());
      });
      await page.goto(base + '/index.html');
      await page.locator('#loginButton').click();
      await page.locator('#email').fill(staffAccount.email);
      await page.locator('#password').fill(staffAccount.password);
      await page.locator('#loginForm button[type=submit]').click();
      await page.waitForFunction(() => document.querySelector('#loginButton').textContent === '로그아웃', null, { timeout: 20000 });
      await page.locator('.sidebar [data-view=pets]').click();
      await page.locator('#petSaleNoPetButton').click();
      await page.locator('#petSalePanel').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#saleUnitCostEdit').isVisible(), false, '직원 화면에는 원가 수정 버튼이 보이지 않아야 함');
      assert.equal(await page.locator('#saleUnitCost').getAttribute('readonly'), '');
      assert.deepEqual(errors, [], `staff 콘솔/페이지 오류: ${errors.join('; ')}`);
      await page.close();
      console.log('PASS: staff 계정 원가 수정 버튼 숨김 및 잠금 유지 확인');
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
