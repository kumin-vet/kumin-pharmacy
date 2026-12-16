// ad-kakao-core.js 단위 시험(카카오 광고 계산·핵심 발견). 실행: node tests/ad-kakao-core.test.cjs
const assert = require('node:assert/strict');
const K = require('../ad-kakao-core.js');

let count = 0;
function check(name, fn) {
  try { fn(); count += 1; } catch (error) { console.error(`FAIL: ${name}\n${error.message}`); process.exitCode = 1; }
}
const d = (perf_date, users, impressions, clicks, reactions, extra = {}) => ({ perf_date, users, impressions, clicks, reactions, cost_won: impressions * 0.5, cost_source: 'estimated', ...extra });

check('데이터가 없으면 빈 상태이고 카드를 만들지 않는다', () => {
  const v = K.kakaoView({}, { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(v.hasData, false);
  assert.equal(v.totals.impressions, 0);
  const ins = K.kakaoInsights(v);
  assert.deepEqual([ins.status, ins.items.length], ['empty', 0]);
  assert.equal(K.kakaoView(undefined, null).hasData, false);
});

check('기간 안의 날짜만 합친다. 클릭률·반응률·비용 계산', () => {
  const data = { daily: [d('2026-12-11', 800, 2000, 20, 4), d('2026-12-12', 700, 1800, 18, 2), d('2026-12-20', 1, 9999, 99, 9)] };
  const v = K.kakaoView(data, { from: '2026-12-11', to: '2026-12-12' });
  assert.deepEqual([v.dayCount, v.totals.impressions, v.totals.clicks, v.totals.reactions], [2, 3800, 38, 6]);
  assert.equal(v.totals.cost, 1900);
  assert.ok(Math.abs(v.totals.ctr - 38 / 3800) < 1e-9);
  assert.ok(Math.abs(v.totals.reactionRate - 6 / 38) < 1e-9);
  assert.ok(Math.abs(v.totals.costPerReaction - 1900 / 6) < 1e-9);
  assert.equal(v.lastDate, '2026-12-12');
  assert.equal(v.allEstimated, true);
});

check('손님 수는 더하지 않고 하루 평균만 낸다. 값이 없는 날은 평균에서 뺀다', () => {
  const v = K.kakaoView({ daily: [d('2026-12-11', 800, 100, 1, 0), d('2026-12-12', 600, 100, 1, 0), d('2026-12-13', null, 100, 1, 0)] }, null);
  assert.equal(v.totals.usersPerDay, 700);
  assert.equal(v.totals.users, undefined);
});

check('화면에서 읽은 광고비는 그대로 쓰고 예상 표시를 끈다', () => {
  const v = K.kakaoView({ daily: [d('2026-12-11', 1, 1000, 1, 0, { cost_won: 480, cost_source: 'screen' })] }, null);
  assert.equal(v.totals.cost, 480);
  assert.equal(v.allEstimated, false);
});

check('0으로 나누지 않는다', () => {
  const v = K.kakaoView({ daily: [d('2026-12-11', 0, 0, 0, 0)] }, null);
  assert.deepEqual([v.totals.ctr, v.totals.reactionRate, v.totals.costPerClick, v.totals.costPerReaction], [null, null, null, null]);
});

check('지면·동네는 노출 순, 비중 합 1. 손님 수가 없으면 null', () => {
  const data = {
    daily: [d('2026-12-11', 1, 1000, 10, 1)],
    place: [{ perf_date: '2026-12-11', place: '카카오톡', impressions: 300 }, { perf_date: '2026-12-11', place: '카카오맵', impressions: 700 }],
    area: [{ perf_date: '2026-12-11', area: '천호제1동', impressions: 600, users: 200 }, { perf_date: '2026-12-11', area: '명일제1동', impressions: 200, users: null }]
  };
  const v = K.kakaoView(data, null);
  assert.deepEqual(v.places.map((p) => p.name), ['카카오맵', '카카오톡']);
  assert.ok(Math.abs(v.places[0].share - 0.7) < 1e-9);
  assert.deepEqual([v.areas[0].users, v.areas[1].users], [200, null]);
});

check('성·연령은 그날 클릭 수를 곱한 어림 클릭으로 합치고 라벨은 쉬운 말', () => {
  const data = {
    daily: [d('2026-12-11', 1, 1000, 100, 0), d('2026-12-12', 1, 1000, 50, 0)],
    age: [
      { perf_date: '2026-12-11', gender: '여성', age_group: '50대', click_share_pct: 60 },
      { perf_date: '2026-12-11', gender: '알 수 없음', age_group: '알 수 없음', click_share_pct: 40 },
      { perf_date: '2026-12-12', gender: '여성', age_group: '50대', click_share_pct: 20 }
    ]
  };
  const v = K.kakaoView(data, null);
  assert.equal(v.ages[0].label, '50대 여성');
  assert.equal(Math.round(v.ages[0].clicks), 70);
  assert.equal(v.ages[1].label, '알 수 없음');
  // 비중은 전체 클릭(150) 기준: 70/150, 부풀리지 않는다
  assert.ok(Math.abs(v.ages[0].share - 70 / 150) < 1e-9);
});

check('반응 종류는 환산 건수 합산, 많은 순', () => {
  const v = K.kakaoView({ daily: [d('2026-12-11', 1, 1, 1, 1)], reaction: [{ perf_date: '2026-12-11', kind: '길찾기', share_pct: 60, count_est: 3 }, { perf_date: '2026-12-11', kind: '전화하기', share_pct: 40, count_est: 2 }] }, null);
  assert.deepEqual(v.reactionKinds.map((x) => [x.name, x.count]), [['길찾기', 3], ['전화하기', 2]]);
});

check('인사이트: 표본이 적으면 주의 문구, 좋은 소식을 참고로 낮춘다', () => {
  const v = K.kakaoView({ daily: [d('2026-12-11', 400, 2000, 20, 3)] }, null);
  const ins = K.kakaoInsights(v);
  assert.match(ins.caution, /데이터가 적어요/);
  assert.equal(ins.lowSample, true);
  const r = ins.items.find((x) => x.id === 'reaction');
  assert.ok(r); assert.equal(r.tone, 'info');
  assert.match(r.evidence, /건수가 적어 우연일 수 있어요/);
  assert.doesNotMatch(JSON.stringify(ins), /쿠폰|할인|이벤트/);
});

check('인사이트: 클릭 30회 이상인데 반응 0이면 확인 필요가 맨 위', () => {
  const days = ['11', '12', '13'].map((x) => d(`2026-12-${x}`, 300, 1500, 12, 0));
  const ins = K.kakaoInsights(K.kakaoView({ daily: days }, null));
  assert.equal(ins.items[0].id, 'reaction0');
  assert.equal(ins.items[0].tone, 'check');
  assert.match(ins.items[0].title, /0건/);
});

check('인사이트: 클릭 충분하면 좋은 소식 유지, 반응 종류 쏠림, 예산 소진, 동네 쏠림', () => {
  const days = ['11', '12', '13', '14'].map((x) => d(`2026-12-${x}`, 500, 2000, 30, 5));
  const data = {
    daily: days,
    reaction: [{ perf_date: '2026-12-11', kind: '길찾기', share_pct: 70, count_est: 14 }, { perf_date: '2026-12-11', kind: '공유하기', share_pct: 30, count_est: 6 }],
    area: days.flatMap((x) => [{ perf_date: x.perf_date, area: '천호제1동', impressions: 1500, users: 300 }, { perf_date: x.perf_date, area: '명일제1동', impressions: 500, users: 100 }])
  };
  const ins = K.kakaoInsights(K.kakaoView(data, null));
  const by = Object.fromEntries(ins.items.map((x) => [x.id, x]));
  assert.equal(by.reaction.tone, 'good');
  assert.match(by.actionmix.title, /길찾기/);
  assert.match(by.actionmix.evidence, /전화하기는 아직 없어요/);
  assert.match(by.budget.title, /하루 평균 1,000원을 썼어요\(예산의 100%\)/);
  assert.equal(by.budget.tone, 'info');
  assert.match(by.area.title, /75%가 천호제1동/);
  assert.ok(ins.items.length <= 5);
  assert.deepEqual(ins.items.map((x) => x.priority), [...ins.items.map((x) => x.priority)].sort((a, b) => b - a));
});

check('인사이트: 예산을 절반도 못 쓰면 확인 필요, 반응>클릭인 날은 안내', () => {
  const days = ['11', '12', '13'].map((x) => d(`2026-12-${x}`, 100, 600, 5, 7));
  const ins = K.kakaoInsights(K.kakaoView({ daily: days }, null));
  const by = Object.fromEntries(ins.items.map((x) => [x.id, x]));
  assert.equal(by.budget.tone, 'check');
  assert.match(by.reactionOver.title, /3일/);
});

check('인사이트: 노출 0이면 광고가 안 나갔다고 알린다', () => {
  const ins = K.kakaoInsights(K.kakaoView({ daily: [d('2026-12-11', 0, 0, 0, 0)] }, null));
  assert.equal(ins.items[0].id, 'nodata');
});

check('compareAB: 12/15 불공정 날을 기본 제외하고 12/16~28 공통 마감일과 노출 쏠림을 계산한다', () => {
  const a = { i: 1000, c: 10, r: 1 }, b = { i: 2000, c: 4, r: 0 };
  const res = K.compareAB({ test: '46821-47464', pairs: { 15: { A: a, B: b }, 16: { A: a, B: b }, 17: { A: a }, 18: { A: a, B: b } } }, '2026-12-18');
  assert.deepEqual(res.excluded, ['15']);
  assert.deepEqual(res.days, ['16']);
  assert.equal(res.totalDays, 13);
  assert.deepEqual([res.totals.A.i, res.totals.A.c, res.totals.B.i, res.totals.B.c], [1000, 10, 2000, 4]);
  assert.equal(res.imbalance, null);
  const skewed = K.compareAB({ test: '46821-47464', pairs: { 16: { A: { i: 400, c: 2 }, B: { i: 100, c: 1 } } } }, '2026-12-17');
  assert.equal(skewed.imbalance, 'skewed');
  const waiting = K.compareAB({ test: '46821-47464', pairs: { 16: { A: { i: 50, c: 1 }, B: { i: 0, c: 0 } } } }, '2026-12-17');
  assert.equal(waiting.imbalance, 'waiting');
});

console.log(`ad-kakao-core: ${count}개 통과`);
