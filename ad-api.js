// 광고 API 연동. 네이버는 서버 함수를 통해 가져오고, 당근은 아직 연결하지 않았다.
//
// 보안 원칙(중요):
//  - 네이버 검색광고·당근의 API 키/Secret은 이 파일, app.js, GitHub Pages, 브라우저 저장소(localStorage)에 절대 넣지 않는다.
//  - 실제 호출은 Supabase Edge Function(또는 별도 서버)에서 환경변수(Secret)로 인증해 수행하고,
//    브라우저는 그 함수가 돌려주는 "정규화된 결과"만 받는다. 자세한 연결 위치는 docs/ad-efficiency.md 참고.
//  - 네이버는 서버 함수 ad-sync-naver(supabase/functions)를 불러 결과를 받는다. 키가 없으면 "연결 안 됨"으로 알린다. 당근은 아직 CSV만 쓴다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AdApi = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NOT_CONNECTED = { connected: false, rows: [], message: 'API가 아직 연결되지 않았어요. CSV 올리기나 직접 입력으로 넣어 주세요.' };

  const toInt = (value) => { const n = Math.round(Number(value)); return Number.isFinite(n) && n >= 0 ? n : 0; };
  const text = (value) => (value === null || value === undefined ? '' : String(value).trim());
  const toDate = (value) => {
    const digits = text(value).replace(/[^\d]/g, '');
    return digits.length >= 8 ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}` : '';
  };

  // 매체마다 다른 원본 이름을 공통 형식으로 바꾼다. 알 수 없는 값은 0/빈 문자열로 두고 임의로 만들어 내지 않는다.
  // raw 예시(네이버): { statDt, campaign, adgroup, keyword, regionName, impCnt, clkCnt, salesAmt, ... }
  //     raw 예시(당근): { date, campaignName, adSetName, creativeName, region, views, clicks, cost, chats, directionClicks, couponUses, ... }
  function normalizeAdPerformance(raw, platform, syncedAt) {
    const isNaver = platform === 'naver';
    return {
      date: toDate(isNaver ? raw.statDt : raw.date),
      platform,
      campaign_name: text(isNaver ? raw.campaign : raw.campaignName),
      ad_group_name: text(isNaver ? raw.adgroup : raw.adSetName),
      creative_or_keyword: text(isNaver ? raw.keyword : raw.creativeName),
      target_region: text(isNaver ? raw.regionName : raw.region) || '기타', // 지역 구분이 없으면 기타(DB는 빈 값을 받지 않는다)
      time_slot: text(raw.timeSlot) || 'all',
      impressions: toInt(isNaver ? raw.impCnt : raw.views),
      clicks: toInt(isNaver ? raw.clkCnt : raw.clicks),
      spend: toInt(isNaver ? raw.salesAmt : raw.cost),
      inquiries: toInt(isNaver ? raw.inquiryCnt : raw.chats),
      calls: toInt(isNaver ? raw.callCnt : raw.callClicks),
      directions: toInt(isNaver ? raw.directionCnt : raw.directionClicks),
      coupon_uses: toInt(isNaver ? raw.couponCnt : raw.couponUses),
      conversions: toInt(isNaver ? raw.ccnt : raw.conversions),
      source_type: 'api',
      synced_at: syncedAt || new Date().toISOString()
    };
  }

  // 화면 저장용(ad_performance 테이블 열 이름)으로 바꾼다.
  function toDbRow(normalized) {
    const { date, ...rest } = normalized;
    return { perf_date: date, ...rest };
  }

  // 서버 함수(Supabase Edge Function ad-sync-naver)를 부르는 쪽. invoke(name, body) → { status, body } 는 화면(ad-view.js)이 넣어 준다.
  // API 키는 서버 함수의 Secrets에만 있고, 여기서는 정리된 결과만 받는다.
  async function callSync(invoke, payload) {
    if (typeof invoke !== 'function') return { ...NOT_CONNECTED };
    let result;
    try { result = await invoke('ad-sync-naver', payload); }
    catch { return { connected: false, rows: [], message: '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.' }; }
    const { status, body } = result || {};
    if (status === 404) return { connected: false, rows: [], message: '서버 연결 도구가 아직 설치되지 않았어요. CSV 올리기나 직접 입력을 쓰세요.' };
    if (status === 401 || status === 403) return { connected: false, rows: [], message: '관리자로 로그인한 상태에서만 쓸 수 있어요.' };
    if (!body || typeof body !== 'object') return { connected: false, rows: [], message: '서버 응답을 읽지 못했어요. 잠시 뒤 다시 눌러 주세요.' };
    if (body.connected === false) return { connected: false, rows: [], message: body.message || NOT_CONNECTED.message };
    if (body.error) return { connected: true, rows: [], message: body.message || '가져오지 못했어요. 잠시 뒤 다시 눌러 주세요.' };
    return { connected: true, body };
  }

  // 키가 등록됐는지만 확인한다(네이버에는 요청하지 않는다).
  async function checkNaverStatus(invoke) {
    const result = await callSync(invoke, { action: 'status' });
    return { connected: result.connected === true, message: result.message || '' };
  }

  // 기간 안의 네이버 성과를 받아 공통 형식 줄로 바꿔 돌려준다. 날짜를 알 수 없어 제외된 줄 수는 skipped로 알린다.
  async function fetchNaverAdsPerformance({ from, to } = {}, invoke) {
    const result = await callSync(invoke, { from, to });
    if (!result.body) return { connected: result.connected, rows: [], message: result.message };
    const syncedAt = new Date().toISOString();
    const rows = (Array.isArray(result.body.rows) ? result.body.rows : []).map((raw) => normalizeAdPerformance(raw, 'naver', syncedAt)).filter((row) => row.date && row.campaign_name);
    return { connected: true, rows, skipped: toInt(result.body.skipped), failed: toInt(result.body.failed), truncated: result.body.truncated === true, message: '' };
  }
  // 시간대·기기·지역·요일·평균 순위(저장하지 않고 화면에서 바로 본다). 값이 없으면 detail은 null.
  async function fetchNaverDetail({ from, to } = {}, invoke) {
    const result = await callSync(invoke, { action: 'detail', from, to });
    const detail = result.body?.detail || null;
    return { connected: result.connected, detail, failed: toInt(result.body?.failed), message: detail ? '' : result.message || '자세한 값을 받지 못했어요. 잠시 뒤 다시 눌러 주세요.' };
  }
  async function fetchDaangnAdsPerformance(/* { from, to } */) { return { ...NOT_CONNECTED }; }

  // 관리자 인증은 서버 함수에서 확인하며 비밀값은 브라우저로 전달하지 않는다.
  async function fetchGoogleDetail({ from, to } = {}, invoke) {
    if (typeof invoke !== 'function') return { connected: false, detail: null, message: '구글 광고가 아직 연결되지 않았어요.' };
    try {
      const { status, body } = await invoke('ad-sync-google', { from, to }) || {};
      if (status === 404) return { connected: false, detail: null, message: '구글 광고 연결을 아직 준비하고 있어요.' };
      if (status === 401) return { connected: false, detail: null, message: '로그인이 만료됐어요. 로그아웃 후 다시 로그인해 주세요.' };
      if (status === 403) return { connected: false, detail: null, message: '관리자로 로그인한 상태에서 확인해 주세요.' };
      if (!body || typeof body !== 'object') return { connected: false, detail: null, message: '구글 광고 연결 상태를 확인하지 못했어요.' };
      if (body.connected === false) return { connected: false, detail: null, message: body.message || '구글 광고가 아직 연결되지 않았어요.' };
      if (!body.detail) return { connected: true, detail: null, message: body.message || '구글 광고를 불러오지 못했어요.' };
      return { connected: true, detail: body.detail, message: body.message || '' };
    } catch { return { connected: false, detail: null, message: '서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }; }
  }


  return { normalizeAdPerformance, toDbRow, checkNaverStatus, fetchNaverAdsPerformance, fetchNaverDetail, fetchDaangnAdsPerformance, fetchGoogleDetail, NOT_CONNECTED };
});
