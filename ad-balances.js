// 광고 계정의 잔액은 조회 기간의 지출 합계와 독립적이다.
(function () {
  'use strict';
  const labels = {naver:'네이버 비즈머니', daangn:'당근 광고캐시', kakao:'카카오 잔액 · 쿠폰 포함', google:'구글 자동결제 예정'};
  function display(channel, item, now = Date.now()) {
    const ok = Number.isFinite(item?.amount) && Number.isFinite(item.at) && item.at > 0 && item.at <= now + 60000;
    const stale = ok && now - item.at >= 86400000;
    const amount = item?.amount;
    return {
      label: labels[channel],
      money: ok ? amount.toLocaleString('ko-KR',{ maximumFractionDigits:2, roundingMode:'floor' }) + '원' : '미확인',
      low: ok && channel !== 'google' && amount < 3000,
      stale,
      time: ok ? new Date(item.at + 9*3600000).toISOString().slice(5,16).replace('T',' ').replace('-','/') : ''
    };
  }

  // 각 매체의 결제 화면에서 병원과 금액 항목을 함께 확인한다.
  function parse(channel, text) {
    if (!text.includes('구민동물병원')) return null;
    let match;
    if (channel === 'daangn') match = text.match(/광고캐시\s*([\d,]+)원/);
    if (channel === 'kakao' && text.includes('구민동물병원 동물약국')) match = text.match(/총 잔액\s*([\d,]+(?:\.\d+)?)원/);
    if (channel === 'google' && text.includes('다음 자동 결제')) match = text.match(/잔액\s*(?:more_vert\s*)?₩([\d,]+)(?=\s|$)/);
    if (!match || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(match[1])) return null;
    const amount = Number(match[1].replaceAll(',',''));
    return Number.isFinite(amount) ? amount : null;
  }
  if (typeof module === 'object' && module.exports) { module.exports = {display,parse}; return; }

  const cache = {};
  let selected, pending = false, message = '';
  const local = window.LOCAL_FUNCTIONS_URL === location.origin && ['127.0.0.1','localhost'].includes(location.hostname);
  const get = id => document.getElementById(id);
  function paint() {
    const item = cache[selected];
    const value = display(selected, item);
    get('adBalanceLabel').textContent = value.label;
    get('adBalanceMoney').textContent = value.money;
    get('adBalanceAlert').hidden = !value.low;
    get('adBalance').classList.toggle('is-low',value.low);
    const when = value.time ? value.time + ' 확인' : '';
    get('adBalanceTime').textContent = [when, value.stale ? '다시 확인 필요' : '', pending ? '조회 중…' : message].filter(Boolean).join(' · ');
    get('adBalanceRefresh').disabled = pending;
    get('adBalanceRefresh').textContent = local ? '잔액 조회' : '잔액 불러오기';
  }
  function accept(data) {
    let count = 0;
    for (const key of Object.keys(labels)) {
      const item = data?.[key];
      if (!display(key,item).time) continue;
      if (!cache[key] || item.at >= cache[key].at) cache[key] = {amount:item.amount,at:item.at};
      count++;
    }
    return count;
  }
  async function load(refresh = false) {
    if (!local || pending || currentProfile?.role !== 'admin' || !accessToken) return;
    const channel = selected;
    pending = true; message = ''; paint();
    try {
      const res = await fetch('/functions/v1/ad-balances', {
        method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer ' + accessToken},
        body:JSON.stringify({refresh:refresh ? channel : null}), cache:'no-store', signal:AbortSignal.timeout(55000)
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      accept(data.balances);
      if (channel === selected && data.failed) message = cache[channel] ? '조회 실패 · 마지막 기록' : '조회 실패 · 로그인 확인';
    } catch { message = '조회 실패 · 다시 시도하세요'; }
    finally { pending = false; paint(); }
  }
  function start() {
    const file = get('adBalanceFile');
    get('adBalanceRefresh').addEventListener('click', () => local ? load(true) : file.click());
    file.addEventListener('change', async () => {
      try {
        if (!file.files[0] || file.files[0].size > 10000 || !accept(JSON.parse(await file.files[0].text()))) throw Error();
        message = '';
      } catch { message = 'ad-balances.json 파일을 확인하세요'; }
      file.value = ''; paint();
    });
    if (!local) get('adBalanceRefresh').title = 'KuminAds 폴더에서 ad-balances.json을 선택하세요';
    get('adNav').addEventListener('click',()=>load());
    if (get('adEfficiency').classList.contains('active')) load();
  }
  window.AdBalances = {start, show(channel) {
    if (selected !== channel) message = '';
    selected = channel; paint();
  }};
})();
