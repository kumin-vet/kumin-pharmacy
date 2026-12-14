// 광고 효율 화면용 순수 함수 모음: 기간·비교, 광고 지표 계산, 직접/증분 매출, 지역 실험 계산, 관찰 문장, CSV 읽기.
// 화면(app.js)과 Node 시험(tests/ad-core.test.cjs)이 함께 쓴다. 고객 이름·전화번호는 다루지 않는다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AdCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGIONS = ['강동구', '하남시', '구리시', '성남시', '광주시', '남양주시', '양평군'];
  // 당근 광고 설정에 들어 있는 서울 지역. 예전에는 "기타"로 묶었지만 지역명 그대로 저장한다(실험 지역 선택에는 넣지 않는다).
  const EXTRA_REGIONS = ['송파구', '강남구', '성동구', '중랑구', '광진구', '서초구'];
  const DB_REGIONS = [...REGIONS, ...EXTRA_REGIONS, '기타'];
  const PLATFORM_LABELS = { naver: '네이버 검색광고', daangn: '당근' };
  const SLOT_LABELS = { all: '전체', morning: '오전(09~12시)', lunch: '점심(12~14시)', afternoon: '오후(14~17시)', evening: '저녁(17~20:30)', weekend: '주말' };
  const MIN_SALES_PER_WINDOW = 5; // 지역 실험: 지역·구간마다 이만큼의 매출 기록이 있어야 계산한다
  const MIN_SAMPLE = 5; // 직접 전환이 이보다 적으면 "표본이 적다"고 안내한다
  const NO_CONVERSION_SPEND = 20000; // 전환 없이 이만큼 쓰면 알려 준다

  const platformLabel = (value) => PLATFORM_LABELS[value] || value || '';
  const slotLabel = (value) => SLOT_LABELS[value] || value || '';

  // ---------- 날짜(UTC 기준 계산이라 시간대에 흔들리지 않는다) ----------
  function toMs(iso) { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); }
  function fromMs(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function addDays(iso, days) { return fromMs(toMs(iso) + days * 86400000); }
  function daysBetween(fromIso, toIso) { return Math.round((toMs(toIso) - toMs(fromIso)) / 86400000); }
  function isWeekend(iso) { const day = new Date(toMs(iso)).getUTCDay(); return day === 0 || day === 6; }
  function isRealDate(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso) && fromMs(toMs(iso)) === iso; }

  function ratio(numerator, denominator) {
    if (numerator === null || numerator === undefined || !denominator) return null;
    return numerator / denominator;
  }

  function resolveRange(preset, todayIso, custom) {
    if (preset === 'today') return { from: todayIso, to: todayIso };
    if (preset === '7d') return { from: addDays(todayIso, -6), to: todayIso };
    if (preset === '30d') return { from: addDays(todayIso, -29), to: todayIso };
    if (preset === 'month') return { from: `${todayIso.slice(0, 8)}01`, to: todayIso };
    if (preset === 'custom') {
      if (!custom || !isRealDate(custom.from || '') || !isRealDate(custom.to || '') || custom.from > custom.to) return null;
      return { from: custom.from, to: custom.to };
    }
    return null;
  }

  function previousRange(range) {
    const length = daysBetween(range.from, range.to) + 1;
    const to = addDays(range.from, -1);
    return { from: addDays(to, -(length - 1)), to };
  }

  function filterRows(rows, filter = {}) {
    return rows.filter((row) => {
      if (filter.from && row.perf_date < filter.from) return false;
      if (filter.to && row.perf_date > filter.to) return false;
      if (filter.platform && row.platform !== filter.platform) return false;
      if (filter.region && row.target_region !== filter.region) return false;
      if (filter.campaign && row.campaign_name !== filter.campaign) return false;
      if (filter.slot === 'weekend') return isWeekend(row.perf_date);
      if (filter.slot && row.time_slot !== filter.slot) return false;
      return true;
    });
  }

  const SUM_FIELDS = ['impressions', 'clicks', 'spend', 'inquiries', 'calls', 'directions', 'coupon_uses', 'conversions'];
  function summarize(rows) {
    const total = Object.fromEntries(SUM_FIELDS.map((field) => [field, 0]));
    rows.forEach((row) => SUM_FIELDS.forEach((field) => { total[field] += Number(row[field]) || 0; }));
    total.ctr = ratio(total.clicks, total.impressions);
    total.cpc = ratio(total.spend, total.clicks);
    total.actions = total.inquiries + total.calls + total.directions + total.coupon_uses;
    return total;
  }

  // 이전 기간 값이 없거나 0이면 증감률을 만들지 않는다(임의 숫자를 보이지 않는다).
  function compare(current, previous) {
    if (current === null || current === undefined || previous === null || previous === undefined || previous === 0) return { state: 'insufficient' };
    return { state: 'ok', pct: (current - previous) / previous };
  }

  const AD_PLATFORMS = ['naver', 'daangn'];
  // 직접 확인된 광고 매출만 직접 ROAS·CPA에 넣고, 직원 추정은 따로 센다. 광고가 아닌 매출(none)·기타는 넣지 않는다.
  function directMetrics(sales, spend) {
    let directCount = 0; let directRevenue = 0; let estimatedCount = 0; let estimatedRevenue = 0;
    sales.forEach((sale) => {
      if (!AD_PLATFORMS.includes(sale.platform)) return;
      if (sale.confidence === 'direct') { directCount += 1; directRevenue += Number(sale.amount) || 0; }
      else if (sale.confidence === 'estimated') { estimatedCount += 1; estimatedRevenue += Number(sale.amount) || 0; }
    });
    return { directCount, directRevenue, estimatedCount, estimatedRevenue, roas: ratio(directRevenue, spend), cpa: directCount && spend ? ratio(spend, directCount) : null };
  }

  function groupSummaries(rows, keyFn) {
    const groups = new Map();
    rows.forEach((row) => { const key = keyFn(row); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(row); });
    return [...groups.entries()].map(([key, list]) => ({ key, ...summarize(list) })).sort((a, b) => b.spend - a.spend || String(a.key).localeCompare(String(b.key), 'ko'));
  }

  // 지역별 표: 기본은 클릭 많은 순. 노출·클릭·광고비가 모두 0인 지역은 따로 알려 준다.
  const REGION_SORTS = {
    clicks: (a, b) => b.clicks - a.clicks || (b.ctr ?? -1) - (a.ctr ?? -1),
    ctr: (a, b) => (b.ctr ?? -1) - (a.ctr ?? -1) || b.clicks - a.clicks,
    revenue: (a, b) => (b.directRevenue || 0) - (a.directRevenue || 0) || REGION_SORTS.clicks(a, b)
  };
  function rankRegions(groups, sortKey = 'clicks') {
    const isIdle = (g) => !g.impressions && !g.clicks && !g.spend;
    const list = groups.filter((g) => !isIdle(g)).sort(REGION_SORTS[sortKey] || REGION_SORTS.clicks);
    const top = Math.max(...list.map((g) => g.ctr || 0), 0);
    return {
      active: list.map((g) => ({ ...g, share: top ? (g.ctr || 0) / top : 0 })),
      idle: groups.filter(isIdle).map((g) => g.key)
    };
  }

  // 증감률은 이번 기간에 나온 매체가 모두 이전 기간 첫날부터 기록돼 있을 때만 믿을 수 있다.
  function previousCovered(allRows, currentRows, prevRange) {
    const platforms = [...new Set(currentRows.map((row) => row.platform))];
    return platforms.length > 0 && platforms.every((platform) => allRows.some((row) => row.platform === platform && row.perf_date <= prevRange.from));
  }

  // 추이 막대그래프: 7일 이하면 하루씩, 그보다 길면 끝 날짜부터 7일씩 묶는다. 왼쪽이 과거.
  function periodBuckets(rows, range) {
    if (!range || range.from > range.to) return [];
    const size = daysBetween(range.from, range.to) + 1 <= 7 ? 1 : 7;
    const buckets = [];
    for (let to = range.to; to >= range.from; to = addDays(to, -size)) {
      const start = addDays(to, -(size - 1));
      const from = start < range.from ? range.from : start;
      const total = summarize(rows.filter((row) => row.perf_date >= from && row.perf_date <= to));
      buckets.unshift({ from, to, days: daysBetween(from, to) + 1, impressions: total.impressions, clicks: total.clicks, spend: total.spend });
    }
    return buckets;
  }

  // 그래프의 마지막 날: 오늘(아직 안 끝난 날)과 아직 자료가 들어오지 않은 날은 0으로 보이지 않게 뺀다.
  function chartEnd(rows, rangeTo, todayIso) {
    if (!rows.length) return null;
    const lastData = rows.reduce((last, row) => (row.perf_date > last ? row.perf_date : last), '');
    return [rangeTo, addDays(todayIso, -1), lastData].sort()[0];
  }

  // 날짜별 선그래프: 기간 안의 첫 기록부터 마지막 날(chartEnd)까지 하루씩. 기록 없는 날은 0.
  function dailySeries(rows, range, todayIso) {
    const inRange = rows.filter((row) => row.perf_date >= range.from && row.perf_date <= range.to);
    const end = chartEnd(inRange, range.to, todayIso);
    if (!end) return [];
    const first = inRange.reduce((min, row) => (row.perf_date < min ? row.perf_date : min), end);
    const days = [];
    for (let date = first; date <= end; date = addDays(date, 1)) {
      const total = summarize(inRange.filter((row) => row.perf_date === date));
      days.push({ date, impressions: total.impressions, clicks: total.clicks, spend: total.spend });
    }
    return days;
  }

  // 지역 × 기간 표: 기간 묶음(periodBuckets)마다 지역별 노출·클릭·클릭률. 노출 많은 지역부터, 기록 없는 지역은 뺀다.
  function regionPeriods(rows, buckets) {
    const regions = [...new Set(rows.map((row) => row.target_region))].map((region) => {
      const own = rows.filter((row) => row.target_region === region);
      const cells = buckets.map((bucket) => {
        const total = summarize(own.filter((row) => row.perf_date >= bucket.from && row.perf_date <= bucket.to));
        return { impressions: total.impressions, clicks: total.clicks, ctr: total.ctr };
      });
      return { region, cells, impressions: cells.reduce((sum, cell) => sum + cell.impressions, 0), clicks: cells.reduce((sum, cell) => sum + cell.clicks, 0) };
    }).filter((item) => item.impressions || item.clicks).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
    const max = (key) => Math.max(0, ...regions.flatMap((item) => item.cells.map((cell) => cell[key])));
    return { rows: regions, maxImpressions: max('impressions'), maxClicks: max('clicks') };
  }

  // ---------- 문구 비교(A/B 테스트) ----------
  // 당근 자동 저장은 소재 칸에 광고 번호를, 메모 칸에 광고 이름을 넣는다. 화면에는 번호 대신 이름을 보여 준다.
  function creativeName(row) {
    const value = row.creative_or_keyword || '';
    return /^\d{10,}$/.test(value) ? row.memo || `광고 ${value.slice(-4)}` : value;
  }

  // 두 광고(test.ads = [기존, 새 광고])를 시작일부터 어제까지 비교한다. 시작일을 고르지 않으면 새 광고가 처음 노출된 다음 날부터.
  // 같은 날 여러 지역의 실적이 있어도 한 번만 센다. 기록이 없는 날과 0건을 구분한다.
  function comparisonCoverage(groups, dateOf, start, today) {
    const dates = groups.map((rows) => new Set(rows.map(dateOf).filter((d) => start && d >= start && d < today)));
    const completeDays = [...dates[0]].filter((d) => dates.every((set) => set.has(d))).length;
    const missingDays = start ? Math.max(0, daysBetween(start, today) - completeDays) : 0;
    return { completeDays, missingDays };
  }

  function abCompare(rows, test, chosenStart, todayIso) {
    const own = test.ads.map((ad) => rows.filter((row) => row.platform === 'daangn' && row.creative_or_keyword === ad.id));
    const all = own.flat();
    if (!all.length) return null;
    const shown = own[own.length - 1].filter((row) => Number(row.impressions) > 0).map((row) => row.perf_date).sort();
    const autoStart = shown.length ? addDays(shown[0], 1) : null;
    const start = chosenStart || autoStart;
    const end = chartEnd(all, addDays(todayIso, -1), todayIso);
    const days = start && end >= start ? daysBetween(start, end) + 1 : 0;
    const totals = (list, from, to) => summarize(list.filter((row) => row.perf_date >= from && row.perf_date <= to));
    const pick = (total) => ({ impressions: total.impressions, clicks: total.clicks, spend: total.spend, ctr: total.ctr });
    const weeks = [];
    for (let from = start; days && from <= end; from = addDays(from, 7)) {
      const last = addDays(from, 6); const to = last > end ? end : last;
      weeks.push({ from, to, ads: own.map((list) => pick(totals(list, from, to))) });
    }
    return {
      autoStart, start, through: end, days, weeks,
      ...comparisonCoverage(own, (r) => r.perf_date, start, todayIso),
      ads: test.ads.map((ad, index) => ({ ...ad, ...pick(totals(days ? own[index] : [], start, end)) }))
    };
  }

  // 변경 기록으로 비교 기간을 나눈다. 바꾼 날은 전후가 섞이므로 어느 구간에도 넣지 않는다.
  // 비교 시작일까지의 변경은 첫 구간의 "시작할 때 상태"이고, 방금 바꿔 저장된 날이 없는 구간은 days 0으로 남긴다.
  function abPeriods(rows, test, changes, chosenStart, todayIso) {
    const compared = abCompare(rows, test, chosenStart, todayIso);
    if (!compared || !compared.days) return [];
    const { start, through } = compared;
    const sorted = [...changes].sort((a, b) => (a.change_date < b.change_date ? -1 : a.change_date > b.change_date ? 1 : a.id - b.id));
    const own = test.ads.map((ad) => rows.filter((row) => row.platform === 'daangn' && row.creative_or_keyword === ad.id));
    const periods = [];
    let from = start;
    let pending = sorted.filter((item) => item.change_date <= start);
    const close = (to) => {
      const days = to && to >= from ? daysBetween(from, to) + 1 : 0;
      periods.push({
        from, to: days ? to : null, days, initial: from === start, changes: pending,
        ads: test.ads.map((ad, index) => {
          const total = summarize(days ? own[index].filter((row) => row.perf_date >= from && row.perf_date <= to) : []);
          return { ...ad, impressions: total.impressions, perDay: ratio(total.impressions, days), clicks: total.clicks, ctr: total.ctr, cpc: total.cpc, spend: total.spend };
        })
      });
      pending = [];
    };
    [...new Set(sorted.map((item) => item.change_date).filter((date) => date > start))].forEach((date) => {
      const before = addDays(date, -1) < through ? addDays(date, -1) : through;
      if (before >= from) close(before);
      from = addDays(date, 1);
      pending = [...pending, ...sorted.filter((item) => item.change_date === date)];
    });
    if (from <= through || pending.length) close(from <= through ? through : null);
    return periods;
  }

  // ---------- 네이버 자세히 보기 ----------
  // 네이버 조회 기간: 오늘까지 최근 days일. 막 시작한 광고도 바로 보이게 오늘을 넣는다(오늘 값은 다시 가져오면 새로 고쳐진다).
  const naverRange = (days, todayIso) => ({ from: addDays(todayIso, -(days - 1)), to: todayIso });
  const WEEKDAY_ORDER = ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일'];
  const hourWords = (hour) => `${hour < 6 ? '새벽' : hour < 12 ? '오전' : hour === 12 ? '낮' : hour < 18 ? '오후' : hour < 21 ? '저녁' : '밤'} ${hour % 12 || 12}시`;
  // 서버가 준 합계를 화면 모양으로: 시간은 순서대로(사이의 빈 시간은 0), 기기·지역은 많은 순과 비중, 요일은 월~일.
  function naverDetailView(detail) {
    const byHour = new Map(detail.hours.map((h) => [parseInt(h.name, 10), h]).filter(([hour]) => Number.isInteger(hour)));
    const keys = [...byHour.keys()];
    const hours = [];
    for (let hour = Math.min(...keys); keys.length && hour <= Math.max(...keys); hour += 1) {
      const found = byHour.get(hour);
      hours.push({ hour, label: `${hour}시`, impressions: found?.impressions || 0, clicks: found?.clicks || 0 });
    }
    const shares = (list) => {
      const total = list.reduce((sum, item) => sum + item.impressions, 0);
      return list.map((item) => ({ ...item, share: total ? item.impressions / total : 0 }));
    };
    const byViews = (list) => shares(list).sort((a, b) => b.impressions - a.impressions);
    const peak = hours.reduce((best, item) => (item.impressions > (best?.impressions || 0) ? item : best), null);
    return {
      totals: detail.totals, ranks: detail.ranks, hours,
      devices: byViews(detail.devices), regions: byViews(detail.regions),
      // 요일 그래프는 월~일 일곱 칸을 모두 보여 준다(값이 하나도 없으면 빈 목록).
      weekdays: detail.weekdays.length ? WEEKDAY_ORDER.map((name) => { const found = detail.weekdays.find((d) => d.name === name); return { name, label: name.slice(0, 1), impressions: found?.impressions || 0, clicks: found?.clicks || 0 }; }) : [],
      summary: peak ? `${hourWords(peak.hour)}대에 가장 많이 보였어요.` : ''
    };
  }

  // ---------- 구글 자세히 보기 ----------
  // 서버가 준 구글 광고 값을 화면 모양으로: 합계, 일자·캠페인·시간대·요일·기기·키워드·검색어. 광고비는 계정 통화의 micros(100만분의 1) 단위 그대로 둔다.
  const GOOGLE_WEEKDAYS = { MONDAY: '월요일', TUESDAY: '화요일', WEDNESDAY: '수요일', THURSDAY: '목요일', FRIDAY: '금요일', SATURDAY: '토요일', SUNDAY: '일요일' };
  const GOOGLE_DEVICES = { MOBILE: '휴대폰', DESKTOP: '컴퓨터', TABLET: '태블릿', CONNECTED_TV: 'TV', OTHER: '기타', UNKNOWN: '알 수 없음' };
  const GOOGLE_MATCH = { EXACT: '일치', PHRASE: '구문', BROAD: '확장' };
  function googleDetailView(detail) {
    const num = (v) => Number(v) || 0;
    const rows = Array.isArray(detail?.rows) ? detail.rows : [];
    const list = (name) => (Array.isArray(detail?.[name]) ? detail[name] : []);
    const add = (target, item) => { ['impressions', 'clicks', 'costMicros', 'conversions'].forEach((key) => { target[key] += num(item[key]); }); return target; };
    const blank = (extra) => ({ ...extra, impressions: 0, clicks: 0, costMicros: 0, conversions: 0 });
    const withRates = (item) => ({ ...item, ctr: ratio(item.clicks, item.impressions), cpcMicros: item.clicks ? item.costMicros / item.clicks : null });
    const group = (source, keyOf, make) => { const map = new Map(); source.forEach((item) => { const k = keyOf(item); map.set(k, add(map.get(k) || blank(make(item)), item)); }); return [...map.values()]; };
    const totals = withRates(rows.reduce((sum, row) => add(sum, row), blank({})));
    const days = group(rows, (r) => r.date, (r) => ({ date: r.date })).filter((d) => d.date).sort((a, b) => (a.date < b.date ? -1 : 1)).map(withRates);
    const campaigns = group(rows, (r) => r.campaignId || r.campaign, (r) => ({ name: r.campaign, status: r.status })).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks).map(withRates);
    const byHour = new Map(list('hours').map((h) => [Number(h.name), h]).filter(([hour]) => Number.isInteger(hour) && hour >= 0 && hour < 24));
    const hourKeys = [...byHour.keys()];
    const hours = [];
    for (let hour = Math.min(...hourKeys); hourKeys.length && hour <= Math.max(...hourKeys); hour += 1) {
      const found = byHour.get(hour);
      hours.push({ hour, label: `${hour}시`, impressions: num(found?.impressions), clicks: num(found?.clicks), costMicros: num(found?.costMicros) });
    }
    const deviceTotal = list('devices').reduce((sum, d) => sum + num(d.impressions), 0);
    const devices = list('devices').map((d) => ({ name: GOOGLE_DEVICES[d.name] || '기타', impressions: num(d.impressions), clicks: num(d.clicks), costMicros: num(d.costMicros), share: deviceTotal ? num(d.impressions) / deviceTotal : 0 })).sort((a, b) => b.impressions - a.impressions);
    const weekdaySource = list('weekdays');
    const weekdays = weekdaySource.length ? WEEKDAY_ORDER.map((name) => { const found = weekdaySource.find((d) => GOOGLE_WEEKDAYS[d.name] === name); return { name, label: name.slice(0, 1), impressions: num(found?.impressions), clicks: num(found?.clicks), costMicros: num(found?.costMicros) }; }) : [];
    const termSource = (name) => {
      if (name !== 'searchTerms') return list(name);
      // The deployed reports do not identify which campaign produced each term.
      // Select one source because the two reports can include the same traffic.
      return list('searchTerms').length ? list('searchTerms') : list('campaignSearchTerms');
    };
    const terms = (name) => termSource(name).filter((k) => k.name).map((k) => withRates({ label: k.name, match: GOOGLE_MATCH[k.match] || '', impressions: num(k.impressions), clicks: num(k.clicks), costMicros: num(k.costMicros), conversions: num(k.conversions) })).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
    const peak = hours.reduce((best, item) => (item.impressions > (best?.impressions || 0) ? item : best), null);
    return { totals, days, campaigns, hours, devices, weekdays, keywords: terms('keywords'), searchTerms: terms('searchTerms'), failed: list('failed'), summary: peak ? `${hourWords(peak.hour)}대에 가장 많이 보였어요.` : '' };
  }

  // ---------- 구글: 지역·묶음 비교·소재·상태 ----------
  // 구글 지역 번호 → 한글 이름. 서버는 번호만 주고 이름은 여기서 바꾼다(모르는 번호는 번호를 그대로 보인다).
  const GOOGLE_REGION_NAMES = { 9196331: '강동구', 9195713: '송파구', 9197620: '강남구', 9197309: '광진구', 9195692: '서초구', 9196883: '성동구', 9214291: '중랑구', 1030732: '하남시', 1030721: '구리시', 1030760: '남양주시', 1030723: '광주시(경기)', 1009875: '성남시', 1030781: '양평군' };
  // 지도 칸 위치(열, 행, 가로 칸 수). 실제 위치를 대략 따른 칸 지도라 거리와 크기는 맞지 않는다.
  const GOOGLE_REGION_TILES = { 1030760: [3, 0, 2], 9214291: [2, 1, 1], 1030721: [3, 1, 1], 9196883: [1, 2, 1], 9197309: [2, 2, 1], 9196331: [3, 2, 1], 1030732: [4, 2, 1], 1030781: [6, 2, 1], 9195692: [0, 3, 1], 9197620: [1, 3, 1], 9195713: [2, 3, 1], 1009875: [3, 3, 1], 1030723: [5, 3, 1] };
  const GOOGLE_WHOLE_COUNTRY = '2410';
  const googleRegionName = (id) => GOOGLE_REGION_NAMES[id] || `지역 번호 ${id}`;
  const gnum = (v) => Number(v) || 0;
  function googleRates(item) {
    return { ...item, ctr: ratio(item.clicks, item.impressions), cpcMicros: item.clicks ? item.costMicros / item.clicks : null };
  }
  // 노출 지역: 설정한 곳(실적 0이어도 모두)과 실적이 있는 곳을 합쳐 노출 많은 순으로. level 0~4는 색 농도, 0은 아직 노출 없음.
  function googleRegionView(detail) {
    const settings = (Array.isArray(detail?.locationSettings) ? detail.locationSettings : []).filter((s) => s && s.id && !s.negative);
    const stats = new Map((Array.isArray(detail?.regions) ? detail.regions : []).filter((r) => r && r.id).map((r) => [String(r.id), r]));
    const ids = [...new Set([...settings.map((s) => String(s.id)), ...stats.keys()])];
    const wide = ids.includes(GOOGLE_WHOLE_COUNTRY);
    const named = ids.filter((id) => id !== GOOGLE_WHOLE_COUNTRY);
    const maxImpressions = Math.max(0, ...named.map((id) => gnum(stats.get(id)?.impressions)));
    const regions = named.map((id, order) => {
      const s = stats.get(id) || {};
      const item = googleRates({ id, name: googleRegionName(id), order, impressions: gnum(s.impressions), clicks: gnum(s.clicks), costMicros: gnum(s.costMicros), conversions: gnum(s.conversions) });
      const heat = maxImpressions ? item.impressions / maxImpressions : 0;
      return { ...item, heat, level: item.impressions ? Math.min(4, Math.max(1, Math.ceil(heat * 4))) : 0, tile: GOOGLE_REGION_TILES[id] || null };
    }).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || a.order - b.order);
    return { regions, wide, names: regions.map((r) => r.name), count: regions.length, hasData: regions.some((r) => r.impressions > 0) };
  }

  const GOOGLE_AB_TARGET = 300;
  const GOOGLE_STRENGTH = { PENDING: '평가 중', POOR: '낮음', AVERAGE: '보통', GOOD: '좋음', EXCELLENT: '훌륭함' };
  // 문구·소재 묶음별 숫자. 우열은 가리지 않고 숫자와 목표 노출 진행만 준다. 묶음 이름·강도는 상태 조회 값으로 채운다.
  function googleAbView(detail, target = GOOGLE_AB_TARGET) {
    const groups = Array.isArray(detail?.assetGroups) ? detail.assetGroups : [];
    const strengths = new Map((Array.isArray(detail?.assetGroupStatus) ? detail.assetGroupStatus : []).map((g) => [g.name, g.adStrength]));
    const list = groups.map((g, index) => {
      const item = googleRates({ name: g.name || `묶음 ${index + 1}`, impressions: gnum(g.impressions), clicks: gnum(g.clicks), costMicros: gnum(g.costMicros), conversions: gnum(g.conversions) });
      return { ...item, label: String.fromCharCode(65 + index), strength: GOOGLE_STRENGTH[g.adStrength || strengths.get(g.name)] || '', progress: target ? Math.min(1, item.impressions / target) : 0, done: item.impressions >= target };
    });
    return { groups: list, comparable: list.length >= 2, target };
  }

  const GOOGLE_FIELDS = { HEADLINE: '제목', LONG_HEADLINE: '긴 제목', DESCRIPTION: '설명', BUSINESS_NAME: '업체 이름', MARKETING_IMAGE: '가로 이미지', SQUARE_MARKETING_IMAGE: '정사각형 이미지', PORTRAIT_MARKETING_IMAGE: '세로 이미지', LOGO: '로고', LANDSCAPE_LOGO: '가로 로고', YOUTUBE_VIDEO: '영상', CALL_TO_ACTION_SELECTION: '행동 버튼', MARKETING_IMAGE_PORTRAIT: '세로 이미지', TALL_PORTRAIT_MARKETING_IMAGE: '세로 이미지', CALL_TO_ACTION: '행동 버튼' };
  const GOOGLE_ASSET_STATUS = { ENABLED: '사용 중', PAUSED: '일시중지', REMOVED: '삭제됨' };
  // 조합 목록은 HEADLINE_1·DESCRIPTION_2처럼 번호가 붙어 오므로 번호를 떼고 찾는다.
  const googleFieldName = (field) => GOOGLE_FIELDS[field] || GOOGLE_FIELDS[String(field || '').replace(/_\d+$/, '')] || '기타';
  // 소재: 글자는 조회한 목록에서, 숫자는 실적 조회에서 합친다. 노출 많은 순(같으면 클릭, 종류 순서).
  function googleAssetView(detail) {
    const texts = Array.isArray(detail?.assetTexts) ? detail.assetTexts : [];
    const stats = Array.isArray(detail?.assets) ? detail.assets : [];
    const keyOf = (a) => `${a.group}\u0000${a.field}\u0000${a.text}`;
    const map = new Map();
    texts.forEach((t) => { if (!map.has(keyOf(t))) map.set(keyOf(t), { group: t.group, field: t.field, text: t.text || '', status: t.status || '', impressions: 0, clicks: 0, costMicros: 0 }); });
    stats.forEach((s) => {
      const item = map.get(keyOf(s)) || { group: s.group, field: s.field, text: s.text || '', status: s.status || '', impressions: 0, clicks: 0, costMicros: 0 };
      item.impressions += gnum(s.impressions); item.clicks += gnum(s.clicks); item.costMicros += gnum(s.costMicros);
      map.set(keyOf(s), item);
    });
    const order = Object.keys(GOOGLE_FIELDS);
    const items = [...map.values()].map((i) => googleRates({ ...i, fieldName: googleFieldName(i.field), statusName: GOOGLE_ASSET_STATUS[i.status] || '' }))
      .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || order.indexOf(a.field) - order.indexOf(b.field));
    // 심사 상태: 소재 종류별 개수(승인·심사 중·제한)
    const policy = new Map();
    (Array.isArray(detail?.assetPolicy) ? detail.assetPolicy : []).forEach((p) => {
      const state = p.review === 'REVIEW_IN_PROGRESS' ? 'reviewing' : p.approval === 'DISAPPROVED' ? 'rejected' : p.approval === 'APPROVED_LIMITED' || p.approval === 'AREA_OF_INTEREST_ONLY' ? 'limited' : p.approval === 'APPROVED' ? 'approved' : 'unknown';
      const row = policy.get(p.field) || { field: p.field, fieldName: googleFieldName(p.field), approved: 0, reviewing: 0, limited: 0, rejected: 0, unknown: 0, total: 0 };
      row[state] += gnum(p.count); row.total += gnum(p.count); policy.set(p.field, row);
    });
    const review = [...policy.values()].sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field));
    return { items, review, hasData: items.length > 0 || review.length > 0 };
  }
  function googleCombinationView(detail) {
    return (Array.isArray(detail?.topCombinations) ? detail.topCombinations : []).map((g) => ({ group: g.group, combos: g.combos.map((c) => c.map((a) => ({ fieldName: googleFieldName(a.field), text: a.text || '' }))).filter((c) => c.length) })).filter((g) => g.combos.length);
  }

  const GOOGLE_NETWORKS = { SEARCH: '구글 검색', SEARCH_PARTNERS: '검색 제휴 사이트 (SEARCH_PARTNERS)', CONTENT: '디스플레이(웹사이트·앱)', YOUTUBE: '유튜브', YOUTUBE_SEARCH: '유튜브 검색', YOUTUBE_WATCH: '유튜브 영상', MAPS: '구글 지도', GMAIL: '지메일', DISCOVER: '탐색(추천 화면)', MIXED: '구분 안 됨 (MIXED)', GOOGLE_TV: '구글 TV' };
  function googleNetworkView(detail) {
    const list = (Array.isArray(detail?.networks) ? detail.networks : []).filter((n) => n && n.name);
    const total = list.reduce((sum, n) => sum + gnum(n.impressions), 0);
    return list.map((n) => ({ key: n.name, name: GOOGLE_NETWORKS[n.name] || `구분 안 됨 (${n.name})`, impressions: gnum(n.impressions), clicks: gnum(n.clicks), costMicros: gnum(n.costMicros), conversions: gnum(n.conversions), share: total ? gnum(n.impressions) / total : 0 })).filter((n) => n.impressions || n.clicks).sort((a, b) => b.impressions - a.impressions);
  }

  // 곳(유튜브·검색·지도 등)별 클릭과 목표 달성(전화·길찾기). 서버가 곳별 전환 수를 아직 주지 않거나 그 조회가 실패했으면 known=false로 두어 "0건"으로 오해하지 않게 한다.
  function googleNetworkConversionView(detail) {
    const nets = (Array.isArray(detail?.networks) ? detail.networks : []).filter((n) => n && n.name && (gnum(n.impressions) || gnum(n.clicks) || gnum(n.conversions)));
    const failed = Array.isArray(detail?.failed) ? detail.failed : [];
    const known = nets.length > 0 && nets.some((n) => n.conversions !== undefined) && !failed.includes('networks');
    const actions = Array.isArray(detail?.networkConversions) && !failed.includes('networkConversions') ? detail.networkConversions : null;
    const items = nets.map((n) => {
      const clicks = gnum(n.clicks), costMicros = gnum(n.costMicros), conversions = gnum(n.conversions);
      const names = (actions || []).filter((a) => a.network === n.name && gnum(a.conversions) > 0).map((a) => ({ name: shortName(googleConversionName(a.name)), conversions: gnum(a.conversions) })).sort((a, b) => b.conversions - a.conversions);
      return { key: n.name, name: GOOGLE_NETWORKS[n.name] || `구분 안 됨 (${n.name})`, short: GOOGLE_NET_SHORT[n.name] || '구분 안 된 곳', clicks, costMicros, conversions, rate: ratio(conversions, clicks), perConvMicros: conversions > 0 ? costMicros / conversions : null, actions: names };
    }).sort((a, b) => b.clicks - a.clicks || b.conversions - a.conversions);
    return { known, items, totalConversions: items.reduce((s, i) => s + i.conversions, 0), totalClicks: items.reduce((s, i) => s + i.clicks, 0) };
  }

  const GOOGLE_CONVERSION_NAMES = { '길찾기': '길찾기 (소개 페이지 지도 보기 클릭)', 'Local actions - Directions': '구글 자체 경로 요청', 'Local actions - Calls': '구글 전화 버튼 클릭', 'Local actions - Website visits': '웹사이트 방문', 'Local actions - Menu views': '메뉴 보기', 'Local actions - Other engagements': '기타 행동' };
  const googleConversionName = (name) => GOOGLE_CONVERSION_NAMES[name] || name;
  // 전환 종류별 건수. 목표 설정은 실적을 보장하지 않는다.
  function googleConversionView(detail) {
    const actions = (Array.isArray(detail?.conversionActions) ? detail.conversionActions : []).filter((a) => a.status !== 'REMOVED');
    const counts = new Map((Array.isArray(detail?.conversionsByAction) ? detail.conversionsByAction : []).map((c) => [c.name, c]));
    const names = [...new Set([...actions.map((a) => a.name), ...counts.keys()])];
    const items = names.map((name) => ({ name: googleConversionName(name), conversions: counts.get(name)?.conversions ?? null, all: counts.get(name)?.allConversions ?? null })).sort((a, b) => b.all - a.all || b.conversions - a.conversions);
    return { items, onlyOne: items.length <= 1 };
  }
  // 보조 지표. 나눌 수 없으면 null.
  function googleExtraView(detail, totals) {
    const m = detail?.extraMetrics;
    const t = totals || { impressions: 0, clicks: 0, costMicros: 0, conversions: 0 };
    return {
      interactionRate: m ? ratio(gnum(m.interactions), t.impressions) : null,
      cpcMicros: t.clicks ? t.costMicros / t.clicks : null,
      costPerConversionMicros: t.conversions ? t.costMicros / t.conversions : null,
      phoneCalls: m ? gnum(m.phoneCalls) : null
    };
  }
  const GOOGLE_AGES = { AGE_RANGE_18_24: '18~24세', AGE_RANGE_25_34: '25~34세', AGE_RANGE_35_44: '35~44세', AGE_RANGE_45_54: '45~54세', AGE_RANGE_55_64: '55~64세', AGE_RANGE_65_UP: '65세 이상', AGE_RANGE_UNDETERMINED: '알 수 없음' };
  const GOOGLE_GENDERS = { MALE: '남성', FEMALE: '여성', UNDETERMINED: '알 수 없음' };
  // 값이 하나도 없으면 빈 목록(화면에서 영역을 숨긴다).
  function googleAudienceView(detail) {
    const make = (name, labels) => {
      const list = (Array.isArray(detail?.[name]) ? detail[name] : []).filter((i) => gnum(i.impressions) > 0);
      const total = list.reduce((sum, i) => sum + gnum(i.impressions), 0);
      return list.map((i) => ({ name: labels[i.name] || '알 수 없음', impressions: gnum(i.impressions), clicks: gnum(i.clicks), share: total ? gnum(i.impressions) / total : 0 })).sort((a, b) => b.impressions - a.impressions);
    };
    return { ages: make('ageRanges', GOOGLE_AGES), genders: make('genders', GOOGLE_GENDERS) };
  }

  const GOOGLE_BIDDING = { MAXIMIZE_CONVERSIONS: '전환수 최대화', MAXIMIZE_CONVERSION_VALUE: '전환 가치 최대화', TARGET_CPA: '목표 전환당 비용', TARGET_ROAS: '목표 광고비 수익률', MAXIMIZE_CLICKS: '클릭수 최대화', TARGET_SPEND: '클릭수 최대화', MANUAL_CPC: '직접 클릭당 비용', TARGET_IMPRESSION_SHARE: '노출 점유율 목표', MANUAL_CPM: '직접 노출당 비용', TARGET_CPM: '목표 노출당 비용' };
  const GOOGLE_PRIMARY = { ELIGIBLE: ['광고 중', 'good'], LEARNING: ['광고 중(맞추는 중)', 'good'], PENDING: ['심사 중', 'wait'], LIMITED: ['일부 제한', 'warn'], NOT_ELIGIBLE: ['광고가 나가지 않아요', 'bad'], MISCONFIGURED: ['설정 확인 필요', 'bad'], PAUSED: ['일시중지', 'warn'], ENDED: ['종료', 'warn'], REMOVED: ['삭제됨', 'bad'] };
  // 화면 맨 위 "지금 상태" 줄. 값이 없는 칸은 빼고, 노출 지역이 나라 전체면 경고를 붙인다.
  // 캠페인 한 개의 종류·상태·예산. 노출 지역 설정은 계정 전체로 읽어 오므로 여기서는 다루지 않는다.
  // (A/B 테스트 계산은 아래 googleAbTestView)
  const GOOGLE_CHANNELS = { PERFORMANCE_MAX: '자동 최적화(PMax)', SEARCH: '검색 광고' };
  function googleCampaignInfo(c) {
    const primary = c.status === 'PAUSED' ? GOOGLE_PRIMARY.PAUSED : GOOGLE_PRIMARY[c.primaryStatus] || null;
    return { name: c.name || '', type: GOOGLE_CHANNELS[c.channel] || '기타', state: primary ? { label: primary[0], tone: primary[1] } : null, budgetMicros: c.budgetMicros || null, bidding: GOOGLE_BIDDING[c.bidding] || '' };
  }
  // 캠페인 나란히 보기: 실적이 없어도(심사 중 등) 줄을 남겨 새 캠페인이 사라지지 않게 한다. 실적은 이름이 같은 날짜별 줄을 더한다.
  // A/B 테스트(캠페인 비교): 기존(자동 최적화 PMax)=A안, 새로 켠 검색 광고=B안. 새 안이 처음 노출된 날부터 두 안을 같은 날짜 범위로 비교한다.
  // 승패는 단정하지 않는다. 비교 기간이 2주가 안 됐거나 두 안 중 하나라도 클릭이 모자라면 "판단하지 않음"으로 둔다.
  const GOOGLE_AB_MIN_DAYS = 14;   // 요일·학습 영향을 한 번씩 거치도록 최소 2주(운영 합의: 14일마다 검토).
  const GOOGLE_AB_MIN_CLICKS = 30; // 두 안 모두 이보다 적으면 비율이 한두 번 클릭에 좌우된다.
  function googleAbTestView(detail, todayIso = fromMs(Date.now() + 9 * 3600000)) {
    const list = (Array.isArray(detail?.campaignStatus) ? detail.campaignStatus : []).filter((c) => c && c.name && c.status !== 'REMOVED');
    const active = list.filter((c) => c.status === 'ENABLED');
    const pmax = active.filter((c) => c.channel === 'PERFORMANCE_MAX');
    const search = active.filter((c) => c.channel === 'SEARCH');
    if (pmax.length !== 1 || search.length !== 1) return { ready: false };
    const [baseline, challenger] = [pmax[0], search[0]];
    const rows = (Array.isArray(detail?.rows) ? detail.rows : []).filter((r) => r.date && r.date < todayIso);
    // 이전 수집기는 상태 목록에 ID가 없다. 이름이 유일한 경우에만 호환한다.
    const ambiguous = (c) => !c.campaignId && (list.filter((x) => x.name === c.name).length !== 1 ||
      new Set(rows.filter((r) => r.campaign === c.name && r.campaignId).map((r) => String(r.campaignId))).size > 1);
    if (ambiguous(baseline) || ambiguous(challenger) ||
      (baseline.campaignId && String(baseline.campaignId) === String(challenger.campaignId))) return { ready: false };
    const rowsOf = (c) => rows.filter((r) => c.campaignId ? String(r.campaignId) === String(c.campaignId) : r.campaign === c.name);
    const pair = [rowsOf(baseline), rowsOf(challenger)];
    const start = pair[1].filter((r) => gnum(r.impressions) > 0).map((r) => r.date).sort()[0] || null;
    const last = pair.flat().map((r) => r.date).sort().pop() || null;
    const coverage = comparisonCoverage(pair, (r) => r.date, start, todayIso);
    const build = (c, label) => {
      const sum = rowsOf(c).filter((r) => !start || r.date >= start).reduce((s, r) => ({ impressions: s.impressions + gnum(r.impressions), clicks: s.clicks + gnum(r.clicks), costMicros: s.costMicros + gnum(r.costMicros), conversions: s.conversions + gnum(r.conversions) }), { impressions: 0, clicks: 0, costMicros: 0, conversions: 0 });
      return googleRates({ ...googleCampaignInfo(c), ...sum, label, started: sum.impressions > 0, perConvMicros: sum.conversions > 0 ? sum.costMicros / sum.conversions : null });
    };
    const a = build(baseline, 'A'), b = build(challenger, 'B');
    const days = start && last ? daysBetween(start, last) + 1 : 0;
    const reviewDate = start ? addDays(start, GOOGLE_AB_MIN_DAYS) : null;
    const md = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${m}/${d}`; };
    let status, message;
    if (!b.started) { status = 'waiting'; message = `B안(${b.type})은 아직 광고가 나가지 않았어요. 첫 노출이 생긴 날부터 ${GOOGLE_AB_MIN_DAYS}일 동안 두 안을 같은 기간으로 비교해요.`; }
    else if (detail.truncated || pair.some((group) => new Set(group.map((r) => r.date)).size !== group.length)) {
      status = 'running';
      message = '자료가 일부만 들어왔거나 같은 날이 두 번 집계돼 판단을 보류해요.';
    } else if (coverage.missingDays) {
      status = 'running';
      message = `어제까지 두 안 모두 기록된 날은 ${coverage.completeDays}일이에요. ${coverage.missingDays}일치 기록이 불완전해 판단을 보류해요.`;
    } else if (coverage.completeDays < GOOGLE_AB_MIN_DAYS || Math.min(a.clicks, b.clicks) < GOOGLE_AB_MIN_CLICKS) {
      status = 'running';
      message = `비교 ${days}일째예요(${md(start)}부터). 2주가 지나고 두 안 모두 클릭 ${GOOGLE_AB_MIN_CLICKS}회와 목표 달성 ${GOOGLE_LOW_CONVERSIONS}건 이상이 필요해요. 지금은 A안 ${a.clicks}회, B안 ${b.clicks}회예요. 가장 빠른 판단일은 ${md(reviewDate)}이에요.`;
    } else if (Math.min(a.conversions, b.conversions) < GOOGLE_LOW_CONVERSIONS) {
      status = 'running';
      message = `두 안 모두 목표 달성이 ${GOOGLE_LOW_CONVERSIONS}건 이상 쌓일 때까지 판단을 보류해요.`;
    } else { status = 'ready'; message = `비교 ${days}일째로 판단할 수 있는 기간이에요. 목표 달성 한 건당 광고비를 비교해 보세요. 두 방식은 노출 대상이 달라 참고용으로만 보세요.`; }
    return { ready: true, ...coverage, a, b, start, last, days, reviewDate, status, message, minDays: GOOGLE_AB_MIN_DAYS, minClicks: GOOGLE_AB_MIN_CLICKS };
  }
  function googleCampaignView(detail) {
    const list = (Array.isArray(detail?.campaignStatus) ? detail.campaignStatus : []).filter((c) => c.status !== 'REMOVED');
    const rows = Array.isArray(detail?.rows) ? detail.rows : [];
    const campaigns = list.map((c) => {
      const mine = rows.filter((r) => r.campaign === c.name);
      const sum = mine.reduce((s, r) => ({ impressions: s.impressions + gnum(r.impressions), clicks: s.clicks + gnum(r.clicks), costMicros: s.costMicros + gnum(r.costMicros), conversions: s.conversions + gnum(r.conversions) }), { impressions: 0, clicks: 0, costMicros: 0, conversions: 0 });
      return googleRates({ ...googleCampaignInfo(c), ...sum, started: sum.impressions > 0 });
    });
    return { campaigns, comparable: campaigns.length >= 2 };
  }
  function googleStatusView(detail) {
    const campaigns = (Array.isArray(detail?.campaignStatus) ? detail.campaignStatus : []).filter((c) => c.status !== 'REMOVED');
    const c = campaigns[0] || null;
    const groups = Array.isArray(detail?.assetGroupStatus) ? detail.assetGroupStatus : [];
    const strengthKey = groups.map((g) => g.adStrength).find((s) => GOOGLE_STRENGTH[s]) || (Array.isArray(detail?.assetGroups) ? detail.assetGroups.map((g) => g.adStrength).find((s) => GOOGLE_STRENGTH[s]) : '');
    const region = googleRegionView(detail);
    const primary = c ? (c.status === 'PAUSED' ? GOOGLE_PRIMARY.PAUSED : GOOGLE_PRIMARY[c.primaryStatus] || null) : null;
    const conversions = (Array.isArray(detail?.conversionActions) ? detail.conversionActions : []).filter((a) => a.status !== 'REMOVED').map((a) => googleConversionName(a.name));
    return {
      adState: primary ? { label: primary[0], tone: primary[1] } : null,
      strength: strengthKey ? GOOGLE_STRENGTH[strengthKey] : '',
      budgetMicros: c && c.budgetMicros ? c.budgetMicros : null,
      bidding: c ? GOOGLE_BIDDING[c.bidding] || '' : '',
      regionCount: region.count, regionNames: region.names, wideArea: region.wide,
      conversions, campaignCount: campaigns.length, campaigns: campaigns.map(googleCampaignInfo),
      isAuto: Boolean(c && c.channel === 'PERFORMANCE_MAX'),
      themes: (Array.isArray(detail?.searchThemes) ? detail.searchThemes : []).filter((t) => typeof t === 'string' && t)
    };
  }
  // 문구 비교: 같은 종류(제목은 제목끼리)만 묶는다. 구글은 한 광고에 제목·설명·업체 이름을 함께 보여 주어 문구별 클릭이 같은 클릭에 겹쳐 잡히므로
  // 종류 안에서의 노출 비중과 종류 평균 클릭률 대비로만 본다. 노출이 적으면 판단하지 않고, 글자 없는 소재와 항상 함께 나가는 업체 이름은 비교하지 않는다.
  const GOOGLE_ASSET_MIN_IMPRESSIONS = 50;
  const GOOGLE_ASSET_COMPARE_FIELDS = ['HEADLINE', 'LONG_HEADLINE', 'DESCRIPTION', 'BUSINESS_NAME'];
  function googleAssetCompareView(detail) {
    const items = googleAssetView(detail).items.filter((i) => i.text && GOOGLE_ASSET_COMPARE_FIELDS.includes(i.field));
    const groups = GOOGLE_ASSET_COMPARE_FIELDS.map((field) => {
      const rows = items.filter((i) => i.field === field);
      if (!rows.length) return null;
      const impressions = rows.reduce((s, r) => s + r.impressions, 0), clicks = rows.reduce((s, r) => s + r.clicks, 0);
      const ctr = ratio(clicks, impressions), comparable = field !== 'BUSINESS_NAME' && rows.length >= 2;
      const list = rows.map((r) => {
        let verdict = '';
        if (comparable) verdict = r.impressions < GOOGLE_ASSET_MIN_IMPRESSIONS || ctr === null ? 'few' : r.ctr >= ctr * 1.2 ? 'high' : r.ctr <= ctr * 0.8 ? 'low' : 'same';
        return { ...r, share: ratio(r.impressions, impressions), verdict };
      }).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
      return { field, fieldName: googleFieldName(field), impressions, clicks, ctr, comparable, items: list };
    }).filter(Boolean);
    return { groups, minImpressions: GOOGLE_ASSET_MIN_IMPRESSIONS };
  }
  // ---------- 구글: 핵심 발견(규칙 기반, 외부 호출 없음) ----------
  // 임계값은 "적은 표본으로 단정하지 않기"가 기준이다. 숫자가 작으면 우연으로도 크게 흔들리므로 모두 보수적으로 잡았다.
  const GOOGLE_LOW_CLICKS = 100;       // 클릭이 이보다 적으면 어떤 비교도 아직 참고용이다(노출·클릭 비율의 오차가 크다).
  const GOOGLE_LOW_CONVERSIONS = 5;    // 목표 달성이 이보다 적으면 전환율·건당 비용이 한두 건에 좌우된다.
  const GOOGLE_NET_MIN_CLICKS = 10;    // 나간 곳별 비중은 클릭이 10회는 있어야 말할 수 있다.
  const GOOGLE_NET_DOMINANT = 0.5;     // 한 곳이 절반 이상이면 "몰려 있다"고 말한다.
  const GOOGLE_DEVICE_MIN_CLICKS = 20; // 기기별 비중은 클릭 20회 미만이면 말하지 않는다.
  const GOOGLE_DEVICE_DOMINANT = 0.6;  // 한 기기가 60% 이상일 때만 쏠림으로 본다.
  const GOOGLE_HOUR_MIN_CLICKS = 20;   // 24칸으로 나누므로 클릭 20회 미만이면 시간대 비교가 무의미하다.
  const GOOGLE_HOUR_PEAK_SHARE = 0.25; // 한 시간대가 25% 이상이어야 몰림이다(고르게 퍼지면 약 4%).
  const GOOGLE_TERM_MIN_IMPRESSIONS = 100; // 노출이 이보다 적으면 검색어 설명 비율을 따지지 않는다.
  const GOOGLE_TERM_LOW_COVERAGE = 0.5; // 검색어로 확인된 노출이 절반 미만이면 검색어만으로 이유를 알 수 없다.
  const GOOGLE_BUDGET_MIN_DAYS = 3;    // 첫날·둘째 날은 광고가 도는 중이라 예산 대비를 보지 않는다.
  const GOOGLE_BUDGET_LOW = 0.5;       // 예산의 절반도 못 쓰면 보이는 횟수가 적다는 신호.
  const GOOGLE_BUDGET_HIGH = 0.9;      // 거의 다 쓰면 예산이 한계일 수 있다.
  const GOOGLE_INSIGHT_MAX = 5;
  const GOOGLE_NET_SHORT = { SEARCH: '구글 검색', SEARCH_PARTNERS: '검색 제휴 사이트', CONTENT: '웹사이트·앱 광고', YOUTUBE: '유튜브', YOUTUBE_SEARCH: '유튜브 검색', YOUTUBE_WATCH: '유튜브', MAPS: '구글 지도', GMAIL: '지메일', DISCOVER: '추천 화면', MIXED: '구분 안 된 곳', GOOGLE_TV: '구글 TV' };
  const GOOGLE_NET_SEARCHY = ['SEARCH', 'SEARCH_PARTNERS', 'MAPS'];
  const GOOGLE_TONE_LABELS = { good: '좋은 소식', check: '확인 필요', info: '참고' };
  const shortName = (name) => String(name || '').replace(/\s*\(.*\)\s*$/, '');
  const clip = (text, n = 24) => (text.length > n ? `${text.slice(0, n)}…` : text);
  const pctText = (v) => `${Math.round(v * 100)}%`;
  function googleMoneyText(detail, micros) {
    const cur = /^[A-Z]{3}$/.test(detail?.currencyCode || '') ? detail.currencyCode : '';
    if (micros === null || micros === undefined || Number.isNaN(micros) || !cur) return '—';
    const v = Number(micros) / 1000000;
    return cur === 'KRW' ? `${Math.round(v).toLocaleString('ko-KR')}원` : `${v.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} ${cur}`;
  }
  const googleConvText = (v) => Number(Number(v || 0).toFixed(2)).toLocaleString('ko-KR');
  // 핵심 발견: { caution(표본 경고 한 줄 또는 ''), items: [{ id, tone, toneLabel, title, evidence, action, priority }] }. 값이 없으면 그 발견은 만들지 않는다.
  function googleInsights(detail) {
    const view = googleDetailView(detail);
    const t = view.totals;
    const money = (micros) => googleMoneyText(detail, micros);
    const int = (v) => Number(v).toLocaleString('ko-KR');
    const lowClicks = t.clicks < GOOGLE_LOW_CLICKS, lowConv = t.conversions < GOOGLE_LOW_CONVERSIONS;
    const items = [];
    const add = (id, tone, priority, title, evidence, action) => items.push({ id, tone, toneLabel: GOOGLE_TONE_LABELS[tone], priority, title, evidence, action });
    const hasData = t.impressions > 0 || t.clicks > 0;
    const caution = hasData && (lowClicks || lowConv) ? `아직 결론 내기엔 표본이 적어요. 클릭 ${int(t.clicks)}회, 목표 달성 ${googleConvText(t.conversions)}건이라 아래 내용은 참고만 해 주세요.` : '';

    // 1. 목표 달성(전화·길찾기 같은 행동)
    if (t.clicks > 0) {
      const sure = lowClicks ? ' 클릭이 적어서 아직 이상 신호라고 보긴 어려워요.' : '';
      if (t.conversions <= 0) {
        add('conversion', 'check', 10, `클릭 ${int(t.clicks)}회가 있었지만 목표 달성(전화·길찾기)은 0건이에요.`, `광고비 ${money(t.costMicros)}를 쓰는 동안 기록된 행동이 없어요.${sure}`, '전화·길찾기 버튼이 광고에서 이어지는 화면에서 눈에 잘 띄는지 확인해 보세요.');
      } else {
        const cv = googleConversionView(detail).items.filter((i) => i.conversions > 0);
        const parts = cv.map((i) => `${shortName(i.name)} ${googleConvText(i.conversions)}건`);
        const calls = detail?.extraMetrics ? gnum(detail.extraMetrics.phoneCalls) : null;
        const noCall = calls === 0 && cv.length > 0;
        const perConv = t.costMicros / t.conversions;
        const rate = t.conversions / t.clicks;
        add('conversion', lowConv ? 'info' : 'good', 8,
          noCall ? `전화 통화는 0건이고, ${parts.join('·') || `목표 달성 ${googleConvText(t.conversions)}건`}이 기록됐어요.` : `클릭 ${int(t.clicks)}회 중 ${googleConvText(t.conversions)}건이 목표 달성(전화·길찾기 같은 행동)으로 이어졌어요.`,
          `클릭 대비 ${(rate * 100).toFixed(1)}%, 한 건당 광고비 ${money(perConv)}.${lowConv ? ' 건수가 적어 우연일 수 있어요.' : ''}`,
          noCall ? '전화 문의를 원하면 광고 문구나 소개 화면에서 전화 버튼이 눈에 띄는지 확인해 보세요.' : "어떤 행동이 많은지 '목표 달성과 비용'에서 확인해 보세요.");
      }
    }

    // 2. 클릭이 어디서 오나
    const nets = (Array.isArray(detail?.networks) ? detail.networks : []).filter((n) => n && n.name && (gnum(n.impressions) || gnum(n.clicks)));
    const netClicks = nets.reduce((s, n) => s + gnum(n.clicks), 0), netCost = nets.reduce((s, n) => s + gnum(n.costMicros), 0);
    if (netClicks >= GOOGLE_NET_MIN_CLICKS) {
      const top = [...nets].sort((a, b) => gnum(b.clicks) - gnum(a.clicks))[0];
      const share = gnum(top.clicks) / netClicks, name = GOOGLE_NET_SHORT[top.name] || '구분 안 된 곳';
      const searchy = GOOGLE_NET_SEARCHY.includes(top.name);
      const costShare = netCost ? ` 광고비는 ${pctText(gnum(top.costMicros) / netCost)}가 여기서 쓰였어요.` : '';
      const title = share >= GOOGLE_NET_DOMINANT ? `클릭의 ${pctText(share)}가 ${name}에서 나왔어요.` : `클릭이 여러 곳에 나뉘어 있고, ${name}이 ${pctText(share)}로 가장 많아요.`;
      add('network', searchy ? 'info' : 'check', searchy ? 5 : 7, title, `${name} 클릭 ${int(gnum(top.clicks))}회 / 전체 ${int(netClicks)}회.${costShare}`,
        searchy ? '검색·지도는 필요해서 찾는 분이 많은 곳이에요. 이 흐름이 이어지는지 지켜보세요.' : "검색·지도가 아닌 곳의 클릭은 무심코 누른 것일 수 있어요. '목표 달성과 비용'에서 행동으로 이어졌는지 비교해 보세요.");
    }

    // 2-1. 목표 달성(전화·길찾기)이 어느 곳에서 났나 — 곳별 전환 수를 서버가 준 경우에만
    const nc = googleNetworkConversionView(detail);
    if (nc.known && nc.totalConversions > 0) {
      const hits = nc.items.filter((i) => i.conversions > 0).sort((a, b) => b.conversions - a.conversions);
      const lead = hits[0];
      const actionText = (i) => (i.actions.length ? `(${i.actions.map((a) => `${a.name} ${googleConvText(a.conversions)}건`).join(', ')})` : '');
      const title = hits.length === 1 ? `목표 달성 ${googleConvText(nc.totalConversions)}건은 모두 ${lead.short}에서 나왔어요.` : `목표 달성은 ${hits.slice(0, 3).map((i) => `${i.short} ${googleConvText(i.conversions)}건`).join(', ')}이에요.`;
      const evidence = `${lead.short} 클릭 ${int(lead.clicks)}회 중 ${googleConvText(lead.conversions)}건${actionText(lead)}, 클릭 대비 ${(lead.rate * 100).toFixed(1)}%, 한 건당 광고비 ${money(lead.perConvMicros)}.`;
      const few = nc.totalConversions < GOOGLE_LOW_CONVERSIONS;
      add('netconv', 'info', 7.5, title, evidence, few ? '건수가 적어요. 곳마다 몇 건씩 더 쌓이면 어디에 광고비를 쓸지 판단할 수 있어요.' : '목표 달성이 많이 난 곳에 광고가 계속 나가는지 지켜보세요.');
    }

    // 3. 캠페인 상태·예산
    const camps = googleCampaignView(detail).campaigns;
    const idle = camps.filter((c) => !c.started);
    if (idle.length) {
      const names = idle.slice(0, 2).map((c) => `"${clip(c.name, 20)}"`).join(', ') + (idle.length > 2 ? ` 외 ${idle.length - 2}개` : '');
      add('idle', 'check', 6, `캠페인 ${names}에는 아직 광고가 나가지 않았어요.`, `상태: ${[...new Set(idle.map((c) => (c.state ? c.state.label : '상태 확인 중')))].join(', ')}.`, "'심사 중'이면 기다려 보시고, 오래 계속되면 구글 광고에서 승인 여부를 확인하세요.");
    }
    const budgeted = camps.filter((c) => c.started && c.budgetMicros && !(c.state && c.state.label === '일시중지'));
    const budgetSum = budgeted.reduce((s, c) => s + Number(c.budgetMicros), 0);
    if (budgetSum && view.days.length >= GOOGLE_BUDGET_MIN_DAYS) {
      const spent = budgeted.reduce((s, c) => s + c.costMicros, 0) / view.days.length;
      const ratioUsed = spent / budgetSum;
      const base = `하루 예산 ${money(budgetSum)} 중 하루 평균 ${money(spent)}(${pctText(ratioUsed)})를 썼어요.`;
      if (ratioUsed < GOOGLE_BUDGET_LOW) add('budget', 'check', 6, base, `예산의 절반도 쓰지 못했어요(최근 ${view.days.length}일 평균).`, '예산보다 적게 나가는 건 광고가 보이는 횟수가 적다는 뜻일 수 있어요. 노출 지역과 문구를 확인해 보세요.');
      else if (ratioUsed >= GOOGLE_BUDGET_HIGH) add('budget', 'info', 3, base, '예산을 거의 다 쓰고 있어요.', '효과를 확인한 뒤에 예산을 늘릴지 정하세요.');
    }

    // 4. 검색어가 클릭 이유를 얼마나 설명하나
    const hasTermList = Array.isArray(detail?.searchTerms) || Array.isArray(detail?.campaignSearchTerms);
    if (hasTermList && t.impressions >= GOOGLE_TERM_MIN_IMPRESSIONS) {
      const termImp = view.searchTerms.reduce((s, k) => s + k.impressions, 0);
      const coverage = Math.min(1, termImp / t.impressions);
      if (coverage < GOOGLE_TERM_LOW_COVERAGE) {
        add('terms', 'info', 4, `검색어로 확인된 노출은 전체의 ${pctText(coverage)}뿐이에요. 검색어로는 클릭 이유를 알 수 없어요.`, `전체 노출 ${int(t.impressions)}회 중 검색어가 확인된 노출은 ${int(Math.min(termImp, t.impressions))}회예요.`, "구글이 일부 검색어를 알려 주지 않아요. '어떤 말·문구에 반응했나'의 검색어는 참고로만 보세요.");
      } else {
        const hit = [...view.searchTerms].sort((a, b) => b.clicks - a.clicks)[0];
        add('terms', 'info', 2, `검색어로 전체 노출의 ${pctText(coverage)}를 확인할 수 있어요.`, hit && hit.clicks ? `클릭이 가장 많은 말은 "${clip(hit.label)}"(${int(hit.clicks)}회)예요.` : '아직 클릭이 난 검색어는 없어요.', "클릭이 난 말과 클릭 없는 말을 '어떤 말·문구에 반응했나'에서 비교해 보세요.");
      }
    }

    // 5. 기기·시간대 쏠림
    const devClicks = view.devices.reduce((s, d) => s + d.clicks, 0);
    if (devClicks >= GOOGLE_DEVICE_MIN_CLICKS) {
      const top = [...view.devices].sort((a, b) => b.clicks - a.clicks)[0];
      const share = top.clicks / devClicks;
      if (share >= GOOGLE_DEVICE_DOMINANT) add('device', 'info', 3, `클릭의 ${pctText(share)}가 ${top.name}에서 나왔어요.`, `${top.name} 클릭 ${int(top.clicks)}회 / 전체 ${int(devClicks)}회.`, top.name === '휴대폰' ? '휴대폰 화면에서 전화·길찾기 버튼이 잘 보이는지 확인해 보세요.' : "기기별 차이는 '클릭은 어디서·언제 오나'에서 확인해 보세요.");
    }
    const hourClicks = view.hours.reduce((s, h) => s + h.clicks, 0);
    if (hourClicks >= GOOGLE_HOUR_MIN_CLICKS) {
      const peak = view.hours.reduce((best, h) => (h.clicks > best.clicks ? h : best), view.hours[0]);
      const share = peak.clicks / hourClicks;
      if (share >= GOOGLE_HOUR_PEAK_SHARE) add('hour', 'info', 2, `클릭은 ${hourWords(peak.hour)}대에 가장 많았어요(전체의 ${pctText(share)}).`, `그 시간대 클릭 ${int(peak.clicks)}회 / 전체 ${int(hourClicks)}회. 아직은 참고만 하세요.`, '이 시간대에 전화·길찾기가 실제로 늘었는지 지켜보세요.');
    }

    // 6. 문구 비교(같은 종류끼리만, 노출이 모자라면 보류)
    const cmp = googleAssetCompareView(detail);
    const judged = cmp.groups.filter((g) => g.comparable).flatMap((g) => g.items.filter((i) => i.verdict === 'high' || i.verdict === 'low').map((i) => ({ ...i, fieldName: g.fieldName })));
    const comparableGroups = cmp.groups.filter((g) => g.comparable);
    if (judged.length) {
      const high = judged.filter((i) => i.verdict === 'high').sort((a, b) => b.impressions - a.impressions)[0];
      const low = judged.filter((i) => i.verdict === 'low').sort((a, b) => b.impressions - a.impressions)[0];
      const lines = [];
      if (high) lines.push(`${high.fieldName} "${clip(high.text)}"의 클릭률은 같은 종류 평균보다 높게 나왔어요(클릭률 ${pctText(high.ctr)}).`);
      if (low) lines.push(`${low.fieldName} "${clip(low.text)}"의 클릭률은 평균보다 낮게 나왔어요(클릭률 ${pctText(low.ctr)}).`);
      add('assets', 'info', 4, lines[0], lines.slice(1).join(' ') || `노출 ${int(cmp.minImpressions)}회 이상 쌓인 문구끼리만 비교했어요.`, '아직 참고용이에요. 노출이 더 쌓인 뒤에도 같은 경향이면 문구를 바꿔 보세요.');
    } else if (comparableGroups.length) {
      add('assets', 'info', 1, '문구 비교는 아직 판단하기 일러요.', `노출이 ${int(cmp.minImpressions)}회 미만인 문구가 많아요.`, '노출이 더 쌓일 때까지 문구는 그대로 두고 기다려 보세요.');
    }

    items.sort((a, b) => b.priority - a.priority);
    return { caution, items: items.slice(0, GOOGLE_INSIGHT_MAX), lowSample: Boolean(caution) };
  }

  // 묶음 제목 옆에 보여 줄 한 줄 요약(그 묶음에서 가장 중요한 숫자 하나). 값이 없으면 "아직 기록이 없어요".
  function googleSectionSummaries(detail) {
    const view = googleDetailView(detail), t = view.totals;
    const money = (m) => googleMoneyText(detail, m);
    const empty = '아직 기록이 없어요.';
    const nets = (Array.isArray(detail?.networks) ? detail.networks : []).filter((n) => n && n.name && gnum(n.clicks) > 0);
    const netClicks = nets.reduce((s, n) => s + gnum(n.clicks), 0);
    let where = empty;
    if (netClicks) { const top = [...nets].sort((a, b) => gnum(b.clicks) - gnum(a.clicks))[0]; where = `클릭 ${netClicks.toLocaleString('ko-KR')}회 중 ${pctText(gnum(top.clicks) / netClicks)}가 ${GOOGLE_NET_SHORT[top.name] || '구분 안 된 곳'}에서 나왔어요.`; }
    else if (view.summary) where = view.summary;
    const ncSum = googleNetworkConversionView(detail);
    if (ncSum.known && netClicks && ncSum.totalConversions > 0) {
      const hits = ncSum.items.filter((i) => i.conversions > 0).sort((a, b) => b.conversions - a.conversions);
      where += hits.length === 1 ? ` 목표 달성 ${googleConvText(ncSum.totalConversions)}건은 모두 ${hits[0].short}에서 나왔어요.` : ` 목표 달성은 ${hits.slice(0, 2).map((i) => `${i.short} ${googleConvText(i.conversions)}건`).join(', ')}이에요.`;
    }
    const hit = view.searchTerms.filter((k) => k.clicks > 0).length;
    let words = empty;
    if (view.searchTerms.length) words = `검색어 ${view.searchTerms.length.toLocaleString('ko-KR')}개 중 클릭이 난 말은 ${hit.toLocaleString('ko-KR')}개예요.`;
    else { const texts = googleAssetView(detail).items.filter((i) => i.text).length; if (texts) words = `광고 문구 ${texts.toLocaleString('ko-KR')}개를 쓰고 있어요.`; }
    const conversion = t.conversions > 0 ? `목표 달성 ${googleConvText(t.conversions)}건, 한 건당 광고비 ${money(t.costMicros / t.conversions)}.` : t.clicks > 0 ? '목표 달성은 아직 0건이에요.' : empty;
    // 아직 노출이 없는 새 캠페인도 개수에 센다(실적 줄이 없어도 상태 목록에는 있다).
    const n = Math.max(view.campaigns.length, googleCampaignView(detail).campaigns.length);
    const campaign = n ? `캠페인 ${n.toLocaleString('ko-KR')}개, 광고비 합계 ${money(t.costMicros)}.` : empty;
    return { where, words, conversion, campaign };
  }

  // 검색어 정렬: 클릭 많은 순 / 노출 많은 순 / 보였는데 클릭 없는 말. 검색 캠페인의 검색어와 합친다.
  const GOOGLE_TERM_SORTS = [{ value: 'clicks', label: '클릭 많은 순' }, { value: 'impressions', label: '노출 많은 순' }, { value: 'noclick', label: '보였는데 클릭 없음' }];
  function googleTermsView(terms, sort) {
    const list = terms.filter((t) => t.label);
    if (sort === 'noclick') return list.filter((t) => t.impressions > 0 && !t.clicks).sort((a, b) => b.impressions - a.impressions);
    if (sort === 'impressions') return [...list].sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
    return [...list].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  }

  // ---------- 당근 자세히 보기(검색어·시간대) ----------
  const DETAIL_SORTS = {
    impressions: (a, b) => b.impressions - a.impressions || b.clicks - a.clicks,
    clicks: (a, b) => b.clicks - a.clicks || b.impressions - a.impressions
  };
  // rows: daangn_ad_detail 줄. sort는 impressions·clicks·noclick(보였는데 클릭이 없는 검색어).
  function daangnDetailView(rows, range, sort) {
    const used = rows.filter((row) => row.perf_date >= range.from && row.perf_date <= range.to && (Number(row.impressions) || Number(row.clicks)));
    const sums = (kind) => {
      const map = new Map();
      used.filter((row) => row.kind === kind).forEach((row) => {
        const item = map.get(row.label) || { label: row.label, impressions: 0, clicks: 0, spend: 0 };
        ['impressions', 'clicks', 'spend'].forEach((key) => { item[key] += Number(row[key]) || 0; });
        map.set(row.label, item);
      });
      return map;
    };
    const keywords = [...sums('keyword').values()]
      .filter((item) => sort !== 'noclick' || !item.clicks)
      .sort(DETAIL_SORTS[sort] || DETAIL_SORTS.impressions)
      .map((item) => ({ ...item, ctr: ratio(item.clicks, item.impressions) }));
    const byHour = sums('hour');
    const hours = byHour.size ? Array.from({ length: 24 }, (_, hour) => { const found = byHour.get(String(hour)); return { hour, impressions: found?.impressions || 0, clicks: found?.clicks || 0 }; }) : [];
    return { keywords, hours, through: used.reduce((last, row) => (!last || row.perf_date > last ? row.perf_date : last), null) };
  }

  // ---------- 지역 실험: (집행 지역 전후 변화) - (비교 지역 전후 변화) ----------
  function metricSales(sales, region, from, to, metric) {
    return sales.filter((sale) => {
      if (sale.region !== region || sale.sale_date < from || sale.sale_date > to) return false;
      if (metric === 'ad_code_sales') return AD_PLATFORMS.includes(sale.platform) && sale.confidence === 'direct';
      return true;
    });
  }
  function metricValue(list, metric) {
    const sum = list.reduce((acc, sale) => acc + (Number(sale.amount) || 0), 0);
    if (metric === 'visits') return list.length;
    if (metric === 'avg_ticket') return list.length ? sum / list.length : 0;
    return sum;
  }
  const METRIC_LABELS = { sales: '매출', visits: '방문건수', avg_ticket: '객단가', ad_code_sales: '광고코드 매출' };

  function experimentResult(experiment, sales, todayIso) {
    const metric = experiment.metric || 'sales';
    if (!experiment.control_region) return { ok: false, reason: '비교 지역을 정해야 계산할 수 있어요.' };
    if (experiment.control_region === experiment.test_region) return { ok: false, reason: '집행 지역과 비교 지역이 같아요.' };
    if (experiment.start_date > todayIso) return { ok: false, reason: '아직 시작 전이라 계산할 수 없어요.' };
    const end = experiment.end_date < todayIso ? experiment.end_date : todayIso;
    const days = daysBetween(experiment.start_date, end) + 1;
    const beforeTo = addDays(experiment.start_date, -1);
    const beforeFrom = addDays(experiment.start_date, -days);
    const cells = {
      testBefore: metricSales(sales, experiment.test_region, beforeFrom, beforeTo, metric),
      testAfter: metricSales(sales, experiment.test_region, experiment.start_date, end, metric),
      controlBefore: metricSales(sales, experiment.control_region, beforeFrom, beforeTo, metric),
      controlAfter: metricSales(sales, experiment.control_region, experiment.start_date, end, metric)
    };
    const names = { testBefore: `${experiment.test_region} 시작 전`, testAfter: `${experiment.test_region} 시작 후`, controlBefore: `${experiment.control_region} 시작 전`, controlAfter: `${experiment.control_region} 시작 후` };
    const lacking = Object.keys(cells).filter((key) => cells[key].length < MIN_SALES_PER_WINDOW);
    if (lacking.length) {
      return { ok: false, reason: `${METRIC_LABELS[metric]} 기록이 부족해요: ${lacking.map((key) => `${names[key]} ${cells[key].length}건`).join(', ')} (구간마다 ${MIN_SALES_PER_WINDOW}건 이상 필요). 판매 화면에서 유입지역을 입력하면 쌓여요.` };
    }
    const value = Object.fromEntries(Object.keys(cells).map((key) => [key, metricValue(cells[key], metric)]));
    return {
      ok: true, metric, days, window: { from: experiment.start_date, to: end }, beforeWindow: { from: beforeFrom, to: beforeTo },
      ...value, incremental: (value.testAfter - value.testBefore) - (value.controlAfter - value.controlBefore)
    };
  }

  // 상단 "추정 증분 매출·증분 ROAS": 금액 지표(매출·광고코드 매출) 실험 중 계산 가능한 것만 합친다.
  function kpiIncremental(experiments, sales, adRows, todayIso) {
    let incremental = 0; let spend = 0; let count = 0;
    experiments.forEach((experiment) => {
      if (!['sales', 'ad_code_sales'].includes(experiment.metric || 'sales')) return;
      const result = experimentResult(experiment, sales, todayIso);
      if (!result.ok) return;
      count += 1; incremental += result.incremental;
      spend += summarize(filterRows(adRows, { from: result.window.from, to: result.window.to, region: experiment.test_region, platform: experiment.platform || '', campaign: experiment.campaign_name || '' })).spend;
    });
    if (!count) return { state: 'not_ready' };
    return { state: 'ok', incremental, spend, roas: ratio(incremental, spend), count };
  }


  // 매출 시각(KST "HH:MM")이 어느 시간대인지. 광고 시간대 밖(영업 외)은 null.
  function slotOfTime(hhmm) {
    const match = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;
    const minutes = Number(match[1]) * 60 + Number(match[2]);
    if (minutes >= 540 && minutes < 720) return 'morning';
    if (minutes >= 720 && minutes < 840) return 'lunch';
    if (minutes >= 840 && minutes < 1020) return 'afternoon';
    if (minutes >= 1020 && minutes <= 1230) return 'evening';
    return null;
  }

  // 표의 "판단 상태": 단정하지 않고 관찰 상태만 알려 준다.
  function judgeStatus(group) {
    if (!group.spend) return { id: 'none', label: '광고 없음' };
    if (group.conversions === 0 && group.spend >= NO_CONVERSION_SPEND) return { id: 'nocv', label: '전환 확인 필요' };
    if (group.conversions < MIN_SAMPLE) return { id: 'sample', label: '표본 적음 · 관찰 중' };
    const roas = ratio(group.directRevenue || 0, group.spend);
    if (roas !== null && roas >= 3) return { id: 'good', label: '효율 좋아 보임' };
    if (roas !== null && roas < 1) return { id: 'low', label: '효율 낮아 보임' };
    return { id: 'normal', label: '보통' };
  }

  // 실험 구간의 하루별 증분 매출 추정: (집행 지역 그날 값 - 전 구간 하루 평균) - (비교 지역 그날 값 - 전 구간 하루 평균). 합하면 전체 증분 매출과 같다.
  function experimentDailyIncremental(experiment, sales, todayIso) {
    const metric = experiment.metric || 'sales';
    if (!['sales', 'ad_code_sales'].includes(metric)) return null;
    const result = experimentResult(experiment, sales, todayIso);
    if (!result.ok) return null;
    const baseTest = result.testBefore / result.days;
    const baseControl = result.controlBefore / result.days;
    const out = [];
    for (let i = 0; i < result.days; i += 1) {
      const date = addDays(result.window.from, i);
      const test = metricValue(metricSales(sales, experiment.test_region, date, date, metric), metric);
      const control = metricValue(metricSales(sales, experiment.control_region, date, date, metric), metric);
      out.push({ date, value: (test - baseTest) - (control - baseControl) });
    }
    return out;
  }

  // ---------- 관찰 문장(단정·추천·보장 표현을 쓰지 않는다) ----------
  const won = (value) => `${Math.round(value).toLocaleString('ko-KR')}원`;
  function buildInsights(groups, { label = '항목' } = {}) {
    if (!groups.length) return [];
    const total = groups.reduce((acc, g) => ({ clicks: acc.clicks + g.clicks, impressions: acc.impressions + g.impressions, conversions: acc.conversions + g.conversions }), { clicks: 0, impressions: 0, conversions: 0 });
    const overallCtr = ratio(total.clicks, total.impressions);
    const overallConv = ratio(total.conversions, total.clicks);
    const out = [];
    groups.forEach((g) => {
      if (g.spend >= NO_CONVERSION_SPEND && g.conversions === 0 && g.clicks >= 20) {
        out.push({ type: 'nocv', key: g.key, text: `${g.key}: 광고비 ${won(g.spend)}을 썼지만 확인된 전환이 없습니다. 전환 입력이 빠졌는지 먼저 확인해 보세요.` });
      }
      const conv = ratio(g.conversions, g.clicks);
      if (overallCtr && overallConv && g.clicks >= 50 && g.ctr >= overallCtr * 1.5 && conv !== null && conv < overallConv * 0.5) {
        out.push({ type: 'ctr', key: g.key, text: `${g.key}: 클릭률은 높지만 클릭 대비 전환은 전체 평균보다 낮게 나타납니다. ${label}의 내용과 연결되는 안내를 함께 살펴볼 만합니다.` });
      }
      const direct = ratio(g.directRevenue, g.spend);
      const small = g.conversions > 0 && g.conversions < MIN_SAMPLE;
      if (direct !== null && direct >= 3) {
        out.push(small
          ? { type: 'sample', key: g.key, text: `${g.key}: 광고비 대비 직접 매출이 높지만 표본이 ${g.conversions}건이므로 2주 추가 관찰이 필요합니다.` }
          : { type: 'good', key: g.key, text: `${g.key}: 광고비 대비 직접 매출이 높게 나타납니다(직접 ROAS ${direct.toFixed(1)}배).` });
      } else if (small) {
        out.push({ type: 'sample', key: g.key, text: `${g.key}: 확인된 전환이 ${g.conversions}건뿐이라 표본이 ${g.conversions}건이므로 2주 추가 관찰이 필요합니다.` });
      }
    });
    return out;
  }

  // ---------- CSV ----------
  const COLUMN_ALIASES = {
    perf_date: ['date', '날짜', '일자', 'perf_date'],
    platform: ['platform', '매체'],
    campaign_name: ['campaign_name', '캠페인명', '캠페인'],
    ad_group_name: ['ad_group_name', '광고그룹', '광고그룹명'],
    creative_or_keyword: ['creative_or_keyword', '소재/키워드', '소재', '키워드', '소재키워드'],
    target_region: ['target_region', '지역', '타겟지역'],
    time_slot: ['time_slot', '시간대'],
    impressions: ['impressions', '노출수', '노출'],
    clicks: ['clicks', '클릭수', '클릭'],
    spend: ['spend', '광고비'],
    inquiries: ['inquiries', '문의수', '문의'],
    calls: ['calls', '전화클릭', '전화클릭수', '전화'],
    directions: ['directions', '길찾기', '길찾기클릭', '길찾기클릭수'],
    coupon_uses: ['coupon_uses', '쿠폰사용', '쿠폰사용수'],
    conversions: ['conversions', '전환수', '전환'],
    memo: ['memo', '메모']
  };
  const REQUIRED_COLUMNS = [['perf_date', '날짜'], ['platform', '매체'], ['campaign_name', '캠페인명'], ['target_region', '지역']];
  const NUMBER_COLUMNS = [['impressions', '노출수'], ['clicks', '클릭수'], ['spend', '광고비'], ['inquiries', '문의수'], ['calls', '전화클릭'], ['directions', '길찾기'], ['coupon_uses', '쿠폰사용'], ['conversions', '전환수']];
  const PLATFORM_INPUT = { 네이버: 'naver', '네이버 검색광고': 'naver', 네이버검색광고: 'naver', naver: 'naver', 당근: 'daangn', 당근마켓: 'daangn', daangn: 'daangn' };
  const SLOT_INPUT = { '': 'all', 전체: 'all', all: 'all', 오전: 'morning', morning: 'morning', 점심: 'lunch', lunch: 'lunch', 오후: 'afternoon', afternoon: 'afternoon', 저녁: 'evening', evening: 'evening', 주말: 'weekend', weekend: 'weekend' };

  function parseCsvRecords(text) {
    const source = String(text).replace(/^﻿/, '');
    const records = []; let cells = []; let cell = ''; let quoted = false; let line = 1; let startLine = 1; let hasContent = false;
    const endCell = () => { cells.push(cell); cell = ''; };
    const endRecord = () => { endCell(); if (hasContent || cells.some((value) => value.trim() !== '')) records.push({ line: startLine, cells }); cells = []; hasContent = false; };
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (quoted) {
        if (ch === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
        else if (ch === '"') quoted = false;
        else { cell += ch; if (ch === '\n') line += 1; }
      } else if (ch === '"') { quoted = true; hasContent = true; }
      else if (ch === ',') { endCell(); hasContent = true; }
      else if (ch === '\r') { /* \n에서 처리 */ }
      else if (ch === '\n') { endRecord(); line += 1; startLine = line; }
      else { cell += ch; hasContent = true; }
    }
    if (cell !== '' || cells.length) endRecord();
    return records;
  }

  function normalizeDate(value) {
    const match = String(value).trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
    if (!match) return null;
    const iso = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
    return isRealDate(iso) ? iso : null;
  }

  function rowKey(row) {
    return [row.perf_date, row.platform, row.campaign_name, row.ad_group_name || '', row.creative_or_keyword || '', row.target_region, row.time_slot || 'all'].join('|');
  }

  function parseAdCsv(text) {
    const records = parseCsvRecords(text);
    if (!records.length) return { rows: [], errors: [], fatal: '파일이 비어 있어요. 머리글이 있는 CSV 파일을 올려 주세요.' };
    const normalizeHeader = (value) => String(value).trim().toLowerCase().replace(/\s+/g, '');
    const lookup = new Map();
    Object.entries(COLUMN_ALIASES).forEach(([field, names]) => names.forEach((name) => lookup.set(normalizeHeader(name), field)));
    const index = {};
    records[0].cells.forEach((header, position) => { const field = lookup.get(normalizeHeader(header)); if (field && index[field] === undefined) index[field] = position; });
    const missing = REQUIRED_COLUMNS.filter(([field]) => index[field] === undefined).map(([, name]) => name);
    if (missing.length) return { rows: [], errors: [], fatal: `필수 열이 없어요: ${missing.join(', ')}. 템플릿을 내려받아 같은 열 이름을 써 주세요.` };
    const rows = []; const errors = []; const seen = new Set();
    records.slice(1).forEach(({ line, cells }) => {
      const get = (field) => (index[field] === undefined ? '' : String(cells[index[field]] ?? '').trim());
      const fail = (reason) => errors.push({ line, reason });
      const perf_date = normalizeDate(get('perf_date'));
      if (!perf_date) return fail('날짜를 읽을 수 없어요(예: 2026-11-20)');
      const platform = PLATFORM_INPUT[get('platform').toLowerCase()] || PLATFORM_INPUT[get('platform')];
      if (!platform) return fail('매체는 네이버 또는 당근만 쓸 수 있어요');
      const campaign_name = get('campaign_name');
      if (!campaign_name) return fail('캠페인명이 비어 있어요');
      const target_region = get('target_region');
      if (!DB_REGIONS.includes(target_region)) return fail(`지역을 확인해 주세요(${DB_REGIONS.join('·')})`);
      const slotText = get('time_slot').toLowerCase();
      const time_slot = SLOT_INPUT[slotText] || SLOT_INPUT[get('time_slot')];
      if (!time_slot) return fail('시간대는 전체·오전·점심·오후·저녁·주말 중에서 써 주세요');
      const numbers = {};
      for (const [field, name] of NUMBER_COLUMNS) {
        const raw = get(field).replace(/,/g, '');
        if (raw === '') { numbers[field] = 0; continue; }
        if (!/^\d+$/.test(raw)) return fail(`${name}은 0 이상의 숫자(정수)로 써 주세요`);
        numbers[field] = Number(raw);
      }
      if (numbers.impressions > 0 && numbers.clicks > numbers.impressions) return fail('클릭수가 노출수보다 많아요');
      const row = {
        perf_date, platform, campaign_name, ad_group_name: get('ad_group_name'), creative_or_keyword: get('creative_or_keyword'),
        target_region, time_slot, ...numbers, source_type: 'csv', memo: get('memo') || null
      };
      const key = rowKey(row);
      if (seen.has(key)) return fail('파일 안에서 중복된 줄이에요(날짜·매체·캠페인·그룹·소재·지역·시간대가 같아요)');
      seen.add(key);
      rows.push(row);
    });
    return { rows, errors, fatal: null };
  }

  const CSV_TEMPLATE = '날짜,매체,캠페인명,광고그룹,소재/키워드,지역,시간대,노출수,클릭수,광고비,문의수,전화클릭,길찾기,쿠폰사용,전환수,메모\r\n' +
    '2026-11-20,네이버,겨울 접종 안내,기본 그룹,강아지 접종,하남시,점심,1000,50,25000,2,1,3,0,2,예시 줄(지우고 쓰세요)\r\n';

  function classifyRows(rows, existingKeys) {
    const created = []; const updated = [];
    rows.forEach((row) => (existingKeys.has(rowKey(row)) ? updated : created).push(row));
    return { created, updated };
  }

  return {
    REGIONS, EXTRA_REGIONS, DB_REGIONS, PLATFORM_LABELS, SLOT_LABELS, METRIC_LABELS, MIN_SALES_PER_WINDOW, MIN_SAMPLE, CSV_TEMPLATE, rankRegions, previousCovered, periodBuckets, chartEnd, regionPeriods, creativeName, abCompare, abPeriods, naverDetailView, naverRange, dailySeries, daangnDetailView, googleDetailView, googleRegionView, googleAbView, googleAssetView, googleCombinationView, googleNetworkView, googleConversionView, googleExtraView, googleAudienceView, googleStatusView, googleCampaignView, googleAbTestView, googleAssetCompareView, googleNetworkConversionView, googleInsights, googleSectionSummaries, GOOGLE_LOW_CLICKS, GOOGLE_LOW_CONVERSIONS, googleTermsView, googleRates, googleRegionName, googleFieldName, GOOGLE_AB_TARGET, GOOGLE_TERM_SORTS, GOOGLE_REGION_TILES,
    platformLabel, slotLabel, addDays, daysBetween, isWeekend, ratio, resolveRange, previousRange, filterRows, summarize, compare, 
    directMetrics, groupSummaries, experimentResult, kpiIncremental, slotOfTime, judgeStatus, experimentDailyIncremental, buildInsights, parseAdCsv, rowKey, classifyRows
  };
});
