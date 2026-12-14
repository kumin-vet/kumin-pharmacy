// ad-core.js 단위 시험(광고 효율 계산). 실행: node tests/ad-core.test.cjs
const assert = require('node:assert/strict');
const Ad = require('../ad-core.js');

let count = 0;
function check(name, fn) {
  try { fn(); count += 1; } catch (error) { console.error(`FAIL: ${name}\n${error.message}`); process.exitCode = 1; }
}
const TODAY = '2026-11-23'; // 월요일
const row = (o) => ({ perf_date: TODAY, platform: 'naver', campaign_name: 'A', ad_group_name: '', creative_or_keyword: '', target_region: '강동구', time_slot: 'all', impressions: 0, clicks: 0, spend: 0, inquiries: 0, calls: 0, directions: 0, coupon_uses: 0, conversions: 0, ...o });

check('ratio: 분모가 0이거나 없으면 null(0으로 나누지 않는다)', () => {
  assert.equal(Ad.ratio(5, 0), null);
  assert.equal(Ad.ratio(5, null), null);
  assert.equal(Ad.ratio(1, 4), 0.25);
});

check('resolveRange: 오늘/7일/30일/이번 달/사용자 지정', () => {
  assert.deepEqual(Ad.resolveRange('today', TODAY), { from: '2026-11-23', to: '2026-11-23' });
  assert.deepEqual(Ad.resolveRange('7d', TODAY), { from: '2026-11-17', to: '2026-11-23' });
  assert.deepEqual(Ad.resolveRange('30d', TODAY), { from: '2026-10-25', to: '2026-11-23' });
  assert.deepEqual(Ad.resolveRange('month', TODAY), { from: '2026-11-01', to: '2026-11-23' });
  assert.deepEqual(Ad.resolveRange('custom', TODAY, { from: '2026-11-05', to: '2026-11-10' }), { from: '2026-11-05', to: '2026-11-10' });
  assert.equal(Ad.resolveRange('custom', TODAY, { from: '2026-11-10', to: '2026-11-05' }), null); // 거꾸로 입력
  assert.equal(Ad.resolveRange('custom', TODAY, { from: '', to: '' }), null);
});

check('previousRange: 같은 길이의 바로 앞 기간', () => {
  assert.deepEqual(Ad.previousRange({ from: '2026-11-17', to: '2026-11-23' }), { from: '2026-11-10', to: '2026-11-16' });
  assert.deepEqual(Ad.previousRange({ from: '2026-11-23', to: '2026-11-23' }), { from: '2026-11-22', to: '2026-11-22' });
});

check('filterRows: 기간·매체·지역·캠페인·시간대', () => {
  const rows = [row({ perf_date: '2026-11-20' }), row({ platform: 'daangn', target_region: '하남시' }), row({ campaign_name: 'B', time_slot: 'lunch' }), row({ perf_date: '2026-10-01' })];
  assert.equal(Ad.filterRows(rows, { from: '2026-11-01', to: '2026-11-30' }).length, 3);
  assert.equal(Ad.filterRows(rows, { platform: 'daangn' }).length, 1);
  assert.equal(Ad.filterRows(rows, { region: '하남시' }).length, 1);
  assert.equal(Ad.filterRows(rows, { campaign: 'B' }).length, 1);
  assert.equal(Ad.filterRows(rows, { slot: 'lunch' }).length, 1);
  assert.equal(Ad.filterRows(rows, {}).length, 4);
});

check('filterRows: 시간대 "weekend"는 토·일 날짜를 모두 포함한다', () => {
  const rows = [row({ perf_date: '2026-11-21' }), row({ perf_date: '2026-11-22' }), row({ perf_date: '2026-11-23' })];
  assert.equal(Ad.filterRows(rows, { slot: 'weekend' }).length, 2);
});

check('summarize: 합계와 CTR·CPC(클릭·노출이 0이면 null)', () => {
  const s = Ad.summarize([row({ impressions: 1000, clicks: 50, spend: 25000, inquiries: 3, calls: 2, directions: 4, coupon_uses: 1, conversions: 2 }), row({ impressions: 1000, clicks: 50, spend: 25000 })]);
  assert.equal(s.spend, 50000); assert.equal(s.impressions, 2000); assert.equal(s.clicks, 100);
  assert.equal(s.ctr, 0.05); assert.equal(s.cpc, 500);
  assert.equal(s.actions, 3 + 2 + 4 + 1); // 문의+전화+길찾기+쿠폰
  const empty = Ad.summarize([]);
  assert.equal(empty.ctr, null); assert.equal(empty.cpc, null); assert.equal(empty.spend, 0);
});

check('compare: 이전 기간이 없거나 0이면 "비교 데이터 부족", 있으면 증감률', () => {
  assert.deepEqual(Ad.compare(120, 100), { state: 'ok', pct: 0.2 });
  assert.deepEqual(Ad.compare(50, 100), { state: 'ok', pct: -0.5 });
  assert.equal(Ad.compare(50, 0).state, 'insufficient');
  assert.equal(Ad.compare(50, null).state, 'insufficient');
  assert.equal(Ad.compare(null, 100).state, 'insufficient');
});

check('directMetrics: 직접 확인 매출만 직접 ROAS·CPA에 들어가고 직원 추정은 따로 센다', () => {
  const sales = [
    { sale_date: TODAY, amount: 30000, platform: 'naver', region: '강동구', confidence: 'direct' },
    { sale_date: TODAY, amount: 50000, platform: 'naver', region: '강동구', confidence: 'direct' },
    { sale_date: TODAY, amount: 99000, platform: 'naver', region: '강동구', confidence: 'estimated' },
    { sale_date: TODAY, amount: 11000, platform: 'naver', region: '강동구', confidence: 'unknown' },
    { sale_date: TODAY, amount: 77000, platform: 'none', region: '강동구', confidence: 'direct' } // 광고 아님
  ];
  const m = Ad.directMetrics(sales, 40000);
  assert.equal(m.directCount, 2); assert.equal(m.directRevenue, 80000);
  assert.equal(m.estimatedRevenue, 99000); assert.equal(m.estimatedCount, 1);
  assert.equal(m.roas, 2); assert.equal(m.cpa, 20000);
  const noSpend = Ad.directMetrics(sales, 0);
  assert.equal(noSpend.roas, null); assert.equal(noSpend.cpa, null);
  assert.equal(Ad.directMetrics([], 10000).cpa, null); // 직접 전환 0건이면 CPA 계산 불가
});

check('groupSummaries: 키별 합계(광고비 많은 순)', () => {
  const g = Ad.groupSummaries([row({ target_region: '하남시', spend: 10 }), row({ target_region: '강동구', spend: 30 }), row({ target_region: '하남시', spend: 5 })], (r) => r.target_region);
  assert.deepEqual(g.map((x) => [x.key, x.spend]), [['강동구', 30], ['하남시', 15]]);
});

function salesOn(date, region, n, amount, extra = {}) {
  return Array.from({ length: n }, () => ({ sale_date: date, amount, platform: 'none', region, confidence: 'direct', ...extra }));
}

check('experimentResult: 비교 지역이 없으면 계산을 막고 이유를 알려 준다', () => {
  const r = Ad.experimentResult({ start_date: '2026-11-10', end_date: '2026-11-16', test_region: '하남시', control_region: null, metric: 'sales' }, [], TODAY);
  assert.equal(r.ok, false); assert.match(r.reason, /비교 지역/);
});

check('experimentResult: 시작 전이면 막는다', () => {
  const r = Ad.experimentResult({ start_date: '2026-12-01', end_date: '2026-12-07', test_region: '하남시', control_region: '구리시', metric: 'sales' }, [], TODAY);
  assert.equal(r.ok, false); assert.match(r.reason, /시작/);
});

check('experimentResult: 지역별 전·후 매출 기록이 부족하면 막는다(표본 부족)', () => {
  const sales = [...salesOn('2026-11-12', '하남시', 1, 10000), ...salesOn('2026-11-02', '구리시', 1, 10000)];
  const r = Ad.experimentResult({ start_date: '2026-11-10', end_date: '2026-11-16', test_region: '하남시', control_region: '구리시', metric: 'sales' }, sales, TODAY);
  assert.equal(r.ok, false); assert.match(r.reason, /부족/);
});

check('experimentResult: 증분 매출 = 집행 지역 변화 - 비교 지역 변화', () => {
  // 실험 11/10~11/16(7일), 비교 구간(전) 11/03~11/09
  const sales = [
    ...salesOn('2026-11-05', '하남시', 5, 10000), // 전 5만
    ...salesOn('2026-11-12', '하남시', 8, 10000), // 후 8만 → +3만
    ...salesOn('2026-11-05', '구리시', 5, 10000), // 전 5만
    ...salesOn('2026-11-12', '구리시', 6, 10000)  // 후 6만 → +1만
  ];
  const r = Ad.experimentResult({ start_date: '2026-11-10', end_date: '2026-11-16', test_region: '하남시', control_region: '구리시', metric: 'sales' }, sales, TODAY);
  assert.equal(r.ok, true);
  assert.equal(r.testBefore, 50000); assert.equal(r.testAfter, 80000);
  assert.equal(r.controlBefore, 50000); assert.equal(r.controlAfter, 60000);
  assert.equal(r.incremental, 20000);
});

check('experimentResult: 방문건수·객단가·광고코드 매출 지표', () => {
  const sales = [
    ...salesOn('2026-11-05', '하남시', 5, 10000), ...salesOn('2026-11-12', '하남시', 5, 20000, { platform: 'naver' }),
    ...salesOn('2026-11-05', '구리시', 5, 10000), ...salesOn('2026-11-12', '구리시', 5, 10000)
  ];
  const base = { start_date: '2026-11-10', end_date: '2026-11-16', test_region: '하남시', control_region: '구리시' };
  assert.equal(Ad.experimentResult({ ...base, metric: 'visits' }, sales, TODAY).incremental, 0);
  assert.equal(Ad.experimentResult({ ...base, metric: 'avg_ticket' }, sales, TODAY).incremental, 10000); // (20000-10000)-(10000-10000)
  const code = Ad.experimentResult({ ...base, metric: 'ad_code_sales' }, sales, TODAY);
  assert.equal(code.ok, false); // 전 기간에 광고코드 매출 기록이 없어 막힌다
});

check('experimentResult: 진행 중이면 오늘까지만 보고 같은 길이의 앞 구간과 비교한다', () => {
  const sales = [
    ...salesOn('2026-11-19', '하남시', 5, 10000), ...salesOn('2026-11-22', '하남시', 7, 10000),
    ...salesOn('2026-11-19', '구리시', 5, 10000), ...salesOn('2026-11-22', '구리시', 5, 10000)
  ];
  // 11/20~11/30 실험, 오늘 11/23 → 후 구간 11/20~11/23(4일), 전 구간 11/16~11/19
  const r = Ad.experimentResult({ start_date: '2026-11-20', end_date: '2026-11-30', test_region: '하남시', control_region: '구리시', metric: 'sales' }, sales, TODAY);
  assert.equal(r.ok, true); assert.equal(r.days, 4); assert.equal(r.incremental, 20000);
});

check('kpiIncremental: 계산 가능한 실험이 없으면 not_ready, 있으면 합산과 증분 ROAS', () => {
  assert.equal(Ad.kpiIncremental([], [], [], TODAY).state, 'not_ready');
  const exp = { id: 1, start_date: '2026-11-10', end_date: '2026-11-16', test_region: '하남시', control_region: '구리시', metric: 'sales', platform: 'naver', status: 'done' };
  const sales = [...salesOn('2026-11-05', '하남시', 5, 10000), ...salesOn('2026-11-12', '하남시', 8, 10000), ...salesOn('2026-11-05', '구리시', 5, 10000), ...salesOn('2026-11-12', '구리시', 6, 10000)];
  const ads = [row({ perf_date: '2026-11-12', target_region: '하남시', spend: 10000 }), row({ perf_date: '2026-11-12', target_region: '구리시', spend: 99999 })];
  const k = Ad.kpiIncremental([exp], sales, ads, TODAY);
  assert.equal(k.state, 'ok'); assert.equal(k.incremental, 20000); assert.equal(k.spend, 10000); assert.equal(k.roas, 2);
  const mixed = Ad.kpiIncremental([exp, { ...exp, id: 2, metric: 'visits' }], sales, ads, TODAY);
  assert.equal(mixed.incremental, 20000); // 방문건수 지표 실험은 금액 합계에 섞지 않는다
});

check('buildInsights: 전환 없는 광고비·표본 부족·좋은 효율을 관찰 문장으로 만든다(단정·보장 표현 없음)', () => {
  const groups = [
    { key: '구리시', spend: 60000, clicks: 80, impressions: 3000, ctr: 80 / 3000, conversions: 0, directRevenue: 0 },
    { key: '하남시', spend: 20000, clicks: 40, impressions: 1500, ctr: 40 / 1500, conversions: 3, directRevenue: 120000 },
    { key: '강동구', spend: 50000, clicks: 100, impressions: 3000, ctr: 100 / 3000, conversions: 12, directRevenue: 400000 }
  ];
  const out = Ad.buildInsights(groups, { label: '지역' });
  const text = out.map((i) => i.text).join('\n');
  assert.match(text, /구리시.*전환/);
  assert.match(text, /하남시.*표본이 3건/);
  assert.match(text, /하남시.*2주 추가 관찰/);
  assert.doesNotMatch(text, /보장|확실|반드시|최저가|치료/);
  assert.ok(out.some((i) => i.type === 'nocv') && out.some((i) => i.type === 'sample'));
});

check('buildInsights: CTR은 높은데 전환이 낮은 소재를 알려 준다', () => {
  const groups = [
    { key: '소재A', spend: 30000, clicks: 200, impressions: 2000, ctr: 0.1, conversions: 1, directRevenue: 10000 },
    { key: '소재B', spend: 30000, clicks: 100, impressions: 5000, ctr: 0.02, conversions: 10, directRevenue: 300000 }
  ];
  const out = Ad.buildInsights(groups, { label: '소재' });
  assert.ok(out.some((i) => i.type === 'ctr' && /소재A/.test(i.text)));
});

check('buildInsights: 데이터가 없으면 빈 목록', () => { assert.deepEqual(Ad.buildInsights([], { label: '지역' }), []); });

check('parseAdCsv: 한글·영문 머리글, 날짜 형식, 매체·시간대 한글을 받아들인다', () => {
  const text = '﻿날짜,매체,캠페인명,광고그룹,소재/키워드,지역,시간대,노출수,클릭수,광고비,문의수,전화클릭,길찾기,쿠폰사용,전환수\r\n2026.11.20,네이버,겨울 접종,그룹1,"강아지, 접종",하남시,점심,1000,50,25000,2,1,3,0,2\r\n';
  const r = Ad.parseAdCsv(text);
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows.length, 1);
  const x = r.rows[0];
  assert.equal(x.perf_date, '2026-11-20'); assert.equal(x.platform, 'naver'); assert.equal(x.creative_or_keyword, '강아지, 접종');
  assert.equal(x.time_slot, 'lunch'); assert.equal(x.spend, 25000); assert.equal(x.source_type, 'csv');
});

check('parseAdCsv: 필수 열이 없으면 파일 전체를 막고, 잘못된 행은 줄 번호와 이유를 알려 준다', () => {
  const noCol = Ad.parseAdCsv('날짜,매체\n2026-11-20,네이버');
  assert.equal(noCol.rows.length, 0); assert.match(noCol.fatal, /캠페인/);
  const text = 'date,platform,campaign_name,target_region,impressions,clicks,spend\n' +
    '2026-11-20,naver,A,하남시,1000,50,25000\n' +
    '2026-13-45,naver,A,하남시,1000,50,25000\n' +
    '2026-11-20,google,A,하남시,1000,50,25000\n' +
    '2026-11-20,naver,A,서울시,1000,50,25000\n' +
    '2026-11-20,naver,A,하남시,-5,50,25000\n' +
    '2026-11-20,naver,A,하남시,10,50,25000\n' +
    '2026-11-20,naver,A,하남시,1000,50,25000\n';
  const r = Ad.parseAdCsv(text);
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.errors.map((e) => e.line), [3, 4, 5, 6, 7, 8]);
  assert.match(r.errors[0].reason, /날짜/); assert.match(r.errors[1].reason, /매체/); assert.match(r.errors[2].reason, /지역/);
  assert.match(r.errors[3].reason, /숫자|0 이상/); assert.match(r.errors[4].reason, /클릭/); assert.match(r.errors[5].reason, /중복/);
});

check('parseAdCsv: 비어 있으면 안내', () => { assert.match(Ad.parseAdCsv('').fatal, /비어/); });

check('CSV_TEMPLATE: 머리글과 예시 한 줄이 있고 그대로 다시 읽힌다', () => {
  const r = Ad.parseAdCsv(Ad.CSV_TEMPLATE);
  assert.deepEqual(r.errors, []); assert.equal(r.rows.length, 1);
});

check('rowKey·classifyRows: 같은 키는 갱신, 없으면 신규', () => {
  const a = { perf_date: '2026-11-20', platform: 'naver', campaign_name: 'A', ad_group_name: '', creative_or_keyword: '', target_region: '하남시', time_slot: 'all' };
  const b = { ...a, campaign_name: 'B' };
  const res = Ad.classifyRows([a, b], new Set([Ad.rowKey(a)]));
  assert.equal(res.updated.length, 1); assert.equal(res.created.length, 1);
});

check('slotOfTime: 오전 09~12, 점심 12~14, 오후 14~17, 저녁 17~20:30, 그 밖은 null', () => {
  assert.equal(Ad.slotOfTime('09:00'), 'morning'); assert.equal(Ad.slotOfTime('11:59'), 'morning');
  assert.equal(Ad.slotOfTime('12:00'), 'lunch'); assert.equal(Ad.slotOfTime('14:00'), 'afternoon');
  assert.equal(Ad.slotOfTime('17:00'), 'evening'); assert.equal(Ad.slotOfTime('20:30'), 'evening');
  assert.equal(Ad.slotOfTime('20:31'), null); assert.equal(Ad.slotOfTime('08:59'), null); assert.equal(Ad.slotOfTime(''), null);
});

check('judgeStatus: 광고 없음·전환 확인 필요·표본 적음·효율(좋아 보임/낮아 보임/보통)', () => {
  assert.equal(Ad.judgeStatus({ spend: 0, conversions: 0, directRevenue: 0 }).id, 'none');
  assert.equal(Ad.judgeStatus({ spend: 30000, conversions: 0, directRevenue: 0 }).id, 'nocv');
  assert.equal(Ad.judgeStatus({ spend: 5000, conversions: 0, directRevenue: 0 }).id, 'sample');
  assert.equal(Ad.judgeStatus({ spend: 30000, conversions: 3, directRevenue: 200000 }).id, 'sample');
  assert.equal(Ad.judgeStatus({ spend: 30000, conversions: 9, directRevenue: 200000 }).id, 'good');
  assert.equal(Ad.judgeStatus({ spend: 30000, conversions: 9, directRevenue: 10000 }).id, 'low');
  assert.equal(Ad.judgeStatus({ spend: 30000, conversions: 9, directRevenue: 60000 }).id, 'normal');
  assert.doesNotMatch(Object.values(Ad.judgeStatus({ spend: 30000, conversions: 9, directRevenue: 200000 })).join(' '), /보장|추천|반드시/);
});

check('experimentDailyIncremental: 하루 값의 합이 실험 전체 증분 매출과 같다', () => {
  const sales = [
    ...salesOn('2026-11-05', '하남시', 5, 10000), ...salesOn('2026-11-12', '하남시', 8, 10000),
    ...salesOn('2026-11-05', '구리시', 5, 10000), ...salesOn('2026-11-12', '구리시', 6, 10000)
  ];
  const exp = { start_date: '2026-11-10', end_date: '2026-11-16', test_region: '하남시', control_region: '구리시', metric: 'sales' };
  const daily = Ad.experimentDailyIncremental(exp, sales, TODAY);
  assert.equal(daily.length, 7);
  assert.equal(Math.round(daily.reduce((a, d) => a + d.value, 0)), 20000);
  assert.equal(Ad.experimentDailyIncremental({ ...exp, control_region: null }, sales, TODAY), null);
  assert.equal(Ad.experimentDailyIncremental({ ...exp, metric: 'visits' }, sales, TODAY), null);
});

check('rankRegions: 클릭률 높은 순으로 정렬하고 광고 없는 지역은 따로 뺀다', () => {
  const g = (key, impressions, clicks, spend) => ({ key, impressions, clicks, spend, ctr: Ad.ratio(clicks, impressions), cpc: Ad.ratio(spend, clicks) });
  const out = Ad.rankRegions([g('강동구', 304, 5, 450), g('성남시', 0, 0, 0), g('구리시', 64, 3, 280), g('하남시', 160, 1, 100), g('광주시', 0, 0, 0)], 'ctr');
  assert.deepEqual(out.active.map((r) => r.key), ['구리시', '강동구', '하남시']);
  assert.deepEqual(out.idle, ['성남시', '광주시']);
});

check('rankRegions: 기본은 클릭 많은 순(같으면 클릭률), 매출 순은 직접 매출(같으면 클릭)', () => {
  const g = (key, impressions, clicks, directRevenue) => ({ key, impressions, clicks, spend: clicks * 90, ctr: Ad.ratio(clicks, impressions), directRevenue });
  const list = [g('남양주시', 142, 3, 0), g('강동구', 304, 5, 10000), g('구리시', 64, 3, null), g('하남시', 160, 1, 30000)];
  assert.deepEqual(Ad.rankRegions(list).active.map((r) => r.key), ['강동구', '구리시', '남양주시', '하남시']);
  assert.deepEqual(Ad.rankRegions(list, 'revenue').active.map((r) => r.key), ['하남시', '강동구', '구리시', '남양주시']);
});

check('rankRegions: 클릭률 막대는 가장 높은 지역이 1', () => {
  const out = Ad.rankRegions([{ key: 'a', impressions: 100, clicks: 10, spend: 900, ctr: 0.1 }, { key: 'b', impressions: 100, clicks: 5, spend: 450, ctr: 0.05 }, { key: 'c', impressions: 0, clicks: 0, spend: 100, ctr: null }]);
  assert.deepEqual(out.active.map((r) => [r.key, r.share]), [['a', 1], ['b', 0.5], ['c', 0]]);
  assert.deepEqual(out.idle, []);
});

check('previousCovered: 이전 기간 시작일부터 기록이 있는 매체일 때만 비교한다', () => {
  const rows = [row({ platform: 'daangn', perf_date: '2026-10-29' }), row({ platform: 'daangn', perf_date: '2026-11-20' })];
  const cur = [rows[1]];
  assert.equal(Ad.previousCovered(rows, cur, { from: '2026-09-30', to: '2026-10-29' }), false); // 이전 기간 중 하루만 있음
  assert.equal(Ad.previousCovered(rows, cur, { from: '2026-10-29', to: '2026-11-09' }), true);
  assert.equal(Ad.previousCovered(rows, [], { from: '2026-10-29', to: '2026-11-09' }), false);
  const naver = row({ platform: 'naver', perf_date: '2026-11-18' }); // 방금 시작한 매체가 섞이면 비교하지 않는다
  assert.equal(Ad.previousCovered([...rows, naver], [rows[1], naver], { from: '2026-10-29', to: '2026-11-09' }), false);
});

check('periodBuckets: 7일이 넘으면 끝 날짜부터 7일씩 묶고, 남는 앞부분은 일수를 알려 준다(왼쪽이 과거)', () => {
  const rows = [row({ perf_date: '2026-10-31', clicks: 1, spend: 90, impressions: 10 }), row({ perf_date: '2026-11-01', clicks: 2, spend: 180, impressions: 20 }), row({ perf_date: '2026-11-28', clicks: 1, spend: 100, impressions: 5 }), row({ perf_date: '2026-11-29', clicks: 9 })];
  const out = Ad.periodBuckets(rows, { from: '2026-10-31', to: '2026-11-28' });
  assert.deepEqual(out.map((b) => [b.from, b.to, b.days]), [['2026-10-31', '2026-10-31', 1], ['2026-11-01', '2026-11-07', 7], ['2026-11-08', '2026-11-14', 7], ['2026-11-15', '2026-11-21', 7], ['2026-11-22', '2026-11-28', 7]]);
  assert.deepEqual(out.map((b) => [b.clicks, b.spend, b.impressions]), [[1, 90, 10], [2, 180, 20], [0, 0, 0], [0, 0, 0], [1, 100, 5]]);
});

check('periodBuckets: 7일 이하는 하루씩, 거꾸로 된 기간은 빈 목록', () => {
  const out = Ad.periodBuckets([row({ perf_date: '2026-11-27', clicks: 3 })], { from: '2026-11-26', to: '2026-11-28' });
  assert.deepEqual(out.map((b) => [b.from, b.to, b.days, b.clicks]), [['2026-11-26', '2026-11-26', 1, 0], ['2026-11-27', '2026-11-27', 1, 3], ['2026-11-28', '2026-11-28', 1, 0]]);
  assert.equal(Ad.periodBuckets([], { from: '2026-11-22', to: '2026-11-28' }).length, 7);
  assert.deepEqual(Ad.periodBuckets([], { from: '2026-11-29', to: '2026-11-28' }), []);
});

check('chartEnd: 오늘과 아직 자료가 없는 날은 그래프에서 뺀다', () => {
  const rows = [row({ perf_date: '2026-11-27' }), row({ perf_date: '2026-11-28' })];
  assert.equal(Ad.chartEnd(rows, '2026-11-30', '2026-11-30'), '2026-11-28');
  assert.equal(Ad.chartEnd([...rows, row({ perf_date: '2026-11-30' })], '2026-11-30', '2026-11-30'), '2026-11-29');
  assert.equal(Ad.chartEnd(rows, '2026-11-20', '2026-11-30'), '2026-11-20');
  assert.equal(Ad.chartEnd([], '2026-11-30', '2026-11-30'), null);
});

check('regionPeriods: 지역 × 기간 표. 노출 많은 지역부터, 기록 없는 지역은 빼고, 칸마다 클릭률을 낸다', () => {
  const rows = [
    row({ perf_date: '2026-11-15', target_region: '하남시', impressions: 40, clicks: 1 }),
    row({ perf_date: '2026-11-22', target_region: '강동구', impressions: 100, clicks: 2 }),
    row({ perf_date: '2026-11-23', target_region: '강동구', impressions: 50 })
  ];
  const buckets = Ad.periodBuckets(rows, { from: '2026-11-15', to: '2026-11-28' });
  const out = Ad.regionPeriods(rows, buckets);
  assert.deepEqual(out.rows.map((r) => r.region), ['강동구', '하남시']);
  assert.deepEqual(out.rows[0].cells.map((c) => [c.impressions, c.clicks, c.ctr]), [[0, 0, null], [150, 2, 2 / 150]]);
  assert.deepEqual(out.rows[1].cells.map((c) => [c.impressions, c.clicks]), [[40, 1], [0, 0]]);
  assert.deepEqual([out.maxImpressions, out.maxClicks], [150, 2]);
});

check('regionPeriods: 기록이 없으면 빈 표', () => {
  const out = Ad.regionPeriods([], Ad.periodBuckets([], { from: '2026-11-22', to: '2026-11-28' }));
  assert.deepEqual(out.rows, []);
  assert.deepEqual([out.maxImpressions, out.maxClicks], [0, 0]);
});

const AB = { target: 400, ads: [{ id: '111', label: 'A', title: 'A title' }, { id: '222', label: 'B', title: 'B title' }] };
const abRow = (id, date, o) => row({ platform: 'daangn', creative_or_keyword: id, perf_date: date, ...o });

check('creativeName: number ids show the saved ad name', () => {
  assert.equal(Ad.creativeName(row({ creative_or_keyword: '1765506157525343000', memo: 'ad name' })), 'ad name');
  assert.equal(Ad.creativeName(row({ creative_or_keyword: '1765506157525343000', memo: '' })), '광고 3000');
  assert.equal(Ad.creativeName(row({ creative_or_keyword: 'keyword', memo: 'memo' })), 'keyword');
  assert.equal(Ad.creativeName(row({ creative_or_keyword: '' })), '');
});

check('abCompare: starts the day after the new ad is first shown, sums all regions, skips today and other ads', () => {
  const rows = [
    abRow('111', '2026-11-29', { impressions: 50, clicks: 5 }),
    abRow('222', '2026-12-01', { impressions: 3 }),
    abRow('111', '2026-12-02', { impressions: 100, clicks: 2, spend: 180 }),
    abRow('111', '2026-12-02', { target_region: 'x', impressions: 20 }),
    abRow('222', '2026-12-02', { impressions: 80, clicks: 1, spend: 90 }),
    abRow('222', '2026-12-09', { impressions: 10 }),
    abRow('222', '2026-12-10', { impressions: 999 }),
    abRow('999', '2026-12-02', { impressions: 500 })
  ];
  const out = Ad.abCompare(rows, AB, '', '2026-12-10');
  assert.deepEqual([out.completeDays, out.missingDays], [1, 7]);
  assert.deepEqual([out.autoStart, out.start, out.through, out.days], ['2026-12-02', '2026-12-02', '2026-12-09', 8]);
  assert.deepEqual(out.ads.map((a) => [a.label, a.impressions, a.clicks, a.spend, a.ctr]), [['A', 120, 2, 180, 2 / 120], ['B', 90, 1, 90, 1 / 90]]);
  assert.deepEqual(out.weeks.map((w) => [w.from, w.to, w.ads.map((a) => a.impressions)]), [['2026-12-02', '2026-12-08', [120, 80]], ['2026-12-09', '2026-12-09', [0, 10]]]);
});

check('abCompare: a chosen start date wins; before any data it reports zeros', () => {
  const rows = [abRow('222', '2026-12-01', { impressions: 3 }), abRow('111', '2026-12-03', { impressions: 7 }), abRow('111', '2026-12-04', { impressions: 9 })];
  assert.deepEqual(Ad.abCompare(rows, AB, '2026-12-04', '2026-12-10').ads.map((a) => a.impressions), [9, 0]);
  const waiting = Ad.abCompare([abRow('111', '2026-11-29', { impressions: 5 })], AB, '', '2026-12-01');
  assert.deepEqual([waiting.start, waiting.days, waiting.weeks.length, waiting.ads[0].impressions, waiting.ads[0].ctr], [null, 0, 0, 0, null]);
  const early = Ad.abCompare([abRow('222', '2026-12-01', { impressions: 3 })], AB, '', '2026-12-02');
  assert.deepEqual([early.start, early.days, early.ads[1].impressions], ['2026-12-02', 0, 0]);
});

check('abCompare: null when neither test ad has any record', () => {
  assert.equal(Ad.abCompare([row({})], AB, '', '2026-12-10'), null);
});

check('dailySeries: one point per day from the first record to yesterday, empty days are zero', () => {
  const rows = [row({ perf_date: '2026-11-27', impressions: 10, clicks: 1, spend: 90 }), row({ perf_date: '2026-11-27', target_region: 'x', impressions: 5 }), row({ perf_date: '2026-11-29', impressions: 7 }), row({ perf_date: '2026-11-30', impressions: 99 })];
  const out = Ad.dailySeries(rows, { from: '2026-11-01', to: '2026-11-30' }, '2026-11-30');
  assert.deepEqual(out.map((d) => [d.date, d.impressions, d.clicks, d.spend]), [['2026-11-27', 15, 1, 90], ['2026-11-28', 0, 0, 0], ['2026-11-29', 7, 0, 0]]);
  assert.deepEqual(Ad.dailySeries([], { from: '2026-11-01', to: '2026-11-30' }, '2026-11-30'), []);
});

const detailRow = (kind, label, perf_date, impressions, clicks = 0, spend = 0) => ({ kind, label, perf_date, impressions, clicks, spend });
const DETAIL = [
  detailRow('keyword', 'a', '2026-11-28', 10, 1, 90), detailRow('keyword', 'a', '2026-11-29', 5, 0, 0),
  detailRow('keyword', 'b', '2026-11-29', 40), detailRow('keyword', 'c', '2026-11-29', 3, 2, 180),
  detailRow('keyword', 'old', '2026-11-01', 99), detailRow('keyword', 'zero', '2026-11-29', 0),
  detailRow('hour', '13', '2026-11-28', 4, 1, 90), detailRow('hour', '13', '2026-11-29', 6), detailRow('hour', '0', '2026-11-29', 2)
];

check('daangnDetailView: sums search words inside the range and sorts three ways', () => {
  const range = { from: '2026-11-23', to: '2026-11-29' };
  const view = Ad.daangnDetailView(DETAIL, range, 'impressions');
  assert.deepEqual(view.keywords.map((k) => [k.label, k.impressions, k.clicks, k.spend]), [['b', 40, 0, 0], ['a', 15, 1, 90], ['c', 3, 2, 180]]);
  assert.equal(view.keywords[1].ctr, 1 / 15);
  assert.deepEqual(Ad.daangnDetailView(DETAIL, range, 'clicks').keywords.map((k) => k.label), ['c', 'a', 'b']);
  assert.deepEqual(Ad.daangnDetailView(DETAIL, range, 'noclick').keywords.map((k) => k.label), ['b']);
});

check('daangnDetailView: always 24 hours, empty ones are zero', () => {
  const view = Ad.daangnDetailView(DETAIL, { from: '2026-11-23', to: '2026-11-29' }, 'impressions');
  assert.equal(view.hours.length, 24);
  assert.deepEqual([view.hours[0], view.hours[13], view.hours[5]].map((h) => [h.hour, h.impressions, h.clicks]), [[0, 2, 0], [13, 10, 1], [5, 0, 0]]);
  assert.equal(view.through, '2026-11-29');
});

check('daangnDetailView: nothing in the range', () => {
  const view = Ad.daangnDetailView(DETAIL, { from: '2026-12-01', to: '2026-12-07' }, 'impressions');
  assert.deepEqual([view.keywords, view.hours, view.through], [[], [], null]);
});

check('naverRange: the last N days including today', () => {
  assert.deepEqual(Ad.naverRange(1, '2026-11-30'), { from: '2026-11-30', to: '2026-11-30' });
  assert.deepEqual(Ad.naverRange(7, '2026-12-01'), { from: '2026-11-25', to: '2026-12-01' });
  assert.deepEqual(Ad.naverRange(30, '2026-11-30'), { from: '2026-11-01', to: '2026-11-30' });
});

const change = (id, change_date, kind, memo = '') => ({ id, change_date, kind, memo });
const LOG_ROWS = [
  abRow('222', '2026-12-01', { impressions: 3 }),
  ...['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].map((date) => abRow('111', date, { impressions: 10, clicks: 1, spend: 90 })),
  abRow('222', '2026-12-06', { impressions: 8 })
];

check('abPeriods: a change day is left out and splits the periods', () => {
  const changes = [change(1, '2026-12-01', 'other', 'start'), change(2, '2026-12-05', 'bid', '90 to 150'), change(3, '2026-12-05', 'photo')];
  const out = Ad.abPeriods(LOG_ROWS, AB, changes, '', '2026-12-09');
  assert.deepEqual(out.map((p) => [p.from, p.to, p.days, p.initial, p.changes.map((c) => c.id)]), [
    ['2026-12-02', '2026-12-04', 3, true, [1]],
    ['2026-12-06', '2026-12-08', 3, false, [2, 3]]
  ]);
  assert.deepEqual(out[0].ads.map((a) => [a.label, a.impressions, a.perDay, a.clicks, a.ctr, a.cpc, a.spend]), [['A', 30, 10, 3, 0.1, 90, 270], ['B', 0, 0, 0, null, null, 0]]);
  assert.deepEqual(out[1].ads.map((a) => [a.impressions, a.perDay]), [[30, 10], [8, 8 / 3]]);
});

check('abPeriods: back-to-back changes share one next period; a just-made change shows a waiting period', () => {
  const together = Ad.abPeriods(LOG_ROWS, AB, [change(1, '2026-12-04', 'bid'), change(2, '2026-12-05', 'photo')], '', '2026-12-09');
  assert.deepEqual(together.map((p) => [p.from, p.to, p.changes.map((c) => c.id)]), [['2026-12-02', '2026-12-03', []], ['2026-12-06', '2026-12-08', [1, 2]]]);
  const waiting = Ad.abPeriods(LOG_ROWS, AB, [change(4, '2026-12-09', 'budget')], '', '2026-12-09');
  assert.deepEqual(waiting.map((p) => [p.from, p.to, p.days, p.changes.map((c) => c.id)]), [['2026-12-02', '2026-12-08', 7, []], ['2026-12-10', null, 0, [4]]]);
  assert.deepEqual(waiting[1].ads.map((a) => [a.impressions, a.perDay]), [[0, null], [0, null]]);
});

check('abPeriods: empty until the comparison has a saved day', () => {
  assert.deepEqual(Ad.abPeriods([abRow('111', '2026-11-29', { impressions: 5 })], AB, [change(1, '2026-12-01', 'other')], '', '2026-12-02'), []);
  assert.deepEqual(Ad.abPeriods([abRow('222', '2026-12-01', { impressions: 3 })], AB, [], '', '2026-12-02'), []);
  assert.deepEqual(Ad.abPeriods([], AB, [], '', '2026-12-02'), []);
});

check('regions: Seoul districts are saveable names but stay out of the experiment region list', () => {
  assert.deepEqual(Ad.EXTRA_REGIONS, ['송파구', '강남구', '성동구', '중랑구', '광진구', '서초구']);
  assert.equal(Ad.REGIONS.length, 7);
  assert.ok(Ad.EXTRA_REGIONS.every((name) => Ad.DB_REGIONS.includes(name) && !Ad.REGIONS.includes(name)));
  assert.ok(Ad.DB_REGIONS.includes('기타'));
});

check('googleDetailView: totals, daily, hours filled, weekdays Mon-Sun, device shares, keywords sorted', () => {
  const detail = {
    rows: [
      { date: '2026-12-02', campaign: 'a', status: 'ENABLED', impressions: 50, clicks: 0, costMicros: 0, conversions: 0 },
      { date: '2026-12-01', campaign: 'a', status: 'ENABLED', impressions: 100, clicks: 5, costMicros: 12000000, conversions: 1.5 },
      { date: '2026-12-01', campaign: 'b', status: 'PAUSED', impressions: 10, clicks: 1, costMicros: 1000000, conversions: 0 }
    ],
    hours: [{ name: '9', impressions: 10, clicks: 1 }, { name: '12', impressions: 30, clicks: 2 }],
    weekdays: [{ name: 'TUESDAY', impressions: 4, clicks: 1 }, { name: 'MONDAY', impressions: 6, clicks: 0 }],
    devices: [{ name: 'DESKTOP', impressions: 10 }, { name: 'MOBILE', impressions: 90 }],
    keywords: [{ name: 'low', match: 'EXACT', impressions: 1, clicks: 0 }, { name: 'high', match: 'BROAD', impressions: 9, clicks: 1, costMicros: 2000000 }],
    searchTerms: [], failed: ['devices']
  };
  const v = Ad.googleDetailView(detail);
  assert.deepEqual([v.totals.impressions, v.totals.clicks, v.totals.costMicros, v.totals.conversions], [160, 6, 13000000, 1.5]);
  assert.equal(v.totals.ctr, 6 / 160);
  assert.equal(v.totals.cpcMicros, 13000000 / 6);
  assert.deepEqual(v.days.map((d) => [d.date, d.impressions]), [['2026-12-01', 110], ['2026-12-02', 50]]);
  assert.deepEqual(v.campaigns.map((c) => c.name), ['a', 'b']);
  assert.deepEqual(v.hours.map((h) => h.hour), [9, 10, 11, 12]);
  assert.equal(v.hours[1].impressions, 0);
  assert.equal(v.summary, Ad.googleDetailView(detail).summary);
  assert.match(v.summary, /12/);
  assert.deepEqual(v.weekdays.map((d) => d.label), ['월', '화', '수', '목', '금', '토', '일']);
  assert.deepEqual([v.weekdays[0].impressions, v.weekdays[1].impressions, v.weekdays[2].impressions], [6, 4, 0]);
  assert.deepEqual(v.devices.map((d) => [d.name, d.share]), [['휴대폰', 0.9], ['컴퓨터', 0.1]]);
  assert.deepEqual(v.keywords.map((k) => [k.label, k.match]), [['high', '확장'], ['low', '일치']]);
  assert.deepEqual(v.failed, ['devices']);
});

check('googleDetailView: empty or missing detail does not throw and shows nothing', () => {
  for (const input of [null, undefined, {}, { rows: [] }]) {
    const v = Ad.googleDetailView(input);
    assert.deepEqual([v.totals.impressions, v.days.length, v.hours.length, v.weekdays.length, v.devices.length, v.keywords.length], [0, 0, 0, 0, 0, 0]);
    assert.equal(v.totals.ctr, null); assert.equal(v.totals.cpcMicros, null); assert.equal(v.summary, '');
  }
  assert.equal(Ad.googleDetailView({ rows: [], hours: [{ name: '99', impressions: 5 }] }).hours.length, 0);
});

const GOOGLE_SETTINGS = ['9196331', '9195713', '9197620', '9197309', '9195692', '9196883', '9214291', '1030732', '1030721', '1030760', '1030723', '1009875', '1030781'].map((id) => ({ id, negative: false }));
check('googleRegionView: 13곳이 실적 0이어도 모두 한글 이름으로 나온다', () => {
  const v = Ad.googleRegionView({ locationSettings: GOOGLE_SETTINGS, regions: GOOGLE_SETTINGS.map((s) => ({ id: s.id, impressions: 0, clicks: 0, costMicros: 0, conversions: 0 })) });
  assert.equal(v.count, 13); assert.equal(v.hasData, false); assert.equal(v.wide, false);
  assert.ok(v.regions.every((r) => r.level === 0 && r.ctr === null && r.cpcMicros === null && r.tile));
  assert.ok(v.names.includes('강동구') && v.names.includes('광주시(경기)') && v.names.includes('양평군'));
});
check('googleRegionView: 노출 순서·농도·클릭률, 모르는 번호, 나라 전체 경고', () => {
  const v = Ad.googleRegionView({ locationSettings: [{ id: '9196331' }, { id: '9195713' }, { id: '777' }, { id: '2410' }, { id: '1', negative: true }], regions: [{ id: '9195713', impressions: 400, clicks: 4, costMicros: 8000000, conversions: 1 }, { id: '9196331', impressions: 100, clicks: 0 }] });
  assert.deepEqual(v.regions.map((r) => r.name), ['송파구', '강동구', '지역 번호 777']);
  assert.equal(v.regions[0].level, 4); assert.equal(v.regions[1].level, 1); assert.equal(v.regions[2].level, 0);
  assert.equal(v.regions[0].ctr, 0.01); assert.equal(v.regions[0].cpcMicros, 2000000); assert.equal(v.regions[2].tile, null);
  assert.equal(v.wide, true); assert.equal(v.hasData, true);
  assert.equal(Ad.googleRegionView(null).count, 0);
  assert.equal(Ad.googleRegionView({ regions: [{ id: '9196331', impressions: 5 }] }).count, 1);
});
check('googleAbView: 묶음 1개는 비교 불가, 2개는 A/B와 목표 진행', () => {
  assert.equal(Ad.googleAbView({ assetGroups: [{ id: '1', name: '1번째', impressions: 150 }] }).comparable, false);
  const v = Ad.googleAbView({ assetGroups: [{ name: '봄', impressions: 150, clicks: 3, costMicros: 6000000, conversions: 1, adStrength: 'GOOD' }, { name: '여름', impressions: 400, clicks: 0 }], assetGroupStatus: [{ name: '여름', adStrength: 'POOR' }] });
  assert.equal(v.comparable, true); assert.equal(Ad.GOOGLE_AB_TARGET, 300);
  assert.deepEqual(v.groups.map((g) => [g.label, g.strength, g.progress, g.done]), [['A', '좋음', 0.5, false], ['B', '낮음', 1, true]]);
  assert.equal(v.groups[0].cpcMicros, 2000000); assert.equal(v.groups[1].ctr, 0); assert.equal(v.groups[1].cpcMicros, null);
  assert.equal(Ad.googleAbView(null).groups.length, 0);
});
check('googleAssetView: 글자와 실적을 합치고 노출 순, 심사 상태를 센다', () => {
  const v = Ad.googleAssetView({
    assetTexts: [{ group: 'G', field: 'HEADLINE', status: 'ENABLED', text: '동물약국' }, { group: 'G', field: 'DESCRIPTION', status: 'ENABLED', text: '가까운 약국' }, { group: 'G', field: 'MARKETING_IMAGE', status: 'PAUSED', text: '' }],
    assets: [{ group: 'G', field: 'DESCRIPTION', status: 'ENABLED', text: '가까운 약국', impressions: 50, clicks: 2, costMicros: 1000000 }],
    assetPolicy: [{ field: 'HEADLINE', approval: 'APPROVED', review: 'REVIEWED', count: 3 }, { field: 'HEADLINE', approval: 'UNKNOWN', review: 'REVIEW_IN_PROGRESS', count: 2 }, { field: 'DESCRIPTION', approval: 'DISAPPROVED', review: 'REVIEWED', count: 1 }]
  });
  assert.deepEqual(v.items.map((i) => [i.fieldName, i.impressions]), [['설명', 50], ['제목', 0], ['가로 이미지', 0]]);
  assert.equal(v.items[0].ctr, 0.04); assert.equal(v.items[2].statusName, '일시중지');
  assert.deepEqual(v.review.map((r) => [r.fieldName, r.approved, r.reviewing, r.rejected]), [['제목', 3, 2, 0], ['설명', 0, 0, 1]]);
  assert.equal(Ad.googleAssetView({}).hasData, false);
});
check('googleNetworkView·conversion·extra·audience·status·terms', () => {
  const nets = Ad.googleNetworkView({ networks: [{ name: 'MAPS', impressions: 30, clicks: 1 }, { name: 'SEARCH', impressions: 70, clicks: 2 }, { name: 'YOUTUBE', impressions: 0 }] });
  assert.deepEqual(nets.map((n) => [n.name, n.share]), [['구글 검색', 0.7], ['구글 지도', 0.3]]);
  const conv = Ad.googleConversionView({ conversionActions: [{ name: 'Local actions - Directions', status: 'ENABLED' }, { name: '옛 목표', status: 'REMOVED' }], conversionsByAction: [] });
  assert.deepEqual(conv.items.map((i) => [i.name, i.conversions]), [['구글 자체 경로 요청', null]]); assert.equal(conv.onlyOne, true);
  const extra = Ad.googleExtraView({ extraMetrics: { interactions: 5, phoneCalls: 2 } }, { impressions: 100, clicks: 4, costMicros: 8000000, conversions: 2 });
  assert.deepEqual([extra.interactionRate, extra.cpcMicros, extra.costPerConversionMicros, extra.phoneCalls], [0.05, 2000000, 4000000, 2]);
  const none = Ad.googleExtraView({}, { impressions: 0, clicks: 0, costMicros: 0, conversions: 0 });
  assert.deepEqual([none.interactionRate, none.cpcMicros, none.costPerConversionMicros, none.phoneCalls], [null, null, null, null]);
  assert.deepEqual(Ad.googleAudienceView({ ageRanges: [{ name: 'AGE_RANGE_25_34', impressions: 0 }] }), { ages: [], genders: [] });
  assert.equal(Ad.googleAudienceView({ genders: [{ name: 'FEMALE', impressions: 8, clicks: 1 }] }).genders[0].name, '여성');
  const st = Ad.googleStatusView({ campaignStatus: [{ name: 'C', status: 'ENABLED', primaryStatus: 'PENDING', bidding: 'MAXIMIZE_CONVERSIONS', budgetMicros: 1000000000, channel: 'PERFORMANCE_MAX' }], assetGroupStatus: [{ adStrength: 'EXCELLENT' }], locationSettings: [{ id: '2410' }], conversionActions: [{ name: '길찾기', status: 'ENABLED' }], searchThemes: ['동물약국', ''] });
  assert.deepEqual([st.adState.label, st.strength, st.bidding, st.budgetMicros, st.wideArea, st.conversions, st.isAuto, st.themes], ['심사 중', '훌륭함', '전환수 최대화', 1000000000, true, ['길찾기 (소개 페이지 지도 보기 클릭)'], true, ['동물약국']]);
  assert.equal(Ad.googleStatusView(null).adState, null);
  const terms = [{ label: 'a', impressions: 10, clicks: 0 }, { label: 'b', impressions: 5, clicks: 2 }, { label: 'c', impressions: 20, clicks: 1 }];
  assert.deepEqual(Ad.googleTermsView(terms, 'clicks').map((t) => t.label), ['b', 'c', 'a']);
  assert.deepEqual(Ad.googleTermsView(terms, 'impressions').map((t) => t.label), ['c', 'a', 'b']);
  assert.deepEqual(Ad.googleTermsView(terms, 'noclick').map((t) => t.label), ['a']);
});
check('googleDetailView: 두 검색어 보고서가 겹칠 수 있어 한 곳만 쓴다', () => {
  const v = Ad.googleDetailView({ rows: [], searchTerms: [{ name: '약', impressions: 2, clicks: 1 }], campaignSearchTerms: [{ name: '약', impressions: 3, clicks: 0 }, { name: '강아지', impressions: 1 }] });
  assert.deepEqual(v.searchTerms.map((t) => [t.label, t.impressions, t.clicks]), [['약', 2, 1]]);
  const fallback = Ad.googleDetailView({ rows: [], searchTerms: [], campaignSearchTerms: [{ name: '강아지', impressions: 1 }] });
  assert.deepEqual(fallback.searchTerms.map((t) => [t.label, t.impressions]), [['강아지', 1]]);
});

check('googleCampaignView: 실적 없는 새 캠페인도 줄이 남고, 상태·종류가 붙는다', () => {
  const detail = {
    campaignStatus: [{ name: 'Campaign #1', status: 'ENABLED', primaryStatus: 'LEARNING', channel: 'PERFORMANCE_MAX', bidding: 'MAXIMIZE_CONVERSIONS', budgetMicros: 1000000000 }, { name: '검색 테스트', status: 'ENABLED', primaryStatus: 'PENDING', channel: 'SEARCH', bidding: 'MAXIMIZE_CONVERSIONS', budgetMicros: 1000000000 }, { name: '옛 캠페인', status: 'REMOVED', channel: 'SEARCH' }],
    rows: [{ date: '2026-12-09', campaign: 'Campaign #1', impressions: 300, clicks: 12, costMicros: 1200000000, conversions: 1 }, { date: '2026-12-10', campaign: 'Campaign #1', impressions: 100, clicks: 6, costMicros: 600000000, conversions: 0 }]
  };
  const v = Ad.googleCampaignView(detail);
  assert.equal(v.comparable, true);
  assert.deepEqual(v.campaigns.map((c) => [c.name, c.type, c.state.label, c.started]), [['Campaign #1', '자동 최적화(PMax)', '광고 중(맞추는 중)', true], ['검색 테스트', '검색 광고', '심사 중', false]]);
  assert.deepEqual([v.campaigns[0].impressions, v.campaigns[0].clicks, v.campaigns[0].costMicros, v.campaigns[0].conversions], [400, 18, 1800000000, 1]);
  assert.equal(v.campaigns[0].ctr, 18 / 400);
  assert.deepEqual([v.campaigns[1].impressions, v.campaigns[1].ctr, v.campaigns[1].cpcMicros], [0, null, null]);
  assert.equal(Ad.googleCampaignView({ campaignStatus: [detail.campaignStatus[0]], rows: detail.rows }).comparable, false);
  assert.deepEqual(Ad.googleCampaignView({}).campaigns, []);
  assert.equal(Ad.googleStatusView(detail).campaigns.length, 2);
});

check('googleAssetCompareView: 종류별로 묶고 평균 대비로만 평가하며, 적은 노출·업체 이름·글자 없는 소재는 비교하지 않는다', () => {
  const t = (field, text) => ({ group: 'g', field, text, status: 'ENABLED' });
  const s = (field, text, impressions, clicks) => ({ group: 'g', field, text, impressions, clicks, costMicros: 0 });
  const detail = {
    assetTexts: [t('HEADLINE', 'A'), t('HEADLINE', 'B'), t('HEADLINE', 'C'), t('BUSINESS_NAME', '병원'), t('DESCRIPTION', 'D1'), t('MARKETING_IMAGE', '')],
    assets: [s('HEADLINE', 'A', 200, 14), s('HEADLINE', 'B', 100, 2), s('HEADLINE', 'C', 20, 1), s('BUSINESS_NAME', '병원', 300, 18), s('DESCRIPTION', 'D1', 100, 5), s('MARKETING_IMAGE', '', 50, 4)]
  };
  const v = Ad.googleAssetCompareView(detail);
  assert.deepEqual(v.groups.map((g) => [g.field, g.comparable]), [['HEADLINE', true], ['DESCRIPTION', false], ['BUSINESS_NAME', false]]);
  const head = v.groups[0];
  assert.deepEqual([head.impressions, head.clicks], [320, 17]);
  assert.deepEqual(head.items.map((i) => [i.text, i.verdict]), [['A', 'high'], ['B', 'low'], ['C', 'few']]);
  assert.equal(head.items[0].share, 200 / 320);
  assert.equal(v.groups[1].items[0].verdict, '');
  assert.equal(v.groups[2].items[0].verdict, '');
  assert.equal(v.minImpressions, 50);
  assert.deepEqual(Ad.googleAssetCompareView({}).groups, []);
});

// ---------- 구글 핵심 발견 ----------
const gm = (impressions, clicks = 0, costMicros = 0, conversions = 0) => ({ impressions, clicks, costMicros, conversions });
const gRows = (n, per) => Array.from({ length: n }, (_, i) => ({ date: `2026-12-0${i + 1}`, campaign: 'C1', status: 'ENABLED', ...per }));
const gBase = (o = {}) => ({ currencyCode: 'KRW', rows: gRows(4, gm(300, 45, 150000000, 2)), hours: [], devices: [], networks: [], searchTerms: [], campaignStatus: [{ name: 'C1', status: 'ENABLED', primaryStatus: 'ELIGIBLE', budgetMicros: 1000000000, channel: 'SEARCH' }], ...o });
const ids = (v) => v.items.map((i) => i.id);
check('googleInsights: 데이터가 없으면 경고도 발견도 없다', () => {
  assert.deepEqual(Ad.googleInsights(null), { caution: '', items: [], lowSample: false });
  assert.deepEqual(Ad.googleInsights({ rows: [] }).items, []);
  assert.equal(Ad.googleInsights({ rows: [] }).caution, '');
});
check('googleInsights: 표본이 적으면(클릭<100 또는 전환<5) 경고 한 줄이 나오고, 충분하면 없다', () => {
  const small = Ad.googleInsights(gBase({ rows: gRows(2, gm(100, 3, 1000000, 0)) }));
  assert.match(small.caution, /표본이 적어요.*클릭 6회/);
  assert.equal(small.lowSample, true);
  assert.equal(Ad.googleInsights(gBase({ rows: gRows(4, gm(300, 20, 1, 1)) })).lowSample, true, '클릭 80·전환 4');
  assert.equal(Ad.googleInsights(gBase()).caution, '', '클릭 180·전환 8');
  assert.equal(Ad.GOOGLE_LOW_CLICKS, 100); assert.equal(Ad.GOOGLE_LOW_CONVERSIONS, 5);
});
check('googleInsights: 전환 없음/있음, 전화 0건, 건당 광고비', () => {
  const none = Ad.googleInsights(gBase({ rows: gRows(2, gm(100, 20, 10000000, 0)) }));
  const c0 = none.items.find((i) => i.id === 'conversion');
  assert.equal(c0.tone, 'check'); assert.match(c0.title, /클릭 40회.*0건/);
  const ok = Ad.googleInsights(gBase({ conversionsByAction: [{ name: '길찾기', conversions: 8 }], conversionActions: [{ name: '길찾기', status: 'ENABLED' }], extraMetrics: { phoneCalls: 0, interactions: 5 } }));
  const c1 = ok.items.find((i) => i.id === 'conversion');
  assert.equal(c1.tone, 'good'); assert.match(c1.title, /전화 통화는 0건.*길찾기 8건/);
  assert.match(c1.evidence, /4\.4%.*75원/); // 8/180클릭, 광고비 600원/8건
  assert.equal(Ad.googleInsights(gBase({ rows: gRows(1, gm(50, 0, 0, 0)) })).items.find((i) => i.id === 'conversion'), undefined, '클릭 0이면 전환 발견 없음');
});
check('googleInsights: 클릭이 나온 곳 — 표본(10회 미만)이면 생략, 검색·지도는 참고, 그 밖은 확인 필요', () => {
  assert.equal(ids(Ad.googleInsights(gBase({ networks: [{ name: 'SEARCH', ...gm(100, 9) }] }))).includes('network'), false);
  const yt = Ad.googleInsights(gBase({ networks: [{ name: 'YOUTUBE', ...gm(700, 110, 400000000) }, { name: 'SEARCH', ...gm(400, 50) }, { name: 'MAPS', ...gm(100, 20) }] })).items.find((i) => i.id === 'network');
  assert.match(yt.title, /클릭의 61%가 유튜브에서 나왔어요/); assert.equal(yt.tone, 'check');
  const se = Ad.googleInsights(gBase({ networks: [{ name: 'SEARCH', ...gm(400, 50) }, { name: 'MAPS', ...gm(100, 20) }] })).items.find((i) => i.id === 'network');
  assert.match(se.title, /71%가 구글 검색/); assert.equal(se.tone, 'info');
  const split = Ad.googleInsights(gBase({ networks: [{ name: 'SEARCH', ...gm(1, 40) }, { name: 'MAPS', ...gm(1, 35) }, { name: 'YOUTUBE', ...gm(1, 25) }] })).items.find((i) => i.id === 'network');
  assert.match(split.title, /여러 곳에 나뉘어/);
});
check('googleInsights: 노출 전 캠페인과 예산 대비', () => {
  const two = Ad.googleInsights(gBase({ campaignStatus: [{ name: 'C1', status: 'ENABLED', primaryStatus: 'ELIGIBLE', budgetMicros: 1000000000, channel: 'SEARCH' }, { name: '새 캠페인', status: 'ENABLED', primaryStatus: 'PENDING', budgetMicros: 1000000000, channel: 'PERFORMANCE_MAX' }] }));
  const idle = two.items.find((i) => i.id === 'idle'); assert.match(idle.title, /"새 캠페인".*아직 광고가 나가지 않았어요/); assert.match(idle.evidence, /심사 중/);
  assert.match(two.items.find((i) => i.id === 'budget').title, /하루 예산 1,000원 중/);
  const low = Ad.googleInsights(gBase()).items.find((i) => i.id === 'budget'); // 하루 150,000,000micros=150원 / 1,000원
  assert.equal(low.tone, 'check'); assert.match(low.title, /하루 예산 1,000원 중 하루 평균 150원\(15%\)/);
  const high = Ad.googleInsights(gBase({ rows: gRows(4, gm(300, 45, 950000000, 2)) })).items.find((i) => i.id === 'budget');
  assert.equal(high.tone, 'info'); assert.match(high.title, /95%/);
  assert.equal(ids(Ad.googleInsights(gBase({ rows: gRows(2, gm(300, 45, 150000000, 2)) }))).includes('budget'), false, '2일치로는 예산 대비를 보지 않는다');
  assert.equal(ids(Ad.googleInsights(gBase({ rows: gRows(4, gm(300, 45, 600000000, 2)) }))).includes('budget'), false, '50~90%는 말하지 않는다');
});
check('googleInsights: 검색어 설명력', () => {
  const low = Ad.googleInsights(gBase({ searchTerms: [{ name: '강아지 약', ...gm(100, 3) }] })).items.find((i) => i.id === 'terms');
  assert.match(low.title, /8%뿐이에요.*클릭 이유를 알 수 없어요/); assert.match(low.evidence, /1,200회 중.*100회/);
  const mid = Ad.googleInsights(gBase({ searchTerms: [{ name: '강아지 약', ...gm(1000, 30) }] })).items.find((i) => i.id === 'terms');
  assert.match(mid.title, /83%/); assert.match(mid.evidence, /"강아지 약"\(30회\)/);
  assert.equal(ids(Ad.googleInsights({ ...gBase(), searchTerms: undefined })).includes('terms'), false, '검색어 목록을 못 받으면 말하지 않는다');
  assert.equal(ids(Ad.googleInsights(gBase({ rows: gRows(1, gm(90, 40, 1, 1)) }))).includes('terms'), false, '노출 100회 미만');
});
check('googleInsights: 기기·시간대는 표본이 적으면 단정하지 않는다', () => {
  assert.equal(ids(Ad.googleInsights(gBase({ devices: [{ name: 'MOBILE', ...gm(100, 15) }, { name: 'DESKTOP', ...gm(10, 2) }], hours: [{ name: '20', ...gm(100, 15) }, { name: '9', ...gm(10, 3) }] }))).some((i) => ['device', 'hour'].includes(i)), false);
  const v = Ad.googleInsights(gBase({ devices: [{ name: 'MOBILE', ...gm(1000, 150) }, { name: 'DESKTOP', ...gm(200, 30) }], hours: [{ name: '20', ...gm(900, 120) }, { name: '9', ...gm(100, 20) }, { name: '21', ...gm(200, 40) }] }));
  assert.match(v.items.find((i) => i.id === 'device').title, /83%가 휴대폰/);
  assert.match(v.items.find((i) => i.id === 'hour').title, /저녁 8시대.*67%/);
  const flat = Ad.googleInsights(gBase({ hours: Array.from({ length: 10 }, (_, h) => ({ name: String(h), ...gm(10, 5) })), devices: [{ name: 'MOBILE', ...gm(10, 10) }, { name: 'DESKTOP', ...gm(10, 10) }] }));
  assert.equal(ids(flat).some((i) => ['device', 'hour'].includes(i)), false, '고르게 퍼지면 쏠림 아님');
});
check('googleInsights: 문구 비교는 같은 종류끼리·노출이 모자라면 보류, 승패를 단정하지 않는다', () => {
  const tx = (text) => ({ group: 'g', field: 'HEADLINE', text, status: 'ENABLED' });
  const st = (text, i, c) => ({ group: 'g', field: 'HEADLINE', text, status: 'ENABLED', ...gm(i, c) });
  const v = Ad.googleInsights(gBase({ assetTexts: [tx('굽은다리역 동물병원'), tx('구민동물병원'), tx('새 제목')], assets: [st('굽은다리역 동물병원', 244, 14), st('구민동물병원', 100, 2), st('새 제목', 10, 0)] }));
  const a = v.items.find((i) => i.id === 'assets');
  assert.match(a.title, /제목 "굽은다리역 동물병원"의 클릭률은 .*평균보다 높게 나왔어요/); assert.match(a.evidence, /"구민동물병원".*낮게/); assert.match(a.action, /참고용/);
  assert.doesNotMatch(JSON.stringify(a), /더 좋|이겼|승리/);
  const few = Ad.googleInsights(gBase({ assetTexts: [tx('가'), tx('나')], assets: [st('가', 10, 1), st('나', 20, 0)] })).items.find((i) => i.id === 'assets');
  assert.match(few.title, /아직 판단하기 일러요/);
  assert.equal(ids(Ad.googleInsights(gBase({ assetTexts: [tx('하나')], assets: [st('하나', 500, 20)] }))).includes('assets'), false, '비교할 문구가 하나뿐');
});
check('googleInsights: 최대 5개, 중요도 순(확인 필요가 앞), 모든 카드에 결론·근거·조치·표시', () => {
  const big = gBase({ networks: [{ name: 'YOUTUBE', ...gm(700, 110, 400000000) }, { name: 'SEARCH', ...gm(400, 50) }], devices: [{ name: 'MOBILE', ...gm(1000, 150) }, { name: 'DESKTOP', ...gm(200, 30) }], hours: [{ name: '20', ...gm(900, 120) }, { name: '9', ...gm(100, 20) }], searchTerms: [{ name: 'a', ...gm(1000, 30) }], campaignStatus: [{ name: 'C1', status: 'ENABLED', primaryStatus: 'ELIGIBLE', budgetMicros: 1000000000 }, { name: 'N', status: 'ENABLED', primaryStatus: 'PENDING', budgetMicros: 1000000000 }] });
  const v = Ad.googleInsights(big);
  assert.ok(v.items.length <= 5 && v.items.length >= 4);
  for (let i = 1; i < v.items.length; i++) assert.ok(v.items[i - 1].priority >= v.items[i].priority);
  v.items.forEach((x) => { assert.ok(x.title && x.evidence && x.action); assert.ok(['좋은 소식', '확인 필요', '참고'].includes(x.toneLabel)); });
});
check('googleSectionSummaries: 묶음마다 한 줄 요약, 값이 없으면 기록 없음', () => {
  const s = Ad.googleSectionSummaries(gBase({ networks: [{ name: 'MAPS', ...gm(100, 20) }, { name: 'SEARCH', ...gm(400, 60) }], searchTerms: [{ name: 'a', ...gm(10, 1) }, { name: 'b', ...gm(10, 0) }], conversionsByAction: [{ name: '길찾기', conversions: 8 }] }));
  assert.match(s.where, /클릭 80회 중 75%가 구글 검색/); assert.match(s.words, /검색어 2개 중 클릭이 난 말은 1개/);
  assert.match(s.conversion, /목표 달성 8건, 한 건당 광고비 75원/); assert.match(s.campaign, /캠페인 1개, 광고비 합계 600원/);
  const e = Ad.googleSectionSummaries(null);
  assert.equal(e.where, '아직 기록이 없어요.'); assert.equal(e.conversion, '아직 기록이 없어요.');
});

check('googleNetworkConversionView: 곳별 전환 수와 종류, 서버가 안 준 경우는 known=false', () => {
  const nets = [{ name: 'YOUTUBE', ...gm(1336, 54, 5376000000, 2) }, { name: 'SEARCH', ...gm(40, 1, 63000000, 0) }, { name: 'MAPS', ...gm(64, 1, 52000000, 0) }];
  const v = Ad.googleNetworkConversionView({ networks: nets, networkConversions: [{ network: 'YOUTUBE', name: '길찾기', conversions: 2, allConversions: 2 }] });
  assert.equal(v.known, true);
  assert.deepEqual(v.items.map((i) => [i.key, i.clicks, i.conversions]), [['YOUTUBE', 54, 2], ['SEARCH', 1, 0], ['MAPS', 1, 0]]);
  const yt = v.items[0];
  assert.equal(yt.rate, 2 / 54);
  assert.equal(yt.perConvMicros, 5376000000 / 2);
  assert.deepEqual(yt.actions, [{ name: '길찾기', conversions: 2 }]);
  assert.deepEqual([v.totalConversions, v.totalClicks], [2, 56]);
  // 전환 수 칸이 없는 옛 서버 응답이면 0건으로 오해하지 않는다
  assert.equal(Ad.googleNetworkConversionView({ networks: [{ name: 'YOUTUBE', impressions: 10, clicks: 3 }] }).known, false);
  assert.equal(Ad.googleNetworkConversionView({ networks: nets, failed: ['networks'] }).known, false);
  assert.equal(Ad.googleNetworkConversionView({}).known, false);
  // 곳별 전환 종류 조회만 실패하면 종류 없이 건수만 보인다
  assert.deepEqual(Ad.googleNetworkConversionView({ networks: nets, networkConversions: [], failed: ['networkConversions'] }).items[0].actions, []);
});
check('googleInsights: 목표 달성이 나온 곳 — 전부 한 곳이면 그렇게 말하고, 건수가 적으면 우연 경고, 전환 정보가 없으면 만들지 않는다', () => {
  const nets = (yt, se) => [{ name: 'YOUTUBE', ...gm(700, 110, 400000000, yt) }, { name: 'SEARCH', ...gm(400, 50, 0, se) }];
  const one = Ad.googleInsights(gBase({ networks: nets(2, 0), networkConversions: [{ network: 'YOUTUBE', name: '길찾기', conversions: 2, allConversions: 2 }] })).items.find((i) => i.id === 'netconv');
  assert.match(one.title, /목표 달성 \d+건은 모두 유튜브에서 나왔어요/);
  assert.match(one.evidence, /유튜브 클릭 110회 중 2건\(길찾기 2건\), 클릭 대비 1.8%/);
  assert.match(one.action, /건수가 적어요/); assert.equal(one.tone, 'info');
  const two = Ad.googleInsights(gBase({ networks: nets(6, 3) })).items.find((i) => i.id === 'netconv');
  assert.match(two.title, /유튜브 6건, 구글 검색 3건/); assert.match(two.action, /계속 나가는지/);
  assert.equal(ids(Ad.googleInsights(gBase({ networks: nets(0, 0) }))).includes('netconv'), false);
  assert.equal(ids(Ad.googleInsights(gBase({ networks: [{ name: 'YOUTUBE', impressions: 700, clicks: 110, costMicros: 1 }] }))).includes('netconv'), false);
  // 최대 5개 제한과 중요도 순서(목표 달성 → 나온 곳 → 클릭 출처)
  const order = ids(Ad.googleInsights(gBase({ networks: nets(2, 0) })));
  assert.ok(order.indexOf('conversion') < order.indexOf('netconv') || !order.includes('conversion'));
  if (order.includes('network')) assert.ok(order.indexOf('netconv') < order.indexOf('network'));
});
check('googleSectionSummaries: 클릭 출처 줄에 목표 달성이 난 곳이 붙는다', () => {
  const s = Ad.googleSectionSummaries(gBase({ networks: [{ name: 'YOUTUBE', ...gm(700, 110, 0, 2) }, { name: 'SEARCH', ...gm(400, 50, 0, 0) }] }));
  assert.match(s.where, /69%가 유튜브에서 나왔어요\. 목표 달성 \d+건은 모두 유튜브에서 나왔어요\./);
  assert.doesNotMatch(Ad.googleSectionSummaries(gBase({ networks: [{ name: 'YOUTUBE', ...gm(700, 110, 0, 0) }] })).where, /목표 달성/);
});

check('googleSectionSummaries: 노출 전 새 캠페인도 캠페인 수에 센다', () => {
  const rows = gRows(2, gm(100, 5, 500000000, 0)).map((r) => ({ ...r, campaign: 'C1' }));
  const s = Ad.googleSectionSummaries(gBase({ rows, campaignStatus: [{ name: 'C1', status: 'ENABLED', primaryStatus: 'LEARNING', channel: 'PERFORMANCE_MAX', budgetMicros: 1000000000 }, { name: '검색 테스트', status: 'ENABLED', primaryStatus: 'PENDING', channel: 'SEARCH', budgetMicros: 1000000000 }] }));
  assert.match(s.campaign, /^캠페인 2개, 광고비 합계/);
});

check('googleAbTestView: 대기→진행→판단 가능, 새 안 첫 노출일부터 같은 날짜 범위로 비교, 승패를 단정하지 않는다', () => {
  const compare = (detail, today = '2026-12-25') => Ad.googleAbTestView(detail, today);
  const st = [{ name: 'A캠페인', status: 'ENABLED', primaryStatus: 'LEARNING', channel: 'PERFORMANCE_MAX', budgetMicros: 1000000000 }, { name: 'B검색', status: 'ENABLED', primaryStatus: 'LEARNING', channel: 'SEARCH', budgetMicros: 1000000000 }];
  const row = (date, campaign, imp, clk, cost, conv) => ({ date, campaign, impressions: imp, clicks: clk, costMicros: cost, conversions: conv });
  // 대기: B안 노출 없음
  const waiting = compare({ campaignStatus: st, rows: [row('2026-12-09', 'A캠페인', 100, 5, 500000000, 1), row('2026-12-10', 'A캠페인', 100, 5, 500000000, 0)] });
  assert.deepEqual([waiting.ready, waiting.status, waiting.start, waiting.b.started], [true, 'waiting', null, false]);
  assert.match(waiting.message, /B안\(검색 광고\)은 아직 광고가 나가지 않았어요/);
  assert.deepEqual([waiting.a.impressions, waiting.a.clicks], [200, 10]);
  assert.deepEqual([waiting.a.label, waiting.b.label], ['A', 'B']);
  // 진행: B가 12/10에 처음 노출 → A도 12/10 이후만 센다(같은 날짜 범위)
  const running = compare({ campaignStatus: st, rows: [row('2026-12-09', 'A캠페인', 100, 5, 500000000, 1), row('2026-12-10', 'A캠페인', 100, 4, 400000000, 0), row('2026-12-10', 'B검색', 20, 2, 100000000, 1)] }, '2026-12-11');
  assert.deepEqual([running.status, running.start, running.days, running.reviewDate], ['running', '2026-12-10', 1, '2026-12-24']);
  assert.deepEqual([running.a.impressions, running.a.clicks, running.b.impressions, running.b.clicks], [100, 4, 20, 2], 'A안도 B안 첫 노출일 이후만');
  assert.equal(running.b.perConvMicros, 100000000);
  assert.match(running.message, /비교 1일째예요\(12\/10부터\)[\s\S]*A안 4회, B안 2회[\s\S]*12\/24/);
  // 판단 가능: 14일 이상 + 두 안 모두 클릭 30회 이상
  const days = Array.from({ length: 15 }, (_, i) => `2026-12-${String(10 + i).padStart(2, '0')}`);
  const rows = days.flatMap((d) => [row(d, 'A캠페인', 100, 3, 100000000, 1), row(d, 'B검색', 50, 3, 50000000, 1)]);
  const full = compare({ campaignStatus: st, rows });
  assert.equal(full.completeDays, 15);
  const missing = compare({ campaignStatus: st, rows: rows.filter((_, i) => i !== 4) });
  assert.deepEqual([missing.status, missing.completeDays, missing.missingDays], ['running', 14, 1]);
  const partial = compare({ campaignStatus: st, rows }, '2026-12-23');
  assert.deepEqual([partial.status, partial.completeDays, partial.a.clicks], ['running', 13, 39]);
  assert.equal(compare({ campaignStatus: st, rows: rows.map((r) => ({ ...r, conversions: 0 })) }).status, 'running');
  assert.equal(compare({ campaignStatus: st, rows, truncated: true }).status, 'running');
  assert.equal(compare({ campaignStatus: st, rows: [...rows, rows[0]] }).status, 'running');
  const ids = st.map((c, i) => ({ ...c, campaignId: String(i + 1) }));
  const renamed = rows.map((r, i) => ({ ...r, campaignId: String(i % 2 + 1), campaign: '이전 이름' }));
  assert.equal(compare({ campaignStatus: ids, rows: renamed }).status, 'ready');
  assert.equal(compare({ campaignStatus: [...st, st[1]], rows }).ready, false);
  assert.equal(full.status, 'ready'); assert.match(full.message, /판단할 수 있는 기간/);
  assert.doesNotMatch(full.message, /이겼|더 좋/);
  // 기간이 충분해도 한쪽 클릭이 모자라면 계속 진행 중
  const fewClicks = compare({ campaignStatus: st, rows: days.flatMap((d, i) => [row(d, 'A캠페인', 100, 3, 1, 0), row(d, 'B검색', 50, i === 0 ? 5 : 0, 1, 0)]) });
  assert.equal(fewClicks.status, 'running');
  // 캠페인이 하나뿐이면 만들지 않는다
  assert.equal(compare({ campaignStatus: [st[0]], rows: [] }).ready, false);
  assert.equal(compare({}).ready, false);
  // PMax·검색 쌍이 아니면 비교하지 않는다
  const other = compare({ campaignStatus: [{ name: 'X', status: 'ENABLED', channel: 'SEARCH' }, { name: 'Y', status: 'ENABLED', channel: 'SEARCH' }], rows: [] });
  assert.equal(other.ready, false);
});

console.log(`ad-core: ${count}개 통과`);
