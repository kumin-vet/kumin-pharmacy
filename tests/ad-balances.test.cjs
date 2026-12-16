const assert = require('node:assert/strict');
const {display, parse} = require('../ad-balances.js');
const now = Date.now();
for (const channel of ['naver','daangn','kakao']) {
  for (const amount of [0, 1, 2424.876136, 2999.99, 3000, 3001]) {
    const state = display(channel, {amount, at: now}, now);
    assert.equal(state.low, amount < 3000);
    assert.equal(state.stale, false);
  }
  for (const amount of [undefined, null, '', NaN, Infinity, '0', false]) {
    assert.equal(display(channel,{amount, at: now}, now).low,false);
  }
  assert.equal(display(channel, undefined, now).low,false);
  assert.equal(display(channel, {amount:0,at:now-86400001},now).stale,true);
}
assert.equal(display('google',{amount:2929, at:now},now).low,false);
assert.equal(display('naver',{amount:2999.999,at:now},now).money,'2,999.99원');
assert.equal(parse('daangn','구민동물병원 광고캐시 26,070원'),26070);
assert.equal(parse('daangn','다른 매장 광고캐시 2원'),null);
assert.equal(parse('kakao','구민동물병원 동물약국 총 잔액\n21,490.4원 유상캐시 잔액 0원'),21490.4);
assert.equal(parse('google','구민동물병원 잔액\nmore_vert\n₩2,929\n다음 자동 결제'),2929);
assert.equal(parse('google','구민동물병원 다음 자동 결제 ₩100,000'),null);
console.log('ad balances OK');
