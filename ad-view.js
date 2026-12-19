// 광고 효율 화면(관리자 전용). 계산은 ad-core.js, 연동 인터페이스는 ad-api.js, 서버 요청은 app.js의 api()/apiAll()을 쓴다.
// 고객 이름·전화번호는 읽지도 저장하지도 않는다. 광고 API 키는 이 파일에 없다(docs/ad-efficiency.md 참고).
(function () {
  'use strict';
  const Ad = window.AdCore;
  const $ = (selector) => document.querySelector(selector);

  const state = {
    loaded: false, loading: false, loadError: false,
    real: { ads: [], sales: [], experiments: [], daangn: [], changes: [], kakao: { daily: [], place: [], area: [], age: [], reaction: [], failed: false } },
    filters: { period: '30d', from: '', to: '', platform: 'naver' },
    regionSort: 'clicks', regionTrend: 'impressions', abStart: '', abRound: 'r2', abCustom: null, abConfigOpen: false,
    daangn: { sort: 'impressions', all: false }, daangnLive: { loading: false, at: 0, rows: null, error: false, tried: false }, naver: { connected: false, key: '', loading: false, result: null, request: 0 }, google: { key: '', request: 0, loading: false, result: null }, started: false
  };
  const data = () => state.real;
  // 당근 A/B 테스트 회차 기록. 기본은 현재 진행 중인 2차이며, 화면에서 '비교 광고 바꾸기'로 바로 바꿀 수 있다.
  const DAANGN_AB_ROUNDS = [
    {
      key: 'r2', round: 2, status: 'active', label: '2차 진행 중 · 12/16~', target: 300, defaultStart: '2026-12-16',
      copyNote: '12/15 16:56 이전 실적은 문구 변경 전이라 합산하지 않아요.',
      ads: [
        { id: '1796124748222141000', label: 'A', role: 'A · 유지안 (1차 승자)', title: '동물약국, 건강 부담 덜어드려요', keep: true },
        { id: '1797147933715515000', label: 'B', role: 'B · 새 도전안 (2차)', title: '강아지가 자꾸 긁어서 걱정되시나요?' }
      ]
    },
    {
      key: 'r1', round: 1, status: 'done', label: '1차 완료 · 12/3~12/13', target: 300, from: '2026-12-03', to: '2026-12-13',
      summary: '1차 완료 (12/3 ~ 12/13) · "동물약국, 건강 부담 덜어드려요"가 노출·클릭 모두 앞서 2차 기준안으로 유지했어요.',
      ads: [
        { id: '1765506157525343000', label: 'A', role: '종료됨 (OFF)', title: '강동구 굽은다리역 반려동물 약국', outcome: 'loser' },
        { id: '1796124748222141000', label: 'B', role: '✓ 승리 · 유지됨', title: '동물약국, 건강 부담 덜어드려요', outcome: 'winner' }
      ]
    }
  ];
  const AB_CUSTOM_KEY = 'ad-daangn-ab-custom-v1';
  const loadCustomAb = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(AB_CUSTOM_KEY) || 'null');
      if (parsed && Array.isArray(parsed.ads) && parsed.ads.length === 2 && parsed.ads[0].id && parsed.ads[1].id) return parsed;
    } catch { /* 저장 불가 시 기본값 사용 */ }
    return null;
  };
  function saveCustomAb(custom) {
    state.abCustom = custom;
    try { if (custom) localStorage.setItem(AB_CUSTOM_KEY, JSON.stringify(custom)); else localStorage.removeItem(AB_CUSTOM_KEY); } catch {}
    state.abStart = custom?.start || '';
    state.abRound = 'r2';
    state.abConfigOpen = false;
    renderAll();
  }
  function activeDaangnTest() {
    if (state.abRound === 'r1') return DAANGN_AB_ROUNDS[1];
    if (state.abCustom) {
      return {
        key: 'r2', round: state.abCustom.round || 2, status: 'active', label: `${state.abCustom.round || 2}차 진행 중 (직접 선택)`,
        target: 300, defaultStart: state.abCustom.start || '',
        ads: [
          { id: state.abCustom.ads[0].id, label: 'A', role: 'A · 유지안', title: state.abCustom.ads[0].title, keep: true },
          { id: state.abCustom.ads[1].id, label: 'B', role: 'B · 새 도전안', title: state.abCustom.ads[1].title }
        ]
      };
    }
    return DAANGN_AB_ROUNDS[0];
  }
  const abStartKeyFor = (test) => `ad-ab-start-${test.ads[1].id}`;
  const savedAbStart = (test = activeDaangnTest()) => { try { return localStorage.getItem(abStartKeyFor(test)) || ''; } catch { return ''; } };
  function saveAbStart(value) {
    const test = activeDaangnTest();
    state.abStart = value;
    try { if (value) localStorage.setItem(abStartKeyFor(test), value); else localStorage.removeItem(abStartKeyFor(test)); } catch { /* 저장이 막혀도 화면은 동작한다 */ }
    renderAll();
  }
  function daangnChangesOnly(changes) {
    if (!Array.isArray(changes)) return changes;
    const otherPattern = /구글|카카오|네이버|Campaign #1|PMax|유튜브|소개 페이지|사이트링크|우리매장/i;
    return changes.filter((item) => {
      const memo = String(item.memo || '');
      if (/당근/i.test(memo)) return true;
      return !otherPattern.test(memo);
    });
  }
  function daangnAdCatalog() {
    const map = new Map();
    data().ads.filter((r) => r.platform === 'daangn' && /^\d{10,}$/.test(r.creative_or_keyword || '')).forEach((r) => {
      const id = r.creative_or_keyword;
      const cur = map.get(id) || { id, title: r.memo || `광고 ${id.slice(-4)}`, lastDate: '', impressions: 0, clicks: 0 };
      if (r.memo) cur.title = r.memo;
      if (r.perf_date > cur.lastDate) cur.lastDate = r.perf_date;
      cur.impressions += Number(r.impressions) || 0;
      cur.clicks += Number(r.clicks) || 0;
      map.set(id, cur);
    });
    return [...map.values()].sort((a, b) => (b.lastDate || '').localeCompare(a.lastDate || '') || b.impressions - a.impressions);
  }

  // ---------- 작은 도구 ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const fmtWon = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : `${Math.round(n).toLocaleString('ko-KR')}원`);
  const fmtInt = (n) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString('ko-KR'));
  const fmtPct = (n) => (n === null || n === undefined ? '—' : `${(n * 100).toFixed(1)}%`);
  const fmtRoas = (n) => (n === null || n === undefined ? '—' : `${n.toFixed(2)}배`);
  const fmtDate = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

  function makeChips(container, options, isOn, onPick) {
    container.replaceChildren(...options.map((option) => {
      const button = el('button', 'msg-choice', option.label);
      button.type = 'button';
      button.dataset.value = option.value;
      button.setAttribute('aria-pressed', String(isOn(option.value)));
      button.addEventListener('click', () => { onPick(option.value); container.querySelectorAll('.msg-choice').forEach((b) => b.setAttribute('aria-pressed', String(isOn(b.dataset.value)))); });
      return button;
    }));
  }

  // ---------- 데이터 불러오기 ----------
  async function loadReal() {
    state.loading = true; state.loadError = false;
    try {
      const [ads, attributions, experiments, daangn, changes, kakaoDaily, kakaoPlace, kakaoArea, kakaoAge, kakaoReaction] = await Promise.all([
        apiAll('ad_performance?select=*&order=perf_date.asc,id.asc'),
        apiAll('sale_ad_attribution?select=sale_id,source_platform,region,confidence,ad_code,sales(sold_at,total_amount,status)&order=sale_id.asc'),
        apiAll('ad_experiments?select=*&order=start_date.desc,id.desc'),
        // 당근 검색어·시간대는 없어도 나머지 화면은 보여야 한다.
        apiAll('daangn_ad_detail?select=perf_date,kind,label,impressions,clicks,spend&order=perf_date.asc,id.asc').catch(() => []),
        // 분석 기록을 못 읽으면 그 칸에서만 알려 준다(null).
        apiAll('ad_change_log?select=id,change_date,kind,memo&order=change_date.asc,id.asc').catch(() => null),
        // 카카오 표를 못 읽으면(null) 카카오 화면에서만 알린다.
        apiAll('ad_kakao_daily?select=*&order=perf_date.asc').catch(() => null),
        apiAll('ad_kakao_place_daily?select=perf_date,place,impressions&order=perf_date.asc').catch(() => []),
        apiAll('ad_kakao_area_daily?select=perf_date,area,impressions,users&order=perf_date.asc').catch(() => []),
        apiAll('ad_kakao_age_daily?select=perf_date,gender,age_group,click_share_pct&order=perf_date.asc').catch(() => []),
        apiAll('ad_kakao_reaction_daily?select=perf_date,kind,share_pct,count_est&order=perf_date.asc').catch(() => [])
      ]);
      const sales = attributions
        .filter((row) => row.sales && row.sales.status !== 'cancelled')
        .map((row) => ({
          sale_date: MessagingCore.toKstDate(row.sales.sold_at), sale_time: MessagingCore.toKstTime(row.sales.sold_at), amount: Number(row.sales.total_amount) || 0,
          platform: row.source_platform, region: row.region || '', confidence: row.confidence, ad_code: row.ad_code || ''
        }));
      state.real = { ads, sales, experiments, daangn, changes, kakao: { daily: kakaoDaily || [], place: kakaoPlace, area: kakaoArea, age: kakaoAge, reaction: kakaoReaction, failed: kakaoDaily === null } };
      state.loaded = true;
    } catch { state.loadError = true; }
    state.loading = false;
  }

  async function reload() { await loadReal(); renderAll(); }

  // ---------- 계산 ----------
  const adFilterFor = (range) => ({ from: range.from, to: range.to, platform: state.filters.platform });
  function salesIn(range, extra = {}) {
    const f = { platform: state.filters.platform, ...extra };
    return data().sales.filter((sale) => sale.sale_date >= range.from && sale.sale_date <= range.to && (!f.platform || sale.platform === f.platform) && (!f.region || sale.region === f.region));
  }
  function experimentsFor(region, platform) {
    return data().experiments.filter((e) => (!region || e.test_region === region) && (!platform || !e.platform || e.platform === platform));
  }

  // ---------- 필터 ----------
  const PERIODS = [['today', '오늘'], ['7d', '최근 7일'], ['30d', '최근 30일'], ['month', '이번 달'], ['custom', '사용자 지정']];
  function renderFilters() {
    const f = state.filters;
    makeChips($('#adFilterPeriod'), PERIODS.map(([value, label]) => ({ value, label })), (v) => f.period === v, (v) => { f.period = v; $('#adCustom').hidden = v !== 'custom'; renderAll(); });
    makeChips($('#adFilterPlatform'), [{ value: 'naver', label: '네이버' }, { value: 'daangn', label: '당근' }, { value: 'google', label: '구글' }, { value: 'kakao', label: '카카오' }], (v) => f.platform === v, (v) => { f.platform = v; renderAll(); });
    $('#adCustom').hidden = f.period !== 'custom';
  }

  // ---------- 상단 상태 ----------
  function renderMode() {
    const box = $('#adMode');
    const children = [];
    if (state.loadError) {
      children.push(el('p', 'ad-mode-text is-warn', '광고 데이터를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'));
      const retry = el('button', 'msg-choice', '다시 불러오기'); retry.type = 'button'; retry.addEventListener('click', reload); children.push(retry);
    } else if (!state.loaded) {
      children.push(el('p', 'ad-mode-text', '광고 데이터를 불러오는 중이에요…'));
    } else if (state.filters.platform === 'naver' && !state.real.ads.some((row) => row.platform === 'naver')) {
      children.push(el('p', 'ad-mode-text', '네이버 광고 숫자가 아직 저장되어 있지 않아요. 맨 아래 "광고 데이터 가져오기"의 버튼을 누르면 여기에 나와요.'));
    } else if (state.filters.platform === 'daangn' && !state.real.ads.some((row) => row.platform === 'daangn')) {
      children.push(el('p', 'ad-mode-text', '당근 광고 숫자는 매일 아침 자동으로 저장돼요. 아직 저장된 값이 없어요. 광고가 나가기 시작하면 다음 날부터 여기에 나와요.'));
    }
    box.hidden = !children.length;
    box.replaceChildren(...children);
  }

  // ---------- KPI ----------
  // 비교할 수 없으면 아무것도 붙이지 않는다.
  function deltaNode(result) {
    if (result.state === 'zero') return el('span', 'ad-delta', `전 기간과 차이 ${result.value.toLocaleString('ko-KR')}`);
    if (result.state !== 'ok') return null;
    const pct = result.pct;
    return el('span', `ad-delta ${pct > 0 ? 'is-up' : pct < 0 ? 'is-down' : ''}`, `전 기간 대비 ${pct > 0 ? '▲' : pct < 0 ? '▼' : ''} ${Math.abs(pct * 100).toFixed(1)}%`);
  }
  function kpiCard(label, value, sub, delta) {
    const card = el('article', 'ad-kpi-card');
    card.append(el('p', 'ad-kpi-label', label), el('p', 'ad-kpi-value', value));
    if (sub) card.append(el('p', 'ad-kpi-sub', sub));
    if (delta) card.append(delta);
    return card;
  }

  // 광고비·노출·클릭은 항상, 문의·매출·증분은 값이 생겼을 때만 보여 준다.
  function renderKpi(ctx) {
    const kpi = $('#adKpi');
    if (!ctx.range) { kpi.replaceChildren(el('p', 'msg-warning', '기간을 확인해 주세요.')); return; }
    const cur = Ad.summarize(ctx.cur); const prv = Ad.summarize(ctx.prev);
    const liveNaver = state.filters.platform === 'naver' ? (state.naver.result?.detail ? Ad.naverDetailView(state.naver.result.detail) : null) : null;
    const useLiveNaver = Boolean(liveNaver && liveNaver.totals && (liveNaver.totals.impressions || liveNaver.totals.clicks || liveNaver.totals.spend));
    const shown = useLiveNaver ? { ...cur, impressions: liveNaver.totals.impressions, clicks: liveNaver.totals.clicks, spend: liveNaver.totals.spend, ctr: Ad.ratio(liveNaver.totals.clicks, liveNaver.totals.impressions), cpc: Ad.ratio(liveNaver.totals.spend, liveNaver.totals.clicks) } : cur;
    const adCompare = (now, before) => (ctx.comparable ? (before === 0 ? { state: 'zero', value: now } : Ad.compare(now, before)) : { state: 'insufficient' });
    const curDirect = Ad.directMetrics(salesIn(ctx.range), shown.spend);
    const prvDirect = Ad.directMetrics(salesIn(ctx.prevRange), prv.spend);
    const inc = Ad.kpiIncremental(experimentsFor('', state.filters.platform), data().sales, data().ads, getLocalDate());
    const cards = [
      kpiCard('광고비', fmtWon(shown.spend), useLiveNaver ? '실시간 네이버 기준' : '', deltaNode(adCompare(shown.spend, prv.spend))),
      kpiCard('노출', `${fmtInt(shown.impressions)}회`, '', deltaNode(adCompare(shown.impressions, prv.impressions))),
      kpiCard('클릭', `${fmtInt(shown.clicks)}회`, shown.clicks ? `한 번에 ${fmtWon(shown.cpc)} · 클릭률 ${fmtPct(shown.ctr)}` : '', deltaNode(adCompare(shown.clicks, prv.clicks)))
    ];
    if (state.filters.platform === 'naver') {
      const rank = (v) => (v ? `${v.toFixed(1)}번째` : '—');
      cards.push(kpiCard('평균 노출 순위', liveNaver ? rank(liveNaver.ranks.all) : (state.naver.loading ? '확인 중…' : '—'), liveNaver ? `모바일 ${rank(liveNaver.ranks.mobile)} · PC ${rank(liveNaver.ranks.pc)}` : '작을수록 위쪽에 보여요', null));
    } else if (state.filters.platform === 'daangn') {
      const dayCount = Math.max(1, Ad.daysBetween(ctx.range.from, ctx.range.to) + 1);
      cards.push(kpiCard('하루 평균 노출', `${Math.round(shown.impressions / dayCount).toLocaleString('ko-KR')}회`, `${dayCount}일 기준`, null));
    }
    if (cur.actions) cards.push(kpiCard('문의·전화·길찾기·쿠폰', `${fmtInt(cur.actions)}건`, `문의 ${fmtInt(cur.inquiries)} · 전화 ${fmtInt(cur.calls)} · 길찾기 ${fmtInt(cur.directions)} · 쿠폰 ${fmtInt(cur.coupon_uses)}`, deltaNode(adCompare(cur.actions, prv.actions))));
    if (curDirect.directCount || curDirect.estimatedCount) cards.push(kpiCard('광고로 온 매출', fmtWon(curDirect.directRevenue), `광고비의 ${fmtRoas(curDirect.roas)}${curDirect.estimatedCount ? ` · 직원 추정 ${fmtWon(curDirect.estimatedRevenue)}(참고)` : ''}`, deltaNode(adCompare(curDirect.directRevenue, prvDirect.directRevenue))));
    if (inc.state === 'ok') cards.push(kpiCard('광고로 늘어난 매출(추정)', fmtWon(inc.incremental), `광고비의 ${fmtRoas(inc.roas)} · 지역 실험 ${inc.count}개 기준`, null));
    kpi.replaceChildren(...cards, ...(!ctx.comparable ? [el('p', 'ad-note ad-kpi-coverage', '같은 마감 시각의 자료를 확인할 수 없어 기간별 증감률은 표시하지 않아요.')] : []));
    kpi.dataset.state = inc.state;
  }

  // ---------- 전체 매체 한눈에 · 잘 통하는 검색어 (크로스-플랫폼 키워드 학습 요약) ----------
  const GENERIC_CLINIC_RE = /^(?:동물병원|강아지동물병원|고양이동물병원|24시동물병원|야간동물병원|동물병원추천)$/;
  function isTransferableKeyword(label) {
    const clean = String(label || '').replace(/\s+/g, '');
    if (!clean || clean === '구민동물병원') return false;
    if (GENERIC_CLINIC_RE.test(clean)) return clean !== '동물병원';
    if (/(?:동물병원|동물의료센터|메디컬센터)$/.test(clean)) return false;
    return true;
  }
  function renderCrossSummary(ctx) {
    const meta = $('#adCrossMeta');
    const body = $('#adCrossBody');
    if (!meta || !body) return;
    if (!state.loaded || !ctx.range) {
      meta.textContent = '데이터를 정리하는 중이에요…';
      body.replaceChildren();
      return;
    }
    const dbNaverSum = Ad.summarize(Ad.filterRows(data().ads, { from: ctx.range.from, to: ctx.range.to, platform: 'naver' }));
    const liveNaverTotals = state.naver.key === `${ctx.range.from}:${ctx.range.to}` && state.naver.result?.detail ? Ad.naverDetailView(state.naver.result.detail).totals : null;
    const naverSum = liveNaverTotals && (liveNaverTotals.impressions || liveNaverTotals.clicks || liveNaverTotals.spend)
      ? { ...dbNaverSum, impressions: liveNaverTotals.impressions, clicks: liveNaverTotals.clicks, spend: liveNaverTotals.spend, cpc: Ad.ratio(liveNaverTotals.spend, liveNaverTotals.clicks), ctr: Ad.ratio(liveNaverTotals.clicks, liveNaverTotals.impressions) }
      : dbNaverSum;
    const daangnSum = Ad.summarize(Ad.filterRows(data().ads, { from: ctx.range.from, to: ctx.range.to, platform: 'daangn' }));
    const kakaoView = window.AdKakaoCore ? window.AdKakaoCore.kakaoView(data().kakao, ctx.range) : null;
    const kakaoTotals = kakaoView?.hasData ? kakaoView.totals : { cost: 0, impressions: 0, clicks: 0, ctr: null };
    const googleDetail = state.google.key === `${ctx.range.from}:${ctx.range.to}` && state.google.result?.detail ? Ad.googleDetailView(state.google.result.detail) : null;
    const googleTotals = googleDetail ? googleDetail.totals : null;
    const googleSpend = googleTotals ? (googleTotals.costMicros || 0) / 1000000 : null;

    // 당근 검색어(+ 구글 검색어가 불러와져 있으면 함께) 집계
    const kwView = Ad.daangnDetailView(data().daangn, ctx.range, 'clicks');
    const kwList = kwView.keywords.map((k) => ({ ...k, source: '당근' }));
    if (googleDetail?.searchTerms?.length) {
      googleDetail.searchTerms.forEach((k) => {
        if (!k.label) return;
        kwList.push({ label: k.label, impressions: k.impressions, clicks: k.clicks, ctr: k.ctr, spend: (k.costMicros || 0) / 1000000, source: '구글' });
      });
    }
    const goodKws = kwList
      .filter((k) => k.clicks > 0 && isTransferableKeyword(k.label))
      .sort((a, b) => (b.clicks - a.clicks) || ((b.ctr || 0) - (a.ctr || 0)))
      .slice(0, 5);
    const wasteKws = kwList
      .filter((k) => k.clicks === 0 && k.impressions >= 10)
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 5);

    const totalSpend = naverSum.spend + daangnSum.spend + (kakaoTotals.cost || 0) + (googleSpend || 0);
    const totalClicks = naverSum.clicks + daangnSum.clicks + (kakaoTotals.clicks || 0) + (googleTotals?.clicks || 0);
    meta.replaceChildren(
      el('span', 'ad-cross-stat', `광고비 ${fmtWon(totalSpend)} · 클릭 ${fmtInt(totalClicks)}회${googleTotals ? '' : ' (구글 제외)'}`),
      ...(goodKws.length ? [el('span', 'ad-badge is-good', `잘 통하는 말 ${goodKws.length}개`)] : []),
      ...(wasteKws.length ? [el('span', 'ad-badge is-warn', `제외 검토 ${wasteKws.length}개`)] : [])
    );

    const platGrid = el('div', 'ad-cross-platforms');
    const platCards = [
      { key: 'naver', name: '네이버', spend: fmtWon(naverSum.spend), clicks: `${fmtInt(naverSum.clicks)}회`, sub: naverSum.clicks ? `클릭당 ${fmtWon(naverSum.cpc)}` : `노출 ${fmtInt(naverSum.impressions)}회` },
      { key: 'daangn', name: '당근', spend: fmtWon(daangnSum.spend), clicks: `${fmtInt(daangnSum.clicks)}회`, sub: daangnSum.clicks ? `클릭당 ${fmtWon(daangnSum.cpc)} · ${fmtPct(daangnSum.ctr)}` : `노출 ${fmtInt(daangnSum.impressions)}회` },
      { key: 'google', name: '구글', spend: googleSpend !== null ? fmtWon(googleSpend) : '구글 탭에서 확인', clicks: googleTotals ? `${fmtInt(googleTotals.clicks)}회` : '—', sub: googleTotals ? `클릭률 ${fmtPct(googleTotals.ctr)}` : '누르면 바로 불러와요' },
      { key: 'kakao', name: '카카오', spend: kakaoView?.hasData ? fmtWon(kakaoTotals.cost) : '—', clicks: kakaoView?.hasData ? `${fmtInt(kakaoTotals.clicks)}회` : '—', sub: kakaoView?.hasData ? `반응 ${fmtInt(kakaoTotals.reactions)}건` : '어제까지 집계' }
    ];
    platCards.forEach((p) => {
      const btn = el('button', `ad-cross-pcard is-${p.key}`);
      btn.type = 'button';
      if (state.filters.platform === p.key) btn.classList.add('is-current');
      btn.append(el('span', 'ad-cross-pname', p.name), el('strong', '', p.spend), el('span', 'ad-cross-pclick', `클릭 ${p.clicks}`), el('small', '', p.sub));
      btn.addEventListener('click', () => {
        state.filters.platform = p.key;
        renderFilters();
        renderAll();
      });
      platGrid.append(btn);
    });

    const kwGrid = el('div', 'ad-cross-kw-grid');
    const goodBox = el('div', 'ad-cross-kw-box');
    goodBox.append(el('h4', '', '👍 손님이 자주 누르는 검색어 (다른 매체에도 써볼 말)'));
    if (goodKws.length) {
      const ul = el('ul', 'ad-cross-kw-list');
      goodKws.forEach((k) => {
        const li = el('li', '');
        const left = el('div', '');
        left.append(el('strong', '', k.label), el('span', 'ad-cross-kw-sub', `${k.source} · 클릭 ${fmtInt(k.clicks)}회 (${fmtPct(k.ctr)})`));
        const rec = k.source === '당근' ? '네이버·구글 추천' : '당근·네이버 추천';
        li.append(left, el('span', 'ad-badge is-good', rec));
        ul.append(li);
      });
      goodBox.append(ul);
    } else {
      goodBox.append(el('p', 'ad-note', '이 기간에는 클릭이 발생한 검색어가 아직 없어요.'));
    }

    const wasteBox = el('div', 'ad-cross-kw-box is-neg');
    wasteBox.append(el('h4', '', '⚠️ 보기만 하고 안 누르는 검색어 (제외 검토)'));
    if (wasteKws.length) {
      const ul = el('ul', 'ad-cross-kw-list');
      wasteKws.forEach((k) => {
        const li = el('li', '');
        const left = el('div', '');
        left.append(el('strong', '', k.label), el('span', 'ad-cross-kw-sub', `${k.source} · 노출 ${fmtInt(k.impressions)}회 · 클릭 0회`));
        li.append(left, el('span', 'ad-badge is-warn', '제외 검토'));
        ul.append(li);
      });
      wasteBox.append(ul);
    } else {
      wasteBox.append(el('p', 'ad-note', '노출 10회 이상인데 클릭이 없는 검색어가 없어요.'));
    }
    kwGrid.append(goodBox, wasteBox);
    body.replaceChildren(platGrid, kwGrid, el('p', 'ad-note', '당근·구글에서 손님이 직접 친 검색어를 모아 정리했어요. 잘 통하는 말은 다른 매체 키워드·문구에도 써 보세요.'));
  }

  // ---------- 문구 비교 (당근 1차·2차 전환 + 클릭형 비교 광고 변경) ----------
  function abCard(ad, days, test) {
    const card = el('article', 'ad-ab-card');
    if (ad.outcome === 'winner') card.classList.add('is-winner');
    if (ad.outcome === 'loser') card.classList.add('is-loser');
    const head = el('p', 'ad-ab-title');
    const badgeClass = `ad-ab-label${ad.keep ? ' is-keep' : ''}${ad.outcome === 'winner' ? ' is-win' : ''}${ad.outcome === 'loser' ? ' is-off' : ''}`;
    head.append(el('span', badgeClass, ad.role || `${ad.label}안`), el('span', '', ad.title));
    const hero = el('div', 'ad-ab-hero');
    [
      ['클릭률', fmtPct(ad.ctr)],
      ['클릭당 비용', ad.clicks ? fmtWon(ad.spend / ad.clicks) : '—']
    ].forEach(([name, value]) => {
      const box = el('div', 'ad-ab-hero-item');
      box.append(el('span', '', name), el('strong', '', value));
      hero.append(box);
    });
    const numbers = el('dl', 'ad-ab-numbers');
    [...(days ? [['하루 노출', `${Math.round((ad.impressions / days) * 10) / 10}회`]] : []), ['노출', `${fmtInt(ad.impressions)}회`], ['클릭', `${fmtInt(ad.clicks)}회`], ['광고비', fmtWon(ad.spend)]].forEach(([name, value]) => {
      const box = el('div'); box.append(el('dt', '', name), el('dd', '', value)); numbers.append(box);
    });
    const target = test.target || 300;
    const done = ad.impressions >= target;
    const bar = el('span', 'ad-ab-bar'); bar.setAttribute('aria-hidden', 'true');
    const fill = el('span'); fill.style.width = `${Math.min(100, Math.round((ad.impressions / target) * 100))}%`; bar.append(fill);
    if (test.status !== 'done') card.classList.toggle('is-done', done);
    const progText = ad.outcome === 'winner'
      ? `1차 승리 · 노출 ${fmtInt(ad.impressions)}회 · 클릭 ${fmtInt(ad.clicks)}회`
      : ad.outcome === 'loser'
        ? `1차 종료 · 노출 ${fmtInt(ad.impressions)}회 · 클릭 ${fmtInt(ad.clicks)}회`
        : done ? `노출 ${target}회를 넘었어요` : `노출 ${fmtInt(ad.impressions)} / ${target}회`;
    const todayLive = ad.todayStats && (ad.todayStats.impressions || ad.todayStats.clicks || ad.todayStats.spend)
      ? el('p', 'ad-ab-today', `오늘 진행 중: 노출 ${fmtInt(ad.todayStats.impressions)}회 · 클릭 ${fmtInt(ad.todayStats.clicks)}회${ad.todayStats.spend ? ` · ${fmtWon(ad.todayStats.spend)}` : ''}`)
      : null;
    const mismatchNote = ad.copyMismatch
      ? el('p', 'ad-gcaution', `실제 저장된 제목("${ad.copyMismatch}")과 달라요. 당근 관리자에서 제목을 확인해 주세요.`)
      : null;
    card.append(head, hero, numbers, bar, el('p', 'ad-ab-progress', progText), ...(todayLive ? [todayLive] : []), ...(mismatchNote ? [mismatchNote] : []));
    return card;
  }

  function renderAbConfig(test) {
    const box = $('#adAbConfig');
    if (!box) return;
    box.hidden = !state.abConfigOpen || state.abRound !== 'r2';
    const btn = $('#adAbConfigToggle');
    if (btn) {
      btn.hidden = state.abRound !== 'r2';
      btn.setAttribute('aria-expanded', String(!box.hidden));
      btn.textContent = box.hidden ? '⚙ 비교 광고 바꾸기' : '닫기';
    }
    if (box.hidden) return;
    const catalog = daangnAdCatalog();
    let pickA = test.ads[0].id;
    let pickB = test.ads[1].id;
    const form = el('div', 'ad-ab-picker');
    form.append(el('p', 'ad-ab-picker-title', '다음 회차 A/B 비교할 두 광고를 눌러 골라 주세요 (ID 입력 불필요)'));
    const makeGroup = (heading, currentId, onPick) => {
      const wrap = el('div', 'ad-ab-picker-group');
      wrap.append(el('span', 'msg-label', heading));
      const choices = el('div', 'msg-choices');
      catalog.slice(0, 6).forEach((item) => {
        const b = el('button', 'msg-choice', `${item.title} (${fmtInt(item.impressions)}회)`);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(item.id === currentId));
        b.addEventListener('click', () => {
          onPick(item.id);
          choices.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
          b.setAttribute('aria-pressed', 'true');
        });
        choices.append(b);
      });
      wrap.append(choices);
      return wrap;
    };
    form.append(
      makeGroup('1. 기준(유지) 광고 선택', pickA, (id) => { pickA = id; }),
      makeGroup('2. 새 도전 광고 선택', pickB, (id) => { pickB = id; })
    );
    const startRow = el('div', 'ad-ab-start');
    const dateInput = el('input'); dateInput.type = 'date'; dateInput.value = state.abStart || test.defaultStart || getLocalDate();
    startRow.append(el('label', '', '비교 시작일'), dateInput);
    const warn = el('p', 'msg-warning', ''); warn.hidden = true;
    const actions = el('div', 'msg-choices');
    const saveBtn = el('button', 'login-button', '이 조합으로 비교하기'); saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => {
      if (!pickA || !pickB || pickA === pickB) { warn.textContent = '서로 다른 두 광고를 골라 주세요.'; warn.hidden = false; return; }
      const itemA = catalog.find((c) => c.id === pickA);
      const itemB = catalog.find((c) => c.id === pickB);
      saveCustomAb({ round: (state.abCustom?.round || 2), start: dateInput.value, ads: [{ id: pickA, title: itemA?.title || pickA }, { id: pickB, title: itemB?.title || pickB }] });
    });
    actions.append(saveBtn);
    if (state.abCustom) {
      const resetBtn = el('button', 'msg-choice', '기본 2차로 되돌리기'); resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => saveCustomAb(null));
      actions.append(resetBtn);
    }
    form.append(startRow, warn, actions);
    box.replaceChildren(form);
  }

  function compareFixedRange(rows, test) {
    const own = test.ads.map((ad) => rows.filter((row) => row.platform === 'daangn' && row.creative_or_keyword === ad.id && row.perf_date >= test.from && row.perf_date <= test.to));
    const days = Ad.daysBetween(test.from, test.to) + 1;
    const pick = (list) => {
      const s = Ad.summarize(list);
      return { impressions: s.impressions, clicks: s.clicks, spend: s.spend, ctr: s.ctr };
    };
    return {
      start: test.from, through: test.to, days, weeks: [], completeDays: days, missingDays: 0,
      ads: test.ads.map((ad, i) => ({ ...ad, ...pick(own[i]) }))
    };
  }

  function isLocalAdmin() {
    return window.LOCAL_FUNCTIONS_URL === location.origin && ['localhost', '127.0.0.1'].includes(location.hostname) && currentProfile?.role === 'admin';
  }
  function loadDaangnToday(force = false) {
    if (!isLocalAdmin()) return;
    const live = state.daangnLive;
    if (live.loading) return;
    if (!force && live.at && Date.now() - live.at < 120000) return;
    live.loading = true;
    live.error = false;
    live.tried = true;
    renderAb();
    fetch('/functions/v1/ad-comparison', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'daangn' }),
      signal: AbortSignal.timeout(35000)
    })
      .then((res) => { if (!res.ok) throw Error(); return res.json(); })
      .then((payload) => {
        if (!Array.isArray(payload?.rows) || !payload.rows.length) throw Error();
        live.rows = payload.rows;
        live.at = payload.at || Date.now();
        live.error = false;
      })
      .catch(() => { live.error = true; })
      .finally(() => { live.loading = false; renderAb(); });
  }

  function renderAb() {
    const section = $('#adAbSection');
    if (state.filters.platform !== 'daangn') { section.hidden = true; return; }
    const hasDaangn = data().ads.some((r) => r.platform === 'daangn');
    section.hidden = !hasDaangn;
    if (!hasDaangn) return;

    const activeTest = activeDaangnTest();
    const roundOptions = [
      { value: 'r2', label: `● ${state.abCustom ? `${state.abCustom.round || 2}차 진행 중` : '2차 진행 중 · 12/16~'}` },
      { value: 'r1', label: '✓ 1차 완료 · 12/3~12/13' }
    ];
    makeChips($('#adAbRounds'), roundOptions, (v) => state.abRound === v, (v) => { state.abRound = v; state.abConfigOpen = false; renderAb(); });
    renderAbConfig(activeTest);

    const todayIso = getLocalDate();
    const isArchived = activeTest.status === 'done';
    const localLiveEnabled = isLocalAdmin() && !isArchived && !state.abCustom;
    if (localLiveEnabled && !state.daangnLive.tried) {
      loadDaangnToday(false);
      return;
    }
    const chosenStart = isArchived ? '' : (state.abStart || activeTest.defaultStart || '');
    const result = isArchived
      ? compareFixedRange(data().ads, activeTest)
      : (Ad.abCompare(data().ads, activeTest, chosenStart, todayIso) || {
          start: chosenStart, through: null, days: 0, weeks: [], completeDays: 0, missingDays: 0,
          ads: activeTest.ads.map((ad) => ({ ...ad, impressions: 0, clicks: 0, spend: 0, ctr: null }))
        });
    const adsWithToday = result.ads.map((ad) => {
      if (isArchived) return ad;
      const liveRow = localLiveEnabled && Array.isArray(state.daangnLive.rows)
        ? state.daangnLive.rows.find((r) => r.id === ad.id) : null;
      const todayRows = data().ads.filter((row) => row.platform === 'daangn' && row.creative_or_keyword === ad.id && row.perf_date === todayIso);
      const todayStats = liveRow
        ? { impressions: liveRow.impressions, clicks: liveRow.clicks, spend: liveRow.spend, ctr: liveRow.impressions > 0 ? liveRow.clicks / liveRow.impressions : null, liveAt: state.daangnLive.at }
        : (todayRows.length ? Ad.summarize(todayRows) : null);
      const startFloor = result.start || todayIso;
      const recentTitled = data().ads
        .filter((row) => row.platform === 'daangn' && row.creative_or_keyword === ad.id && row.perf_date >= startFloor && String(row.memo || '').trim())
        .sort((a, b) => (b.perf_date || '').localeCompare(a.perf_date || ''));
      const latestMemo = recentTitled[0]?.memo ? String(recentTitled[0].memo).trim() : '';
      const copyMismatch = latestMemo && latestMemo !== String(ad.title || '').trim() ? latestMemo : '';
      return { ...ad, todayStats, copyMismatch };
    });

    renderLog(activeTest);
    const periodEl = $('#adAbPeriod');
    periodEl.classList.remove('is-waiting', 'is-building', 'is-ready');
    const copySuffix = !isArchived && activeTest.copyNote && result.start === activeTest.defaultStart ? ` (${activeTest.copyNote})` : '';
    if (isArchived) {
      periodEl.classList.add('is-ready');
      periodEl.textContent = activeTest.summary;
    } else if (!result.start) {
      periodEl.classList.add('is-waiting');
      periodEl.textContent = '새 도전 광고(B안)가 처음 노출된 다음 날부터 자동으로 세요. 아직 노출 기록이 없어요.';
    } else if (!result.days) {
      periodEl.classList.add('is-waiting');
      const liveSummary = adsWithToday.some((a) => a.todayStats && (a.todayStats.impressions || a.todayStats.liveAt))
        ? ` · 오늘 진행 중 A ${fmtInt(adsWithToday[0].todayStats?.impressions || 0)}회 / B ${fmtInt(adsWithToday[1].todayStats?.impressions || 0)}회 (공식 마감은 내일 아침 반영)`
        : ' · 첫 마감 데이터는 다음 날 아침에 쌓여요.';
      periodEl.textContent = `${fmtDate(result.start)}부터 2차 비교를 시작해요${liveSummary}${copySuffix}`;
    } else {
      const bothReady = adsWithToday.every((a) => a.impressions >= (activeTest.target || 300));
      periodEl.classList.add(bothReady ? 'is-ready' : 'is-building');
      periodEl.textContent = `${fmtDate(result.start)} ~ ${fmtDate(result.through)} · ${result.days}일째 · 어제까지 양쪽 기록 ${result.completeDays}일${result.missingDays ? ` (${result.missingDays}일 불완전)` : ''}${copySuffix}`;
    }

    // 로컬 관리자 환경에서는 당근 오늘 실시간 조회 상태·새로고침 버튼을 함께 제공한다.
    let liveBar = $('#adDaangnLiveBar');
    if (localLiveEnabled) {
      if (!liveBar) {
        liveBar = el('div', 'ad-ab-head');
        liveBar.id = 'adDaangnLiveBar';
        $('#adAb').before(liveBar);
      }
      const live = state.daangnLive;
      const timeText = live.at ? new Date(live.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '';
      const statusText = live.loading
        ? '당근 관리자에서 오늘 진행 중인 실적을 확인하고 있어요…'
        : live.error
          ? (timeText ? `오늘 ${timeText} 조회 이후 새로고침에 실패했어요.` : '오늘 실시간 조회에 실패했어요. 버튼을 다시 눌러 주세요.')
          : timeText
            ? `당근 오늘 실시간 · ${timeText} 조회`
            : '버튼을 누르면 당근 오늘 진행 중 실적을 바로 가져와요.';
      const statusNode = el('span', 'ad-note', statusText);
      statusNode.setAttribute('role', 'status');
      const btn = el('button', 'msg-choice', live.loading ? '확인 중…' : '오늘 실적 새로고침');
      btn.type = 'button';
      btn.id = 'adDaangnLiveRefresh';
      btn.disabled = live.loading;
      btn.onclick = () => loadDaangnToday(true);
      liveBar.replaceChildren(statusNode, btn);
      liveBar.hidden = false;
    } else if (liveBar) {
      liveBar.hidden = true;
    }

    // 첫 노출 대기·노출 편중(불균형) 경고: 한쪽만 노출되거나 3배 이상(차이 20회 이상) 쏠릴 때 알린다.
    let guardText = '';
    if (!isArchived && adsWithToday.length === 2) {
      const impA = result.days > 0 ? adsWithToday[0].impressions : (adsWithToday[0].todayStats?.impressions || 0);
      const impB = result.days > 0 ? adsWithToday[1].impressions : (adsWithToday[1].todayStats?.impressions || 0);
      const hi = Math.max(impA, impB);
      const lo = Math.min(impA, impB);
      if (hi > 0 && lo === 0) {
        guardText = `한쪽 광고가 아직 첫 노출 전이에요 (A ${fmtInt(impA)}회 · B ${fmtInt(impB)}회). 두 광고 모두 노출이 시작된 뒤 비교해 주세요.`;
      } else if (lo > 0 && hi / lo >= 3 && hi - lo >= 20) {
        guardText = `한쪽 광고에 노출이 크게 쏠렸어요 (A ${fmtInt(impA)}회 · B ${fmtInt(impB)}회). 노출 차이가 크면 문구 우열을 단정하기 어려워요.`;
      }
    }
    let guardEl = $('#adAbGuard');
    if (guardText) {
      if (!guardEl) {
        guardEl = el('p', 'ad-gcaution', '');
        guardEl.id = 'adAbGuard';
        guardEl.setAttribute('role', 'status');
        $('#adAb').before(guardEl);
      }
      guardEl.textContent = guardText;
      guardEl.hidden = false;
    } else if (guardEl) {
      guardEl.hidden = true;
    }

    const preview = !isArchived && !result.days && result.start && result.start <= todayIso;
    $('#adAb').replaceChildren(...adsWithToday.map(ad => {
      if (!preview) return abCard(ad, result.days, activeTest);
      const card = abCard({...ad,...ad.todayStats,todayStats:null},0,activeTest);
      if (!ad.todayStats) {
        card.querySelectorAll('dd,strong').forEach(node => { node.textContent = '—'; });
        card.querySelector('.ad-ab-progress').textContent = state.daangnLive.loading ? '당근 오늘 실적을 불러오는 중이에요…' : '아직 오늘 실적을 받지 못했어요.';
      } else {
        const atLabel = ad.todayStats.liveAt ? ` (${new Date(ad.todayStats.liveAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 조회)` : '';
        card.querySelector('.ad-ab-progress').textContent = `오늘 잠정 실적${atLabel} · 마감 후 비교에 반영`;
      }
      card.querySelector('.ad-ab-bar').remove();
      return card;
    }));
    const startWrap = $('#adAbStart').closest('.ad-ab-start');
    if (startWrap) startWrap.hidden = isArchived;
    $('#adAbStart').value = result.start || '';
    $('#adAbAuto').hidden = isArchived || !state.abStart;
    $('#adAbWeeksWrap').hidden = isArchived || !result.weeks.length;
    renderTable($('#adAbWeeks'), ['기간', ...result.ads.flatMap((ad) => [`${ad.label} 노출`, `${ad.label} 클릭`])],
      result.weeks.map((week) => ({ cells: [`${fmtDate(week.from)}~${fmtDate(week.to)}`, ...week.ads.flatMap((ad) => [fmtInt(ad.impressions), fmtInt(ad.clicks)])] })), '');
  }

  // ---------- 네이버 캠페인 비교 (플레이스 vs 파워링크) ----------
  function renderNaverCampaigns(ctx) {
    const section = $('#adNaverCampaignSection');
    if (!section) return;
    if (state.filters.platform !== 'naver' || !ctx.range) { section.hidden = true; return; }
    section.hidden = false;
    const naverRows = ctx.cur;
    const placeRows = naverRows.filter((r) => /플레이스|퀵스타트/i.test(r.campaign_name || ''));
    const powerRows = naverRows.filter((r) => /파워링크|SNS인사이트/i.test(r.campaign_name || ''));
    const placeSum = Ad.summarize(placeRows);
    const powerSum = Ad.summarize(powerRows);
    const liveNaverTotals = state.naver.key === `${ctx.range.from}:${ctx.range.to}` && state.naver.result?.detail ? Ad.naverDetailView(state.naver.result.detail).totals : null;
    if (liveNaverTotals && !powerSum.impressions && liveNaverTotals.impressions > placeSum.impressions) {
      placeSum.impressions = liveNaverTotals.impressions;
      placeSum.clicks = liveNaverTotals.clicks;
      placeSum.spend = liveNaverTotals.spend;
      placeSum.ctr = Ad.ratio(placeSum.clicks, placeSum.impressions);
      placeSum.cpc = Ad.ratio(placeSum.spend, placeSum.clicks);
    }
    const days = Math.max(1, Ad.daysBetween(ctx.range.from, ctx.range.to) + 1);
    const statusEl = $('#adNaverCampaignStatus');
    statusEl.classList.remove('is-waiting', 'is-building', 'is-ready');
    if (!powerSum.impressions) {
      statusEl.classList.add('is-waiting');
      statusEl.textContent = '선택 기간에 저장된 파워링크 노출 기록이 없어요.';
    } else {
      statusEl.classList.add('is-building');
      statusEl.textContent = `선택 기간(${fmtDate(ctx.range.from)} ~ ${fmtDate(ctx.range.to)}) 기준 기존 플레이스 광고와 새 파워링크 성과를 나란히 비교해요.`;
    }
    const items = [
      { label: 'A', role: '플레이스 (자동)', title: '퀵스타트_플레이스#1', keep: true, ...placeSum },
      { label: 'B', role: '파워링크 (검색)', title: '구민_파워링크_SNS인사이트_1213', ...powerSum }
    ];
    $('#adNaverCampaignCards').replaceChildren(...items.map((ad) => abCard(ad, days, { target: 300, status: 'active' })));
  }

  // ---------- 분석 기록(문구 비교 중에 바꾼 것) ----------
  const CHANGE_KINDS = [['bid', '입찰가'], ['photo', '사진'], ['title', '제목'], ['budget', '예산'], ['region', '지역'], ['other', '기타']];
  const kindLabel = (kind) => CHANGE_KINDS.find(([value]) => value === kind)?.[1] || kind;
  const changeText = (item) => `${kindLabel(item.kind)}${item.memo ? `: ${item.memo}` : ''}`;
  function periodCard(period) {
    const card = el('article', 'ad-log-period');
    const title = period.days ? `${fmtDate(period.from)} ~ ${fmtDate(period.to)} · ${period.days}일` : `${fmtDate(period.from)}부터 · 아직 저장된 기록이 없어요`;
    card.append(el('p', 'ad-log-title', title));
    if (period.changes.length) {
      const list = el('ul', 'ad-log-changes');
      list.append(...period.changes.map((item) => el('li', '', `${period.initial ? '시작할 때' : `${fmtDate(item.change_date)} 변경`} · ${changeText(item)}`)));
      card.append(list);
    }
    if (period.days) {
      period.ads.forEach((ad) => {
        const row = el('div', 'ad-log-ad');
        const numbers = el('dl', 'ad-log-numbers');
        [['하루 노출', ad.perDay === null ? '—' : `${Math.round(ad.perDay * 10) / 10}회`], ['노출', `${fmtInt(ad.impressions)}회`], ['클릭', `${fmtInt(ad.clicks)}회`], ['클릭률', fmtPct(ad.ctr)], ['클릭당 비용', fmtWon(ad.cpc)], ['광고비', fmtWon(ad.spend)]].forEach(([name, value]) => {
          const box = el('div'); box.append(el('dt', '', name), el('dd', '', value)); numbers.append(box);
        });
        row.append(el('span', 'ad-ab-label', `${ad.label}안`), numbers);
        card.append(row);
      });
    }
    return card;
  }
  // 지우기는 한 번 더 확인한다. 고치기는 없고 지운 뒤 다시 넣는다.
  function changeRow(item) {
    const row = el('div', 'ad-log-row'); row.dataset.id = String(item.id);
    const text = el('p', '', `${fmtDate(item.change_date)} · ${changeText(item)}`);
    const del = el('button', 'msg-choice ad-danger', '지우기'); del.type = 'button';
    const confirmBox = el('div', 'ad-confirm'); confirmBox.hidden = true;
    const yes = el('button', 'msg-choice ad-danger', '지울게요'); yes.type = 'button';
    const no = el('button', 'msg-choice', '그대로 둘게요'); no.type = 'button';
    del.addEventListener('click', () => { confirmBox.hidden = false; });
    no.addEventListener('click', () => { confirmBox.hidden = true; });
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      try {
        const response = await api(`ad_change_log?id=eq.${item.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
        if (!response.ok) throw new Error('delete');
        await reload();
      } catch { yes.disabled = false; text.textContent = '지우지 못했어요. 다시 눌러 주세요.'; }
    });
    const actions = el('div', 'msg-choices'); actions.append(yes, no);
    confirmBox.append(el('p', '', '이 기록을 지울까요? 광고 성과는 지워지지 않아요.'), actions);
    row.append(text, del, confirmBox);
    return row;
  }
  function renderLog(test = activeDaangnTest()) {
    const allChanges = data().changes;
    const changes = daangnChangesOnly(allChanges);
    const status = $('#adLogStatus');
    const summaryEl = $('#adLogSummary');
    if (summaryEl) summaryEl.textContent = Array.isArray(changes) ? `당근 변경 기록 보기 (${changes.length}건)` : '당근 변경 기록 보기';
    $('#adLogOpen').disabled = !allChanges;
    $('#adLogListWrap').hidden = !allChanges;
    if (!allChanges) {
      status.hidden = false; status.textContent = '기록을 불러오지 못했어요. 광고 효율 메뉴를 다시 눌러 주세요.';
      $('#adLogForm').hidden = true; $('#adLogPeriods').replaceChildren(); return;
    }
    const chosenStart = test.status === 'done' ? test.from : (state.abStart || test.defaultStart || '');
    const periods = test.status === 'done' ? [] : Ad.abPeriods(data().ads, test, changes, chosenStart, getLocalDate());
    status.hidden = periods.length > 0;
    status.textContent = '당근 문구·입찰가를 바꾼 날을 기록해 두면, 바꾼 날을 기준으로 앞뒤 결과를 나눠 보여 드려요.';
    $('#adLogPeriods').replaceChildren(...(periods.length > 1 ? periods.map(periodCard) : []));
    $('#adLogList').replaceChildren(...(changes.length ? [...changes].reverse().map(changeRow) : [el('p', 'empty-message', '아직 당근 변경 기록이 없어요.')]));
  }
  function initLogForm() {
    const form = { kind: '' };
    const drawKinds = () => makeChips($('#adLogKind'), CHANGE_KINDS.map(([value, label]) => ({ value, label })), (v) => form.kind === v, (v) => { form.kind = v; });
    const toggle = (open) => {
      $('#adLogForm').hidden = !open; $('#adLogOpen').setAttribute('aria-expanded', String(open));
      $('#adLogOpen').textContent = open ? '닫기' : '＋ 변경 기록 추가';
      if (open) { form.kind = ''; $('#adLogForm').reset(); $('#adLogDate').value = getLocalDate(); $('#adLogWarn').hidden = true; drawKinds(); }
    };
    $('#adLogOpen').addEventListener('click', () => toggle($('#adLogForm').hidden));
    $('#adLogForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const warn = $('#adLogWarn'); warn.hidden = true;
      const fail = (text) => { warn.textContent = text; warn.hidden = false; };
      const date = $('#adLogDate').value;
      if (!form.kind) return fail('무엇을 바꿨는지 골라 주세요.');
      if (!date) return fail('바꾼 날짜를 골라 주세요.');
      const button = $('#adLogSave'); button.disabled = true;
      try {
        const response = await api('ad_change_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ change_date: date, kind: form.kind, memo: $('#adLogMemo').value.trim() }) });
        if (!response.ok) return fail('저장하지 못했어요. 다시 눌러 주세요.');
        toggle(false);
        await reload();
      } catch { fail('연결이 끊겼어요. 다시 눌러 주세요.'); } finally { button.disabled = false; }
    });
  }

  // ---------- 네이버 자세히 보기(저장하지 않고 바로 조회) ----------
  // 위의 공통 기간을 그대로 쓴다. 서버가 한 번에 62일까지만 받아 주므로 그보다 길면 조회하지 않고 안내한다.
  const NAVER_MAX_DAYS = 62;
  async function loadNaverDetail(force) {
    const n = state.naver;
    if (!n.connected || state.filters.platform !== 'naver') return;
    const f = state.filters;
    const range = Ad.resolveRange(f.period, getLocalDate(), { from: f.from, to: f.to });
    if (!range) { n.request += 1; n.key = ''; n.loading = false; n.result = { detail: null, message: '기간을 확인해 주세요.' }; renderNaverDetail(); return; }
    const key = `${range.from}:${range.to}`;
    if (!force && n.key === key && (n.loading || n.result)) { renderNaverDetail(); return; }
    n.key = key;
    const request = (n.request += 1);
    if (Ad.daysBetween(range.from, range.to) + 1 > NAVER_MAX_DAYS) {
      n.loading = false; n.result = { detail: null, message: `네이버 자세히 보기는 ${NAVER_MAX_DAYS}일까지만 볼 수 있어요. 기간을 줄여 주세요.` }; renderNaverDetail(); return;
    }
    n.loading = true; n.result = null; renderNaverDetail();
    let result;
    try { result = await window.AdApi.fetchNaverDetail(range, invokeFunction); }
    catch { result = { detail: null, message: '네이버에서 불러오지 못했어요. 위의 기간을 다시 눌러 주세요.' }; }
    if (request !== n.request) return; // 그 사이에 다른 기간을 눌렀다
    n.loading = false; n.result = result;
    const ctx = buildContext();
    if (state.filters.platform === 'naver') { renderKpi(ctx); renderNaverCampaigns(ctx); }
    renderCrossSummary(ctx);
    renderNaverDetail();
  }
  // 기기·지역은 막대 없이 숫자만 보여 준다. 항목이 많으면 상위 limit개만 기본 노출하고 나머지는 접는다.
  function shareStats(title, items, limit = 0) {
    const box = el('div', 'ad-stat'); box.append(el('h4', '', title));
    const shown = limit && items.length > limit ? items.slice(0, limit) : items;
    const rest = limit && items.length > limit ? items.slice(limit) : [];
    const buildList = (rows) => {
      const list = el('dl');
      rows.forEach((item) => {
        const row = el('div');
        row.append(el('dt', '', item.name), el('dd', '', `${fmtInt(item.impressions)}회 (${Math.round(item.share * 100)}%)${item.clicks ? ` · 클릭 ${fmtInt(item.clicks)}` : ''}`));
        list.append(row);
      });
      return list;
    };
    box.append(buildList(shown));
    if (rest.length) {
      const more = el('details', 'ad-gmini');
      more.append(el('summary', '', `나머지 ${rest.length}개 지역 더 보기`), buildList(rest));
      box.append(more);
    }
    return box;
  }
  // 위 줄은 노출, 아래 줄은 클릭(눈금이 서로 다르다). items: [{ label, impressions, clicks }]
  function pairChart(id, name, days, clickText = (n) => `${fmtInt(n)}회`) {
    const maxViews = Math.max(...days.map((d) => d.impressions), 1); const maxClicks = Math.max(...days.map((d) => d.clicks), 1);
    const line = (kind, what, cells) => { const list = el('ul', `ad-bar-line is-${kind}`); list.setAttribute('aria-label', `${name} ${what}`); list.append(...cells); return list; };
    const axis = el('ul', 'ad-bar-axis');
    axis.append(...days.map((d) => { const item = el('li', 'ad-bar-col'); item.append(el('p', 'ad-bar-label', d.label)); return item; }));
    const inner = el('div', 'ad-bars-inner');
    inner.append(
      el('p', 'ad-key is-view', '노출'),
      line('view', '노출', days.map((d) => barCell('view', d.impressions, maxViews, fmtShortCount(d.impressions)))),
      el('p', 'ad-key is-click', '클릭'),
      line('click', '클릭', days.map((d) => barCell('click', d.clicks, maxClicks, clickText(d.clicks)))),
      axis
    );
    const chart = el('div', 'ad-bars ad-pair'); chart.id = id; chart.append(inner);
    return chart;
  }
  function renderNaverDetail() {
    const n = state.naver;
    const section = $('#adNaverDetail');
    section.hidden = !n.connected || state.filters.platform !== 'naver';
    if (section.hidden) return;
    const summary = $('#adNaverSummary'); const body = $('#adNaverBody');
    if (n.loading || !n.result) { summary.textContent = '네이버에서 불러오는 중이에요…'; body.replaceChildren(); return; }
    if (!n.result.detail) { summary.textContent = n.result.message; body.replaceChildren(); return; }
    const view = Ad.naverDetailView(n.result.detail);
    if (!view.totals.impressions) { summary.textContent = '이 기간에는 네이버 광고가 보인 기록이 없어요.'; body.replaceChildren(); return; }
    summary.textContent = `${view.summary}${n.result.failed ? ' (일부 값은 받지 못했어요.)' : ''}`;
    const children = [];
    let chart = null;
    if (view.hours.length) {
      const max = Math.max(...view.hours.map((h) => h.impressions), 1);
      const bars = el('ul', 'ad-bar-line is-view'); bars.setAttribute('aria-label', '시간대별 노출');
      bars.append(...view.hours.map((h) => barCell('view', h.impressions, max, fmtShortCount(h.impressions), h.clicks ? `클릭 ${fmtInt(h.clicks)}` : '')));
      const axis = el('ul', 'ad-bar-axis');
      axis.append(...view.hours.map((h) => { const item = el('li', 'ad-bar-col'); item.append(el('p', 'ad-bar-label', h.label)); return item; }));
      const inner = el('div', 'ad-bars-inner'); inner.append(bars, axis);
      chart = el('div', 'ad-bars'); chart.id = 'adNaverHours'; chart.append(inner);
      children.push(el('h4', 'ad-naver-title', '시간대별 노출 (0시 ~ 23시)'), chart);
    }
    const pair = el('div', 'ad-stat-pair'); pair.append(shareStats('기기', view.devices), shareStats('지역(시·도)', view.regions, 5));
    children.push(pair);
    if (view.weekdays.length) children.push(el('h4', 'ad-naver-title', '요일별 노출·클릭'), pairChart('adNaverWeek', '요일별', view.weekdays));
    body.replaceChildren(...children);
  }

  // ---------- 추이 막대그래프(라이브러리 없음) ----------
  // 좁은 칸에 들어가도록 큰 금액은 "만" 단위로 줄인다.
  const fmtShortCount = (n) => (n >= 10000 ? `${Math.round(n / 10000).toLocaleString('ko-KR')}만` : fmtInt(n));
  // 막대 한 칸: 값(필요하면 둘째 줄)과 막대. 높이는 같은 줄의 가장 큰 값을 기준으로 한다.
  // 높이를 %로 주면 값 글자와 합쳐 칸을 넘을 때 줄어들어 값이 달라도 같아 보이므로, 막대가 쓸 수 있는 px 안에서 계산한다.
  const BAR_MAX_PX = { view: 120, click: 88 };
  function barCell(kind, value, max, text, sub) {
    const cell = el('li', 'ad-bar-col');
    const bar = el('span', `ad-bar is-${kind}`); bar.style.height = `${value ? Math.max(Math.round((value / max) * BAR_MAX_PX[kind]), 4) : 0}px`; bar.setAttribute('aria-hidden', 'true');
    const label = el('span', 'ad-bar-value', text);
    if (sub) label.append(el('span', 'ad-bar-rate', sub));
    cell.append(label, bar);
    return cell;
  }
  // 지역 × 기간 표: 칸의 숫자와 색의 진하기로 어느 지역이 언제 변했는지 보여 준다.
  function regionTrend(rows, buckets) {
    const data2 = Ad.regionPeriods(rows, buckets);
    const clicksView = state.regionTrend === 'clicks';
    const max = clicksView ? data2.maxClicks : data2.maxImpressions;
    const box = el('div', 'ad-region-trend');
    const chips = el('div', 'msg-choices'); chips.id = 'adRegionTrendView'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '지역별 표에서 볼 값');
    makeChips(chips, [{ value: 'impressions', label: '노출' }, { value: 'clicks', label: '클릭' }], (v) => state.regionTrend === v, (v) => { state.regionTrend = v; renderAll(); });
    const table = el('table', `ad-table ad-heat${clicksView ? ' is-click' : ''}`); table.id = 'adRegionTrend';
    const head = el('tr'); head.append(el('th', '', '지역'));
    buckets.forEach((b) => {
      const th = el('th'); th.append(el('span', '', fmtDate(b.from)));
      if (b.from !== b.to) th.append(el('span', '', `~${fmtDate(b.to)}`));
      head.append(th);
    });
    const thead = el('thead'); thead.append(head);
    const tbody = el('tbody');
    tbody.append(...data2.rows.map((item) => {
      const tr = el('tr'); tr.append(el('td', 'ad-first', item.region));
      item.cells.forEach((cell) => {
        const value = clicksView ? cell.clicks : cell.impressions;
        const td = el('td');
        td.append(el('span', 'ad-heat-value', clicksView ? `${fmtInt(value)}회` : fmtInt(value)));
        if (clicksView) td.append(el('span', 'ad-bar-rate', cell.ctr === null ? '—' : fmtPct(cell.ctr)));
        if (value) td.style.setProperty('--heat', (value / max).toFixed(2));
        tr.append(td);
      });
      return tr;
    }));
    table.append(thead, tbody);
    const wrap = el('div', 'table-wrap'); wrap.append(table);
    box.append(el('h4', '', '지역별'), chips, wrap, el('p', 'ad-note', clicksView ? '진할수록 클릭이 많아요 · %는 클릭률이에요.' : '진할수록 노출이 많아요.'));
    return { box, wrap };
  }
  // ---------- 당근 자세히 보기(검색어·시간대) ----------
  const DAANGN_SORTS = [{ value: 'impressions', label: '노출 많은 순' }, { value: 'clicks', label: '클릭 많은 순' }, { value: 'noclick', label: '보였는데 클릭 없음' }];
  const KEYWORD_ROWS = 15;
  function renderDaangnDetail() {
    const d = state.daangn;
    const section = $('#adDaangnDetail');
    const rows = data().daangn;
    section.hidden = !rows.length || state.filters.platform !== 'daangn';
    if (section.hidden) return;
    makeChips($('#adDaangnSort'), DAANGN_SORTS, (v) => d.sort === v, (v) => { d.sort = v; d.all = false; renderDaangnDetail(); });
    const range = Ad.resolveRange(state.filters.period, getLocalDate(), { from: state.filters.from, to: state.filters.to });
    const view = Ad.daangnDetailView(rows, range || { from: '9999-01-01', to: '9999-01-01' }, d.sort);
    $('#adDaangnSummary').textContent = !range ? '기간을 확인해 주세요.' : view.through ? `${fmtDate(view.through)}까지 저장된 값이에요.` : '이 기간에는 저장된 값이 없어요.';
    const shown = d.all ? view.keywords : view.keywords.slice(0, KEYWORD_ROWS);
    renderTable($('#adKeywordTable'), ['검색어', '노출', '클릭', '클릭률', '광고비'],
      shown.map((k) => {
        const first = el('span', 'ad-gterm'); first.append(el('span', '', k.label));
        if (k.clicks) first.append(el('span', 'ad-badge is-good', '클릭 있음'));
        return { className: k.clicks ? 'is-hit' : '', cells: [{ node: first }, fmtInt(k.impressions), fmtInt(k.clicks), fmtPct(k.ctr), fmtWon(k.spend)] };
      }), '해당하는 검색어가 없어요.');
    const more = $('#adKeywordMore');
    more.hidden = view.keywords.length <= KEYWORD_ROWS;
    more.textContent = d.all ? '접기' : `검색어 모두 보기 (${fmtInt(view.keywords.length)}개)`;
    const box = $('#adDaangnHourBox');
    if (!view.hours.length) { box.replaceChildren(); return; }
    const used = view.hours.map((h, i) => (h.impressions || h.clicks ? i : -1)).filter((i) => i >= 0);
    const hours = used.length ? view.hours.slice(used[0], used[used.length - 1] + 1) : view.hours;
    box.replaceChildren(el('h4', 'ad-naver-title', '시간대별 노출·클릭'), pairChart('adDaangnHours', '시간대별', hours.map((h) => ({ ...h, label: String(h.hour) })), fmtInt));
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs = {}, text) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    if (text !== undefined) node.textContent = text;
    return node;
  }
  // 눈금의 맨 위 값: 최댓값보다 크고 반으로 나눠도 정수인 보기 좋은 수.
  function axisTop(max) {
    const unit = 10 ** Math.max(0, String(Math.ceil(max)).length - 1);
    return [1, 2, 4, 6, 8, 10].map((step) => step * unit).find((top) => top >= max && top >= 2);
  }
  // 한 그래프에 선 두 개. 노출은 왼쪽 눈금, 클릭은 오른쪽 눈금(크기가 많이 달라 눈금을 따로 둔다). 날짜를 누르면 아래에 그날 값이 나온다.
  function lineChart(days, width) {
    // 한 달치는 휴대폰에서도 양쪽 눈금이 보이게 화면 폭에 맞춘다. 그보다 길면 옆으로 밀어 본다.
    const narrow = width < 500;
    const H = 260; const left = narrow ? 34 : 44; const right = narrow ? 24 : 34; const top = 22; const bottom = 30;
    const W = Math.max(width, days.length * 7 + left + right);
    const plotW = W - left - right; const plotH = H - top - bottom;
    const x = (i) => left + (days.length === 1 ? plotW / 2 : (plotW - 16) * (i / (days.length - 1)) + 8);
    const tops = { impressions: axisTop(Math.max(...days.map((d) => d.impressions), 1)), clicks: axisTop(Math.max(...days.map((d) => d.clicks), 1)) };
    const y = (key, value) => top + plotH * (1 - value / tops[key]);
    const root = svg('svg', { class: 'ad-line', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '날짜별 노출과 클릭 선그래프' });
    [0, 0.5, 1].forEach((part) => {
      const gy = top + plotH * (1 - part);
      root.append(svg('line', { class: 'ad-line-grid', x1: left, x2: W - right, y1: gy, y2: gy }),
        svg('text', { class: 'ad-line-axis', x: left - 6, y: gy + 4, 'text-anchor': 'end' }, fmtShortCount(tops.impressions * part)),
        svg('text', { class: 'ad-line-axis', x: W - right + 6, y: gy + 4, 'text-anchor': 'start' }, fmtShortCount(tops.clicks * part)));
    });
    const cursor = svg('line', { class: 'ad-line-cursor', y1: top, y2: top + plotH });
    root.append(cursor);
    const step = Math.max(1, Math.ceil(days.length / Math.floor(plotW / 46)));
    days.forEach((d, i) => { if ((days.length - 1 - i) % step === 0) root.append(svg('text', { class: 'ad-line-axis', x: x(i), y: H - 8, 'text-anchor': 'middle' }, fmtDate(d.date))); });
    ['impressions', 'clicks'].forEach((key) => {
      const kind = key === 'impressions' ? 'view' : 'click';
      root.append(svg('polyline', { class: `ad-line-path is-${kind}`, points: days.map((d, i) => `${x(i)},${y(key, d[key])}`).join(' ') }));
      const peak = Math.max(...days.map((d) => d[key]));
      days.forEach((d, i) => {
        const cx = x(i); const cy = y(key, d[key]);
        const size = plotW / days.length < 14 ? 3 : 4.5;
        root.append(kind === 'view' ? svg('circle', { class: 'ad-line-dot is-view', cx, cy, r: size }) : svg('rect', { class: 'ad-line-dot is-click', x: cx - size + 0.5, y: cy - size + 0.5, width: size * 2 - 1, height: size * 2 - 1 }));
        // 숫자는 날이 적으면 모두, 많으면 가장 큰 날과 마지막 날에만 쓴다(클릭 0은 생략).
        const labelled = days.length <= 10 || (d[key] === peak && days.findIndex((o) => o[key] === peak) === i) || i === days.length - 1;
        if (!labelled || (kind === 'click' && !d[key])) return;
        const near = kind === 'click' && Math.abs(y('impressions', d.impressions) - cy) < 22 && cy + 20 < top + plotH;
        root.append(svg('text', { class: `ad-line-value is-${kind}`, x: cx, y: near ? cy + 18 : cy - 9, 'text-anchor': 'middle' }, fmtInt(d[key])));
      });
    });
    const readout = el('p', 'ad-line-readout'); readout.setAttribute('role', 'status');
    const pick = (i) => {
      const d = days[i];
      cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i));
      readout.textContent = `${fmtDate(d.date)} · 노출 ${fmtInt(d.impressions)}회 · 클릭 ${fmtInt(d.clicks)}회 · 광고비 ${fmtWon(d.spend)}`;
    };
    const band = days.length === 1 ? plotW : (plotW - 16) / (days.length - 1);
    days.forEach((d, i) => {
      const hit = svg('rect', { class: 'ad-line-hit', x: x(i) - band / 2, y: top, width: band, height: plotH + bottom });
      hit.addEventListener('click', () => pick(i)); hit.addEventListener('pointerenter', () => pick(i));
      root.append(hit);
    });
    pick(days.length - 1);
    return { root, readout };
  }
  function renderTrend(ctx) {
    const box = $('#adTrend');
    if (!ctx.range) { box.replaceChildren(); return; }
    const todayIso = getLocalDate();
    const days = Ad.dailySeries(ctx.cur, ctx.range, todayIso);
    if (!days.length) {
      const todayRows = ctx.cur.filter((r) => r.perf_date === todayIso);
      if (todayRows.length) {
        const t = Ad.summarize(todayRows);
        box.replaceChildren(el('p', 'ad-line-readout', `오늘(${fmtDate(todayIso)} 진행 중) · 노출 ${fmtInt(t.impressions)}회 · 클릭 ${fmtInt(t.clicks)}회 · 광고비 ${fmtWon(t.spend)}`), el('p', 'ad-note', '오늘 숫자는 아직 마감 전이라 선그래프는 어제까지로 그려요.'));
        return;
      }
      box.replaceChildren(el('p', 'ad-trend-empty', '이 기간에 저장된 광고 데이터가 없어요.'));
      return;
    }
    const end = days[days.length - 1].date;
    const keys = el('div', 'ad-line-keys');
    keys.append(el('p', 'ad-key is-view', '노출 (왼쪽 눈금)'), el('p', 'ad-key is-click', '클릭 (오른쪽 눈금)'));
    const wrap = el('div', 'ad-line-wrap');
    const chart = lineChart(days, (box.clientWidth || 640) - 2); // 소수점 폭에서 가로 스크롤 막대가 생기지 않게 조금 좁게
    wrap.append(chart.root);
    const noRegionInfo = state.filters.platform === 'naver' && ctx.cur.every((r) => (r.target_region || '기타') === '기타');
    const byRegion = noRegionInfo ? null : regionTrend(ctx.cur, Ad.periodBuckets(ctx.cur, { from: ctx.range.from, to: end }));
    box.replaceChildren(keys, wrap, chart.readout, el('p', 'ad-note', `${fmtDate(end)}까지예요(오늘은 빼요) · 두 선은 눈금이 달라요 · 날짜를 누르면 그날 값이 보여요.`), ...(byRegion ? [byRegion.box] : []));
    wrap.scrollLeft = wrap.scrollWidth;
    if (byRegion) byRegion.wrap.scrollLeft = byRegion.wrap.scrollWidth;
  }

  // ---------- 표 ----------
  function renderTable(table, headers, rows, emptyText) {
    const thead = el('thead'); const headRow = el('tr');
    headers.forEach((header) => headRow.append(el('th', '', header)));
    thead.append(headRow);
    const tbody = el('tbody');
    if (!rows.length) {
      const tr = el('tr'); const td = el('td', 'ad-empty-cell', emptyText); td.colSpan = headers.length; tr.append(td); tbody.append(tr);
    } else rows.forEach((row) => {
      const tr = el('tr', row.className || '');
      row.cells.forEach((cell, index) => {
        const td = el('td', index === 0 ? 'ad-first' : '');
        if (cell && typeof cell === 'object' && cell.node) td.append(cell.node); else td.textContent = cell;
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.replaceChildren(thead, tbody);
  }
  const badge = (status) => ({ node: el('span', `ad-badge is-${status.id}`, status.label) });

  function regionGroups(ctx) {
    const f = state.filters;
    const base = adFilterFor(ctx.range);
    const names = [...Ad.REGIONS];
    // 서울 지역과 "기타"는 기록이 있을 때만 줄을 만든다(없는 지역이 "광고 기록이 없는 지역"에 길게 나열되지 않게).
    for (const extra of [...Ad.EXTRA_REGIONS, '기타']) if (data().ads.some((r) => r.target_region === extra)) names.push(extra);
    return names.map((region) => {
      const s = Ad.summarize(Ad.filterRows(data().ads, { ...base, region }));
      const direct = Ad.directMetrics(salesIn(ctx.range, { region }), s.spend);
      const inc = Ad.kpiIncremental(experimentsFor(region, f.platform), data().sales, data().ads, getLocalDate());
      return { key: region, ...s, directRevenue: direct.directRevenue, directCount: direct.directCount, inc };
    });
  }
  function regionNameCell(group) {
    const box = el('span', 'ad-region-name', group.key);
    return { node: box };
  }
  function ctrCell(group) {
    const box = el('span', 'ad-ctr');
    const bar = el('span', 'ad-ctr-bar'); bar.setAttribute('aria-hidden', 'true');
    const fill = el('span'); fill.style.width = `${Math.round(group.share * 100)}%`; bar.append(fill);
    box.append(bar, el('strong', '', fmtPct(group.ctr)));
    return { node: box };
  }
  const REGION_SORT_OPTIONS = [{ value: 'clicks', label: '클릭 많은 순' }, { value: 'ctr', label: '클릭률 순' }, { value: 'revenue', label: '매출 순' }];
  // 광고로 온 매출 기록이 없으면 매출 순은 누를 수 없다.
  function renderRegionSort(hasRevenue) {
    if (state.regionSort === 'revenue' && !hasRevenue) state.regionSort = 'clicks';
    const box = $('#adRegionSort');
    makeChips(box, REGION_SORT_OPTIONS, (v) => state.regionSort === v, (v) => { state.regionSort = v; renderAll(); });
    box.querySelector('[data-value="revenue"]').disabled = !hasRevenue;
    $('#adRegionSortNote').hidden = hasRevenue;
  }
  // 문의·매출·증분 칸은 값이 생긴 뒤에만 보여 준다.
  function renderRegionTable(ctx) {
    if (!ctx.range) return;
    const groups = regionGroups(ctx);
    const hasRevenue = groups.some((g) => g.directRevenue && (g.impressions || g.clicks || g.spend));
    renderRegionSort(hasRevenue);
    const { active, idle } = Ad.rankRegions(groups, state.regionSort);
    const noRegionInfo = state.filters.platform === 'naver' && active.every((g) => g.key === '기타');
    $('#adRegionBlock').hidden = noRegionInfo;
    state.regionGroups = groups;
    if (noRegionInfo) return;
    const hasActions = active.some((g) => g.inquiries || g.directions);
    const hasInc = active.some((g) => g.inc.state === 'ok');
    const columns = [
      ['지역', regionNameCell],
      ['노출', (g) => fmtInt(g.impressions)],
      ['클릭', (g) => fmtInt(g.clicks)],
      ['클릭률', ctrCell],
      ['클릭당 비용', (g) => fmtWon(g.cpc)],
      ['광고비', (g) => fmtWon(g.spend)],
      ...(hasActions ? [['문의 / 길찾기', (g) => `${fmtInt(g.inquiries)} / ${fmtInt(g.directions)}`]] : []),
      ...(hasRevenue ? [['직접 매출', (g) => fmtWon(g.directRevenue)]] : []),
      ...(hasInc ? [
        ['증분 매출', (g) => (g.inc.state === 'ok' ? fmtWon(g.inc.incremental) : '측정 준비 중')],
        ['증분 ROAS', (g) => (g.inc.state === 'ok' ? fmtRoas(g.inc.roas) : '측정 준비 중')],
        ['판단 상태', (g) => badge(Ad.judgeStatus({ spend: g.spend, conversions: g.conversions, directRevenue: g.directRevenue || 0 }))]
      ] : [])
    ];
    const rows = active.map((g) => ({ cells: columns.map(([, cell]) => cell(g)) }));
    renderTable($('#adRegionTable'), columns.map(([header]) => header), rows, '이 기간에 광고가 나간 지역이 없어요.');
    const idleNote = $('#adRegionIdle');
    idleNote.hidden = !idle.length;
    idleNote.textContent = idle.length ? `광고 기록이 없는 지역: ${idle.join(' · ')}` : '';
    state.regionGroups = groups;
  }

  function codeRevenue(range, key) {
    const lowered = key.trim().toLowerCase();
    return salesIn(range).filter((s) => ['naver', 'daangn'].includes(s.platform) && s.confidence === 'direct' && s.ad_code && s.ad_code.trim().toLowerCase() === lowered).reduce((a, s) => a + s.amount, 0);
  }
  // 주의 필요 문장에 쓰는 캠페인·소재별 합계(직접 매출은 광고코드가 이름과 같은 매출만).
  function namedGroups(ctx, keyFn, label) {
    return Ad.groupSummaries(ctx.cur, keyFn).map((g) => ({ ...g, key: `${label} ${g.key}`, directRevenue: codeRevenue(ctx.range, g.key) }));
  }

  // 눈에 띄는 점이 없으면 칸 전체를 숨긴다.
  function renderInsights(ctx) {
    const list = $('#adInsights');
    const regions = ctx.range ? (state.regionGroups || []).filter((g) => g.spend > 0) : [];
    const lines = ctx.range ? [
      ...Ad.buildInsights(regions, { label: '지역' }),
      ...Ad.buildInsights(namedGroups(ctx, (r) => r.campaign_name, '캠페인'), { label: '캠페인' }),
      ...Ad.buildInsights(namedGroups(ctx, (r) => Ad.creativeName(r) || r.ad_group_name || '(이름 없음)', '소재·키워드'), { label: '소재' })
    ] : [];
    const unique = []; lines.forEach((line) => { if (!unique.some((u) => u.text === line.text)) unique.push(line); });
    list.replaceChildren(...unique.slice(0, 12).map((line) => el('li', `ad-insight is-${line.type}`, line.text)));
    $('#adInsightsSection').hidden = !unique.length;
  }

  // ---------- 네이버 가져오기 저장 ----------
  const UPSERT = 'on_conflict=perf_date,platform,campaign_name,ad_group_name,creative_or_keyword,target_region,time_slot';

  async function upsertAds(rows) {
    const body = rows.map((row) => ({ ...row, created_by: currentUser?.id || null }));
    const response = await api(`ad_performance?${UPSERT}`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error('upsert');
  }

  // 서버 함수 호출(키는 서버에만 있고, 여기서는 로그인 토큰만 보낸다).
  async function invokeFunction(name, body) {
    // 이 컴퓨터의 로컬 서버(tools/local-erp-server.js)로 열었으면 그 서버의 함수를 부른다. 이때는 로그인 토큰도 보내지 않는다.
    const local = name === 'ad-sync-google' ? '' : window.LOCAL_FUNCTIONS_URL;
    const send = () => fetch(`${local || config.supabaseUrl}/functions/v1/${name}`, {
      method: 'POST',
      headers: local ? { 'Content-Type': 'application/json' } : { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    let response = await send();
    // 로그인 확인이 만료돼 401이면 토큰을 새로 받아 한 번만 다시 보낸다.
    if (response.status === 401 && !local && typeof refreshAccessToken === 'function' && await refreshAccessToken()) response = await send();
    let parsed = null;
    try { parsed = await response.json(); } catch { /* 본문 없음 */ }
    return { status: response.status, body: parsed };
  }

  const SYNC_DAYS = 30;
  // 네이버에서 가져온 줄을 저장한다. 직접 입력·CSV로 넣은 줄은 덮어쓰지 않고 그대로 둔다(API로 가져온 줄만 새로 고침).
  async function syncNaver(resultBox) {
    const { from, to } = Ad.naverRange(SYNC_DAYS, getLocalDate());
    const fetched = await window.AdApi.fetchNaverAdsPerformance({ from, to }, invokeFunction);
    if (!fetched.connected || fetched.message) { resultBox.textContent = fetched.message || '네이버가 아직 연결되지 않았어요.'; return; }
    if (!fetched.rows.length) { resultBox.textContent = `${from} ~ ${to}에 가져올 성과가 없었어요.${fetched.skipped ? ` (날짜를 알 수 없는 ${fetched.skipped}줄은 제외했어요.)` : ''}`; return; }
    const rows = fetched.rows.map(window.AdApi.toDbRow);
    let existing;
    try { existing = await apiAll(`ad_performance?select=perf_date,platform,campaign_name,ad_group_name,creative_or_keyword,target_region,time_slot,source_type&platform=eq.naver&perf_date=gte.${from}&perf_date=lte.${to}`); }
    catch { resultBox.textContent = '기존 데이터를 확인하지 못해서 저장하지 않았어요. 다시 눌러 주세요.'; return; }
    const kinds = new Map(existing.map((row) => [Ad.rowKey(row), row.source_type]));
    const keep = rows.filter((row) => kinds.get(Ad.rowKey(row)) !== 'api' && kinds.has(Ad.rowKey(row)));
    const write = rows.filter((row) => !keep.includes(row));
    const refreshed = write.filter((row) => kinds.has(Ad.rowKey(row))).length;
    try { for (let i = 0; i < write.length; i += 200) await upsertAds(write.slice(i, i + 200)); }
    catch { resultBox.textContent = '저장하지 못했어요. 같은 버튼을 다시 누르면 이어서 저장돼요.'; return; }
    await reload();
    const parts = [`네이버에서 ${rows.length}줄을 가져와 ${write.length}줄을 저장했어요(새로 ${write.length - refreshed}줄 · 새로 고침 ${refreshed}줄).`];
    if (keep.length) parts.push(`직접 입력·CSV로 넣은 ${keep.length}줄은 그대로 두었어요.`);
    if (fetched.skipped) parts.push(`날짜를 알 수 없는 ${fetched.skipped}줄은 제외했어요.`);
    if (fetched.failed) parts.push(`캠페인 ${fetched.failed}개는 가져오지 못했어요. 다시 눌러 보세요.`);
    if (fetched.truncated) parts.push('캠페인이 많아 앞의 50개만 가져왔어요.');
    resultBox.textContent = parts.join(' ');
  }

  async function renderApiStatus() {
    const box = $('#adApiStatus');
    const naver = await window.AdApi.checkNaverStatus(invokeFunction);
    const row = (name, status) => el('p', 'ad-api-row', `${name}: ${status.connected ? '연결됨' : '아직 연결 안 됨'}`);
    const button = el('button', 'login-button', `네이버에서 지금 가져오기 (최근 ${SYNC_DAYS}일)`);
    button.type = 'button'; button.id = 'adNaverSync';
    const result = el('p', 'msg-hint', ''); result.id = 'adNaverResult'; result.setAttribute('role', 'status');
    state.syncApiButton = () => { button.disabled = !naver.connected; };
    state.syncApiButton();
    state.naver.connected = naver.connected;
    renderNaverDetail(); loadNaverDetail();
    button.addEventListener('click', async () => {
      button.disabled = true; result.textContent = '네이버에서 가져오는 중이에요. 잠시만 기다려 주세요…';
      try { await syncNaver(result); } catch { result.textContent = '가져오지 못했어요. 잠시 뒤 다시 눌러 주세요.'; } finally { state.syncApiButton(); }
    });
    box.replaceChildren(row('네이버 검색광고', naver), ...(naver.connected || !naver.message ? [] : [el('p', 'msg-hint', naver.message)]), button, result);
  }

  // ---------- 전체 그리기 ----------
  function buildContext() {
    const f = state.filters;
    const range = Ad.resolveRange(f.period, getLocalDate(), { from: f.from, to: f.to });
    $('#adCustomWarn').hidden = !(f.period === 'custom' && f.from && f.to && f.from > f.to);
    if (!range) return { range: null };
    const prevRange = Ad.previousRange(range);
    const cur = Ad.filterRows(data().ads, adFilterFor(range));
    const prev = Ad.filterRows(data().ads, adFilterFor(prevRange));
    return { range, prevRange, cur, prev };
  }

  // 구글 값은 서버에서만 받아 보며, 연결 전에는 0원이 아닌 미확인으로 표시한다.
  function renderGoogle() {
    const g = state.google;
    const detail = g.result?.detail;
    const rows = Array.isArray(detail?.rows) ? detail.rows : [];
    const status = $('#adGoogleStatus');
    const acct = detail?.accountName ? `연결된 구글 계정: ${detail.accountName}. ` : '';
    status.textContent = g.loading ? '구글 광고 실적을 불러오는 중이에요…' : g.result?.message || (g.result?.connected ? (rows.length ? `${acct}선택한 기간의 구글 광고 실적이에요.${detail.truncated ? ' 한 번에 받을 수 있는 양을 넘어서 아래 숫자는 일부 실적의 합계예요.' : ''}${detail.timeZone ? ` 기준 시간대: ${detail.timeZone}` : ''}` : `${acct}선택한 기간에 광고 실적이 없어요.`) : '아직 구글 광고와 연결되어 있지 않아서 숫자를 볼 수 없어요. 연결은 광고 담당자에게 요청해 주세요. 연결되면 이 자리에 나와요.');
    $('#adGoogleRetry').disabled = g.loading;
    const kpi = $('#adGoogleKpi');
    const table = $('#adGoogleTable');
    const body = $('#adGoogleBody');
    const now = $('#adGoogleNow');
    if (!detail) { kpi.replaceChildren(); table.replaceChildren(); body.replaceChildren(); now.replaceChildren(); now.hidden = true; return; }
    // 실적이 0이어도 지도·소재·상태는 보여 준다. 그리기는 ad-google-view.js가 맡는다.
    const parts = window.AdGoogleView.render({ el, fmtInt, fmtPct, renderTable, makeChips, kpiCard, pairChart, shareStats }, detail, rows, { rerender: renderGoogle });
    now.replaceChildren(...parts.now.childNodes); now.hidden = parts.now.hidden;
    kpi.replaceChildren(...parts.kpi);
    body.replaceChildren(...parts.body);
    const statusLabel = { ENABLED: '사용 중', PAUSED: '일시중지', REMOVED: '삭제됨' };
    renderTable(table, ['날짜', '캠페인', '현재 상태', '노출', '클릭', '광고비', '목표 달성'], rows.map((row) => ({ cells: [row.date || '—', row.campaign || '—', statusLabel[row.status] || '확인 필요', fmtInt(Number(row.impressions)), fmtInt(Number(row.clicks)), parts.money(Number(row.costMicros) / 1000000), Number(row.conversions || 0).toLocaleString('ko-KR')] })), '실적이 없어요.');
  }

  // 카카오는 DB에 저장된 값을 그대로 읽어 보여 준다(어제까지, 하루 1번 저장).
  function renderKakao(ctx) {
    const status = $('#adKakaoStatus'), kpi = $('#adKakaoKpi'), body = $('#adKakaoBody'), table = $('#adKakaoTable');
    window.AdKakaoView.renderAB($('#adKakaoAB'), el);
    const k = data().kakao;
    if (!state.loaded) { status.textContent = '카카오 광고 숫자를 불러오는 중이에요…'; kpi.replaceChildren(); body.replaceChildren(); table.replaceChildren(); return; }
    if (k.failed) { status.textContent = '카카오 광고 숫자를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'; kpi.replaceChildren(); body.replaceChildren(); table.replaceChildren(); return; }
    if (!ctx.range) { status.textContent = '기간을 확인해 주세요.'; kpi.replaceChildren(); body.replaceChildren(); table.replaceChildren(); return; }
    const view = window.AdKakaoCore.kakaoView(k, ctx.range);
    const parts = window.AdKakaoView.render({ el, fmtInt, fmtPct, kpiCard }, view);
    status.textContent = view.hasData
      ? `선택한 기간의 카카오 광고 실적이에요(${fmtDate(view.days[0].date)} ~ ${fmtDate(view.lastDate)}). 카카오는 어제까지의 숫자만 하루 한 번 저장돼요.`
      : (k.daily.length ? '선택한 기간에는 저장된 카카오 숫자가 없어요. 카카오는 어제까지의 숫자만 하루 한 번 저장돼요.' : '아직 저장된 카카오 숫자가 없어요. 광고는 12/11에 시작했고, 카카오는 어제 숫자부터 하루 한 번 저장돼요.');
    kpi.replaceChildren(...parts.kpi);
    body.replaceChildren(...parts.body);
    renderTable(table, ['날짜', '노출', '클릭', '반응', '손님', '광고비'], view.days.slice().reverse().map((day) => ({ cells: [fmtDate(day.date), fmtInt(day.impressions), fmtInt(day.clicks), fmtInt(day.reactions), day.users === null ? '—' : fmtInt(day.users), `${Math.round(day.cost).toLocaleString('ko-KR')}원${day.costSource === 'estimated' ? ' (예상)' : ''}`] })), '실적이 없어요.');
  }

  async function loadGoogle(range) {
    const g = state.google; const key = `${range.from}:${range.to}`;
    if (g.key === key) return;
    g.key = key; const request = ++g.request; g.loading = true; g.result = null; g.fetchedAt = null;
    if (state.filters.platform === 'google') renderGoogle();
    let result;
    try { result = await window.AdApi.fetchGoogleDetail({ from: range.from, to: range.to }, invokeFunction); }
    catch { result = { connected: false, detail: null, message: '구글 광고를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.' }; }
    if (request !== g.request) return;
    g.result = result; g.loading = false; g.fetchedAt = result.detail ? new Date().toISOString() : null;
    if (state.filters.platform === 'google') renderGoogle();
    renderCrossSummary(buildContext());
  }
  function renderAll() {
    if (!$('#adEfficiency')) return;
    $('#adEfficiency').dataset.platform = state.filters.platform;
    window.AdBalances?.show(state.filters.platform);
    const googleSelected = state.filters.platform === 'google';
    const kakaoSelected = state.filters.platform === 'kakao';
    $('#adEfficiency').classList.toggle('show-kakao-only', kakaoSelected);
    $('#adKakaoDetail').hidden = !kakaoSelected;
    $('#adKakaoBreakdown').hidden = !kakaoSelected;
    $('#adEfficiency').classList.toggle('show-google-only', googleSelected);
    $('#adGoogleDetail').hidden = !googleSelected;
    $('#adEntry').hidden = state.filters.platform !== 'naver';
    $('#adGoogleBreakdown').hidden = !googleSelected;
    if ($('#adNaverCampaignSection')) $('#adNaverCampaignSection').hidden = state.filters.platform !== 'naver';
    renderMode();
    const ctx = buildContext();
    window.AdComparison?.render(state.filters.platform,ctx.range,el);
    renderCrossSummary(ctx);
    // 전체 매체 한눈에 바에 구글 오늘/기간 실적도 바로 채워지도록 백그라운드 1회 로드
    if (ctx.range && state.loaded && state.google.key !== `${ctx.range.from}:${ctx.range.to}` && !state.google.loading) {
      loadGoogle(ctx.range);
    }
    if (kakaoSelected) { renderKakao(ctx); return; }
    if (googleSelected) {
      if (!ctx.range) { state.google.request += 1; state.google.key = ''; state.google.loading = false; state.google.result = { message: '기간을 확인해 주세요.' }; renderGoogle(); return; }
      renderGoogle();
      return;
    }
    renderKpi(ctx); renderAb(); renderNaverCampaigns(ctx); loadNaverDetail(); renderNaverDetail(); renderDaangnDetail(); renderTrend(ctx); renderRegionTable(ctx); renderInsights(ctx);
    if (state.syncApiButton) state.syncApiButton();
  }

  function start() {
    if (state.started || currentProfile?.role !== 'admin' || !$('#adEfficiency')) return;
    state.started = true;
    state.abCustom = loadCustomAb();
    state.abStart = savedAbStart();
    renderFilters(); initLogForm();
    window.AdBalances?.start();
    // 네이버 연결 확인은 광고 효율 메뉴를 처음 열 때만 한다(다른 화면에서 서버 함수를 부르지 않는다).
    // 두 번째부터는 메뉴를 열 때 자세한 값만 새로 불러온다.
    $('#adNav').addEventListener('click', () => { if (!state.naver.checked) { state.naver.checked = true; renderApiStatus(); } else loadNaverDetail(true); });
    $('#adAbStart').addEventListener('change', () => saveAbStart($('#adAbStart').value));
    $('#adAbAuto').addEventListener('click', () => saveAbStart(''));
    $('#adAbConfigToggle')?.addEventListener('click', () => { state.abConfigOpen = !state.abConfigOpen; renderAb(); });
    $('#adKeywordMore').addEventListener('click', () => { state.daangn.all = !state.daangn.all; renderDaangnDetail(); });
    $('#adGoogleRetry').addEventListener('click', () => { state.google.key = ''; renderAll(); });
    ['#adFrom', '#adTo'].forEach((selector) => $(selector).addEventListener('input', () => { state.filters.from = $('#adFrom').value; state.filters.to = $('#adTo').value; renderAll(); }));
    $('#adNav').addEventListener('click', reload);
    // 접혀 있을 때는 폭을 알 수 없으니 펼치면 그 폭에 맞춰 다시 그린다.
    $('#adTrendWrap').addEventListener('toggle', () => { if ($('#adTrendWrap').open) renderTrend(buildContext()); });
    // 화면 폭이 바뀌면 펼쳐 둔 그래프를 다시 그린다.
    let resizeTimer = null;
    window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if ($('#adTrendWrap').open) renderTrend(buildContext()); }, 200); });
    renderAll();
    reload();
  }

  window.AdView = { start };
  if (typeof currentProfile !== 'undefined' && currentProfile?.role === 'admin') start();
})();
