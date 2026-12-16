const assert = require('node:assert/strict');
const {naverTotals, googleRow, parseToday} = require('../tools/ad-comparison.cjs');
assert.deepEqual(naverTotals([{impCnt:0,clkCnt:0,salesAmt:0},{impCnt:3,clkCnt:1,salesAmt:89}]),{impressions:3,clicks:1,spend:89});
for(const data of [[],null,[{}],[{impCnt:null,clkCnt:0,salesAmt:0}]]) assert.equal(naverTotals(data),null);
const row = {adGroupAd:{ad:{id:'834799765426',responsiveSearchAd:{headlines:[{text:'문구'}]}},primaryStatus:'PENDING'},metrics:{clicks:'1',impressions:'10',costMicros:'2000000'}};
assert.equal(googleRow(row).spend,2);
assert.equal(googleRow(row).role,'B · 피부 상담');
assert.equal(googleRow(row).title,'문구');
assert.equal(googleRow({...row,metrics:null}),null);
const sampleToday = [
  '검색\n광고중\n켜짐\nB 테스트 1202\n하루예산 5,000원\n광고 그룹 성과\n노출수\n18회\n클릭수\n3회\n반응수\n1건\n총 지출\n270원\n전체 1\n⸱\n광고중 1\n동물약국, 건강 부담 덜어드려요\n광고중\n그룹 상세',
  '검색\n광고중\n켜짐\n구민동물병원 #3\n하루예산 5,000원\n광고 그룹 성과\n노출수\n4회\n클릭수\n0회\n반응수\n0건\n총 지출\n0원\n전체 3\n⸱\n광고중 1\n강아지가 자꾸 긁어서 걱정되시나요?\n광고중\n그룹 상세'
].join('\n');
assert.deepEqual(parseToday(sampleToday), [
  {id:'1796124748222141000',title:'동물약국, 건강 부담 덜어드려요',impressions:18,clicks:3,spend:270},
  {id:'1797147933715515000',title:'강아지가 자꾸 긁어서 걱정되시나요?',impressions:4,clicks:0,spend:0}
]);
assert.equal(parseToday('로딩 중'), null);
console.log('문구별 실적 계산 통과');
