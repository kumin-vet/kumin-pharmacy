// 구글 광고 자세히 보기 화면 그리기. 계산은 ad-core.js(Ad.google*)에서 하고, 여기서는 받은 값을 화면 조각으로만 만든다.
// 구글이 준 글자(검색어·소재 문구·캠페인 이름)는 모두 textContent로만 넣는다.
(function () {
  'use strict';
  const Ad = window.AdCore;
  const TERM_ROWS = 15;
  const ASSET_ROWS = 20;
  const ui = { sort: 'clicks', allTerms: false, allAssets: false, closed: new Set(), opened: new Set(), map: null, bound: false };

  const FAILED_NAMES = {
    hours: '시간대', weekdays: '요일', devices: '기기', keywords: '키워드', searchTerms: '검색어', campaignSearchTerms: '검색어', regions: '지역', networks: '보이는 곳',
    assetGroups: '묶음별 실적', assets: '소재 실적', assetTexts: '소재 목록', assetPolicy: '소재 심사 상태', topCombinations: '잘 보인 조합', campaignStatus: '광고 상태',
    assetGroupStatus: '광고 상태', locationSettings: '노출 지역', searchThemes: '검색 힌트', conversionActions: '목표 달성 기준', conversionsByAction: '목표 달성 종류',
    extraMetrics: '보조 숫자', ageRanges: '연령', genders: '성별'
  };

  // 화면 조각을 만드는 도구. h는 ad-view.js가 넘겨 주는 공통 도구(el, fmtInt, fmtPct, renderTable, makeChips, kpiCard, pairChart, shareStats).
  function build(h, detail, rows, context) {
    const { el, fmtInt, fmtPct, renderTable, makeChips, kpiCard, pairChart, shareStats } = h;
    const view = Ad.googleDetailView(detail);
    const t = view.totals;
    const currency = /^[A-Z]{3}$/.test(detail.currencyCode || '') ? detail.currencyCode : '';
    const money = (value) => {
      if (value === null || value === undefined || Number.isNaN(value) || !currency) return '—';
      if (currency === 'KRW') return `${Math.round(Number(value)).toLocaleString('ko-KR')}원`;
      return `${Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 2 })} ${currency}`;
    };
    const micros = (value) => (value === null || value === undefined ? '—' : money(Number(value) / 1000000));
    const pct = (value) => (value === null || value === undefined ? '—' : fmtPct(value));
    const conv = (value) => Number(Number(value || 0).toFixed(2)).toLocaleString('ko-KR');
    const wrapOf = (node) => { const w = el('div', 'table-wrap'); w.append(node); return w; };
    const note = (text, className = 'ad-note') => el('p', className, text);

    // 접고 펼 수 있는 구역. 제목 아래에 한 줄 설명을 둔다.
    const section = (id, title, desc, children) => {
      const box = el('details', 'ad-gsec'); box.id = id;
      box.open = !ui.closed.has(id);
      box.addEventListener('toggle', () => { if (box.open) ui.closed.delete(id); else ui.closed.add(id); });
      const summary = el('summary', 'ad-gsec-title', title);
      box.append(summary, el('p', 'ad-gsec-desc', desc), ...children);
      return box;
    };
    // 자세히 보기 묶음: 기본은 접혀 있고, 제목 옆에 한 줄 요약을 둔다. 연 상태는 다시 그려도 유지한다.
    const group = (id, title, summaryText, children) => {
      const box = el('details', 'ad-ggroup'); box.id = id;
      box.open = ui.opened.has(id);
      box.addEventListener('toggle', () => { if (box.open) ui.opened.add(id); else ui.opened.delete(id); });
      const head = el('summary', 'ad-ggroup-head');
      head.append(el('span', 'ad-ggroup-title', title), el('span', 'ad-ggroup-sum', summaryText));
      const inner = el('div', 'ad-ggroup-body'); inner.append(...children);
      box.append(head, inner);
      return box;
    };
    const subTitle = (text) => el('h5', 'ad-gsub', text);

    // ---------- 지금 상태 ----------
    const status = Ad.googleStatusView(detail);
    const now = el('div', 'ad-gnow'); now.id = 'adGoogleNow';
    const cards = el('div', 'ad-gnow-grid');
    const settingCards = el('div', 'ad-gnow-grid');
    const item = (label, value, tone, target = cards) => {
      const card = el('div', 'ad-gnow-item');
      const v = el('strong', `ad-gnow-value${tone ? ` is-${tone}` : ''}`, value);
      card.append(el('span', 'ad-gnow-label', label), v);
      target.append(card);
    };
    const many = status.campaigns.length > 1;
    if (status.adState && !many) item('광고 상태', status.adState.label, status.adState.tone);
    if (status.budgetMicros && !many) item('하루 예산', micros(status.budgetMicros));
    // 아래 네 가지는 매일 보는 성과가 아니라 광고 설정이라, "광고 설정 보기" 접힌 묶음에 둔다.
    if (status.strength) item('광고 강도', status.strength, '', settingCards);
    if (status.bidding) item('입찰 방식', status.bidding, '', settingCards);
    if (status.regionCount || status.wideArea) item('노출 지역', status.wideArea ? '대한민국 전체' : `${status.regionCount}곳`, status.wideArea ? 'bad' : '', settingCards);
    if (status.conversions.length) item('목표 달성 기준', status.conversions.join(', '), '', settingCards);
    if (many) {
      const list = el('ul', 'ad-gnow-camps'); list.id = 'adGoogleCampaignStates';
      status.campaigns.forEach((c) => list.append(el('li', '', `${c.name} · ${c.type} · ${c.state ? c.state.label : '상태 확인 중'} · 하루 예산 ${c.budgetMicros ? micros(c.budgetMicros) : '—'}`)));
      now.append(list);
    }
    if (cards.childElementCount) now.append(cards);
    if (status.wideArea) {
      const warn = el('p', 'ad-gwarn', '노출 지역이 대한민국 전체로 보여요. 약국 가까운 동네만 고르면 광고비를 아낄 수 있어요. 구글 광고에서 지역을 좁혀 주세요.');
      warn.setAttribute('role', 'alert'); now.append(warn);
    }
    if (!cards.childElementCount && !status.wideArea && !many) now.hidden = true;

    // ---------- 요약 카드 (4열 균등) ----------
    const kpi = [
      kpiCard('광고비', micros(t.costMicros), t.clicks ? `클릭당 ${micros(t.cpcMicros)}` : ''),
      kpiCard('노출', `${fmtInt(t.impressions)}회`),
      kpiCard('클릭', `${fmtInt(t.clicks)}회`, `클릭률 ${pct(t.ctr)}`),
      kpiCard('목표 달성', `${conv(t.conversions)}건`, '전화·길찾기 같은 행동')
    ];

    const body = [];
    const groups = { where: [], words: [], conv: [], camp: [] };

    // ---------- 핵심 발견 (중요 2건 기본 노출, 나머지 참고는 접기) ----------
    const insights = Ad.googleInsights(detail);
    const ins = el('div', 'ad-gins'); ins.id = 'adGoogleInsights';
    ins.append(el('h4', 'ad-gins-title', '핵심 발견'), el('p', 'ad-gins-desc', '숫자를 보고 먼저 알아 두면 좋은 것만 골랐어요.'));
    if (insights.caution) { const c = el('p', 'ad-gcaution', insights.caution); c.id = 'adGoogleCaution'; c.setAttribute('role', 'status'); ins.append(c); }
    const makeInsightCard = (x) => {
      const card = el('li', `ad-gin is-${x.tone}`); card.dataset.insight = x.id;
      const act = el('p', 'ad-gin-action'); act.append(el('strong', '', '해 볼 것 '), x.action);
      card.append(el('span', 'ad-gin-badge', x.toneLabel), el('p', 'ad-gin-title', x.title), el('p', 'ad-gin-evidence', x.evidence), act);
      return card;
    };
    if (insights.items.length) {
      const rank = { check: 0, good: 1, info: 2 };
      const sorted = [...insights.items].sort((a, b) => (rank[a.tone] ?? 9) - (rank[b.tone] ?? 9));
      const primary = sorted.slice(0, 2);
      const extra = sorted.slice(2);
      const list = el('ol', 'ad-gins-list');
      primary.forEach((x) => list.append(makeInsightCard(x)));
      ins.append(list);
      if (extra.length) {
        const more = el('details', 'ad-gmini ad-gins-more');
        more.append(el('summary', '', `참고 내용 더 보기 (${extra.length}건)`));
        const moreList = el('ol', 'ad-gins-list');
        extra.forEach((x) => moreList.append(makeInsightCard(x)));
        more.append(moreList);
        ins.append(more);
      }
    } else ins.append(note('아직 뚜렷하게 말씀드릴 내용이 없어요. 숫자가 더 쌓이면 여기에 정리돼요.', 'ad-gempty'));
    body.push(ins);

    // ---------- A/B 테스트(캠페인 비교): 당근·네이버와 통일된 카드 양식 ----------
    const abTest = Ad.googleAbTestView(detail);
    if (abTest.ready) {
      const md = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${m}/${d}`; };
      const todayIso = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
      const wrap = el('div', 'ad-ab ad-gab'); wrap.id = 'adGoogleCampaignCompare';
      [abTest.a, abTest.b].forEach((c, idx) => {
        const card = el('article', 'ad-ab-card');
        const roleText = idx === 0 ? 'A · 자동 최적화' : 'B · 검색 광고';
        const title = el('p', 'ad-ab-title');
        title.append(el('span', `ad-ab-label${idx === 0 ? ' is-keep' : ''}`, roleText), el('span', '', c.name));
        card.append(title, note(`${c.state ? c.state.label : '상태 확인 중'} · 하루 예산 ${c.budgetMicros ? micros(c.budgetMicros) : '—'}`));
        if (!c.started) card.append(note('아직 광고가 나가지 않았어요. 첫 노출이 생기면 숫자가 채워져요.', 'ad-gempty'));
        const hero = el('div', 'ad-ab-hero');
        [
          ['클릭률', pct(c.ctr)],
          ['목표 달성', `${conv(c.conversions)}건`]
        ].forEach(([name, value]) => {
          const box = el('div', 'ad-ab-hero-item');
          box.append(el('span', '', name), el('strong', '', value));
          hero.append(box);
        });
        const nums = el('dl', 'ad-ab-numbers');
        [['노출', `${fmtInt(c.impressions)}회`], ['클릭', `${fmtInt(c.clicks)}회`], ['클릭당 광고비', micros(c.cpcMicros)], ['광고비', micros(c.costMicros)]].forEach(([name, value]) => {
          const box = el('div'); box.append(el('dt', '', name), el('dd', '', value)); nums.append(box);
        });
        const clickPct = Math.min(100, Math.round((c.clicks / abTest.minClicks) * 100));
        const bar = el('span', 'ad-ab-bar'); bar.setAttribute('aria-hidden', 'true');
        const fill = el('span'); fill.style.width = `${clickPct}%`; bar.append(fill);
        const done = c.clicks >= abTest.minClicks && abTest.completeDays >= abTest.minDays;
        card.classList.toggle('is-done', done);
        const todayRows = rows.filter((r) => r.date === todayIso && (c.campaignId ? String(r.campaignId) === String(c.campaignId) : r.campaign === c.name));
        const todayImp = todayRows.reduce((s, r) => s + Number(r.impressions || 0), 0);
        const todayClk = todayRows.reduce((s, r) => s + Number(r.clicks || 0), 0);
        const todayCost = todayRows.reduce((s, r) => s + Number(r.costMicros || 0), 0);
        const todayLine = (todayImp || todayClk || todayCost)
          ? el('p', 'ad-ab-today', `오늘 진행 중: 노출 ${fmtInt(todayImp)}회 · 클릭 ${fmtInt(todayClk)}회${todayCost ? ` · ${micros(todayCost)}` : ''}`)
          : null;
        card.append(hero, nums, bar, el('p', 'ad-ab-progress', done ? `비교 기준(클릭 ${abTest.minClicks}회 · ${abTest.minDays}일)을 넘었어요` : `클릭 ${fmtInt(c.clicks)} / ${abTest.minClicks}회 · ${abTest.days} / ${abTest.minDays}일째`), ...(todayLine ? [todayLine] : []));
        wrap.append(card);
      });
      const status = el('p', `ad-gab-status is-${abTest.status}`, abTest.message); status.id = 'adGoogleAbStatus'; status.setAttribute('role', 'status');
      const range = abTest.start ? note(`비교 구간 ${md(abTest.start)} ~ ${md(abTest.last)} (B안이 처음 나간 날부터 두 안을 같은 날짜로 맞췄어요)`, 'ad-gsmall') : null;
      body.push(section('gsec-abtest', '구글 A/B 테스트 · 자동 최적화 vs 검색 광고', '같은 지역에 나가는 자동 최적화(A안)와 검색 광고(B안) 중 어느 쪽이 더 잘 되는지 나란히 비교해요.', [status, ...(range ? [range] : []), wrap, note('두 광고는 같은 사람에게 함께 나갈 수 있어요. 기간(14일)과 클릭(30회)이 충분히 쌓인 뒤 함께 판단해요.', 'ad-gsmall')]));
    }
    if (view.summary) body.push(note(view.summary));

    // ---------- 1. 지역 지도 ----------
    const regionView = Ad.googleRegionView(detail);
    body.push(section('gsec-map', '어느 동네에 보였나요', '지도에서 동네를 누르거나 마우스를 올리면 그 동네의 숫자가 말풍선으로 나와요.', buildMap(regionView)));
    if (settingCards.childElementCount) {
      const box = el('details', 'ad-gsec'); box.id = 'gsec-settings'; box.open = ui.opened.has('gsec-settings');
      box.addEventListener('toggle', () => { if (box.open) ui.opened.add('gsec-settings'); else ui.opened.delete('gsec-settings'); });
      box.append(el('summary', 'ad-gsec-title', '광고 설정 보기'), el('p', 'ad-gsec-desc', '구글에 정해 둔 광고 방식이에요. 바꾸려면 구글 광고에서 고쳐야 해요.'), settingCards);
      body.push(box);
    }

    function buildMap(rv) {
      if (!rv.count) return [note(rv.wide ? '노출 지역이 대한민국 전체로 되어 있어서 동네별 숫자는 나누지 않았어요.' : '아직 노출 지역 정보를 받지 못했어요.', 'ad-gempty')];
      const map = el('div', 'ad-gmap'); map.id = 'adGoogleMap';
      const grid = el('div', 'ad-geo'); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', '노출 지역 지도(칸 지도)');
      const pop = el('div', 'ad-geo-pop'); pop.id = 'adGoogleMapPop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '지역 실적');
      const ctx = { map, pop, current: '', pinned: '', tiles: new Map() };
      const popText = (r) => (r.impressions ? `노출 ${fmtInt(r.impressions)}회, 클릭 ${fmtInt(r.clicks)}회, 클릭률 ${pct(r.ctr)}, 광고비 ${micros(r.costMicros)}, 목표 달성 ${conv(r.conversions)}건` : '아직 노출 없음');
      const shortName = (name) => name.replace(/\(.*\)$/, '').replace(/(구|시|군)$/, '');
      const makeTile = (r) => {
        const tile = el('button', `ad-geo-tile is-lv${r.level}`);
        tile.type = 'button'; tile.dataset.id = r.id; tile.dataset.level = String(r.level);
        tile.setAttribute('aria-haspopup', 'dialog'); tile.setAttribute('aria-expanded', 'false');
        tile.setAttribute('aria-label', `${r.name}: ${popText(r)}`);
        tile.append(el('span', 'ad-geo-name', shortName(r.name)), el('span', 'ad-geo-num', r.impressions ? fmtInt(r.impressions) : '없음'));
        if (r.tile) { tile.style.gridColumn = `${r.tile[0] + 1} / span ${r.tile[2]}`; tile.style.gridRow = String(r.tile[1] + 1); }
        ctx.tiles.set(r.id, { tile, region: r });
        tile.addEventListener('mouseenter', () => { if (!ctx.pinned) show(ctx, r.id); });
        tile.addEventListener('mouseleave', () => { if (!ctx.pinned) hide(ctx); });
        tile.addEventListener('focus', () => { if (!ctx.pinned && !ctx.quiet) show(ctx, r.id); });
        tile.addEventListener('blur', () => { if (!ctx.pinned) hide(ctx); });
        tile.addEventListener('click', (event) => {
          event.stopPropagation();
          if (ctx.pinned === r.id) { ctx.pinned = ''; hide(ctx); } else { ctx.pinned = r.id; show(ctx, r.id); }
        });
        return tile;
      };
      const placed = rv.regions.filter((r) => r.tile);
      const others = rv.regions.filter((r) => !r.tile);
      grid.append(...placed.map(makeTile));
      const legend = el('div', 'ad-geo-legend');
      legend.append(el('span', '', '노출 적음'), ...[1, 2, 3, 4].map((n) => { const s = el('span', `ad-geo-swatch is-lv${n}`); s.setAttribute('aria-hidden', 'true'); return s; }), el('span', '', '많음'), el('span', 'ad-geo-legend-none', '점선 칸은 아직 노출 없음'));
      map.append(grid);
      if (others.length) { const row = el('div', 'ad-geo-others'); row.append(...others.map(makeTile)); map.append(row); }
      map.append(legend, pop, note('칸으로 단순하게 그린 지도라 실제 모양·거리와는 달라요. 위쪽이 북쪽이에요. 칸 안의 숫자는 노출 횟수예요.'));
      ui.map = ctx;
      const list = el('table', 'ad-table ad-gtable'); list.id = 'adGoogleRegions';
      renderTable(list, ['동네', '노출', '클릭', '클릭률', '광고비', '목표 달성'], rv.regions.map((r) => ({ cells: r.impressions ? [r.name, fmtInt(r.impressions), fmtInt(r.clicks), pct(r.ctr), micros(r.costMicros), conv(r.conversions)] : [r.name, '아직 노출 없음', '—', '—', '—', '—'], className: r.impressions ? '' : 'is-quiet' })), '노출 지역이 없어요.');
      return [map, wrapOf(list)];
    }

    // ---------- 2. 클릭을 만든 말 ----------
    const terms = el('div', 'ad-gterms'); terms.id = 'adGoogleTerms';
    const chips = el('div', 'msg-choices'); chips.id = 'adGoogleTermSort'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '검색어 정렬');
    const termTable = el('table', 'ad-table'); termTable.id = 'adGoogleSearchTerms';
    const more = el('button', 'msg-choice', ''); more.type = 'button'; more.id = 'adGoogleTermMore';
    const fillTerms = () => {
      const sorted = Ad.googleTermsView(view.searchTerms, ui.sort);
      const shown = ui.allTerms ? sorted : sorted.slice(0, TERM_ROWS);
      renderTable(termTable, ['검색어', '노출', '클릭', '클릭률', '광고비', '목표 달성'], shown.map((k) => {
        const first = el('span', 'ad-gterm'); first.append(el('span', '', k.label));
        if (k.clicks) first.append(el('span', 'ad-badge is-good', '클릭 있음'));
        return { className: k.clicks ? 'is-hit' : '', cells: [{ node: first }, fmtInt(k.impressions), fmtInt(k.clicks), pct(k.ctr), micros(k.costMicros), conv(k.conversions)] };
      }), ui.sort === 'noclick' ? '보였는데 클릭이 없는 검색어가 없어요.' : '아직 기록이 없어요.');
      more.hidden = sorted.length <= TERM_ROWS;
      more.textContent = ui.allTerms ? '접기' : `검색어 모두 보기 (${fmtInt(sorted.length)}개)`;
    };
    makeChips(chips, Ad.GOOGLE_TERM_SORTS, (v) => ui.sort === v, (v) => { ui.sort = v; ui.allTerms = false; fillTerms(); });
    more.addEventListener('click', () => { ui.allTerms = !ui.allTerms; fillTerms(); });
    fillTerms();
    terms.append(chips, wrapOf(termTable), more);
    const termChildren = [terms];
    if (view.keywords.length) {
      const kwTable = el('table', 'ad-table'); kwTable.id = 'adGoogleKeywords';
      renderTable(kwTable, ['키워드', '일치 방식', '노출', '클릭', '클릭률', '광고비'], view.keywords.slice(0, TERM_ROWS).map((k) => ({ cells: [k.label, k.match || '—', fmtInt(k.impressions), fmtInt(k.clicks), pct(k.ctr), micros(k.costMicros)] })), '아직 기록이 없어요.');
      termChildren.push(subTitle('등록한 키워드'), wrapOf(kwTable));
    } else {
      termChildren.push(note('키워드별 기록은 아직 없어요. 퍼포먼스 맥스 광고는 키워드 대신 검색어를 보여 줘요. 위 표가 사람들이 실제로 친 말이에요.', 'ad-gempty'));
    }
    if (status.themes.length) {
      const hint = el('details', 'ad-gmini');
      hint.append(el('summary', '', `사장님이 넣어 둔 검색 힌트 ${status.themes.length}개 보기`));
      const ul = el('ul', 'ad-gthemes'); ul.append(...status.themes.map((x) => el('li', '', x)));
      hint.append(ul, note('힌트일 뿐이에요. 실제로 클릭을 만든 말은 위 검색어 표를 보세요.'));
      termChildren.push(hint);
    }
    groups.words.push(section('gsec-terms', '클릭을 만든 말', '사람들이 구글에서 실제로 친 말이에요. 클릭이 난 말은 초록색으로 표시돼요.', termChildren));

    // ---------- 3. A/B 테스트 준비 ----------
    const ab = Ad.googleAbView(detail);
    const abChildren = [];
    abChildren.push(subTitle('문구·소재 묶음 비교'));
    if (!ab.groups.length) abChildren.push(note('묶음 정보를 아직 받지 못했어요.', 'ad-gempty'));
    else {
      if (!ab.comparable) abChildren.push(note('비교할 묶음이 하나뿐이에요. 새 소재 묶음을 만들면 여기서 나란히 비교해요.', 'ad-gempty'));
      const wrap = el('div', 'ad-ab ad-gab'); wrap.id = 'adGoogleAb';
      ab.groups.forEach((g) => {
        const card = el('article', 'ad-ab-card'); card.classList.toggle('is-done', g.done);
        const title = el('p', 'ad-ab-title'); title.append(el('span', 'ad-ab-label', ab.groups.length > 1 ? `${g.label}안` : '현재'), el('span', '', g.name));
        const nums = el('dl', 'ad-ab-numbers');
        [['노출', `${fmtInt(g.impressions)}회`], ['클릭', `${fmtInt(g.clicks)}회`], ['클릭률', pct(g.ctr)], ['광고비', micros(g.costMicros)], ['클릭당 광고비', micros(g.cpcMicros)], ['목표 달성', `${conv(g.conversions)}건`]].forEach(([name, value]) => {
          const box = el('div'); box.append(el('dt', '', name), el('dd', '', value)); nums.append(box);
        });
        const bar = el('span', 'ad-ab-bar'); bar.setAttribute('aria-hidden', 'true'); const fill = el('span'); fill.style.width = `${Math.round(g.progress * 100)}%`; bar.append(fill);
        card.append(title);
        if (g.strength) card.append(el('p', 'ad-ab-progress', `광고 강도: ${g.strength}`));
        card.append(nums, bar, el('p', 'ad-ab-progress', g.done ? `노출 ${ab.target}회를 넘었어요` : `노출 ${fmtInt(g.impressions)} / ${ab.target}회`));
        wrap.append(card);
      });
      abChildren.push(wrap, note(`어느 쪽이 더 좋은지는 판정하지 않아요. 숫자만 나란히 보여 드려요. 묶음마다 노출이 ${ab.target}회쯤 쌓인 뒤에 비교하는 게 좋아요.`));
    }
    abChildren.push(subTitle('소재별 성과'));
    const assets = Ad.googleAssetView(detail);
    if (!assets.hasData) abChildren.push(note('소재 정보를 아직 받지 못했어요.', 'ad-gempty'));
    else {
      if (assets.review.length) {
        const rev = el('ul', 'ad-greview'); rev.id = 'adGoogleReview';
        assets.review.forEach((r) => {
          const parts = [`${r.fieldName} ${r.total}개`]; if (r.approved) parts.push(`승인 ${r.approved}`); if (r.reviewing) parts.push(`심사 중 ${r.reviewing}`); if (r.limited) parts.push(`일부 제한 ${r.limited}`); if (r.rejected) parts.push(`승인 안 됨 ${r.rejected}`);
          rev.append(el('li', r.rejected ? 'is-bad' : r.reviewing || r.limited ? 'is-wait' : '', parts.join(' · ')));
        });
        abChildren.push(el('p', 'ad-gsmall', '심사 상태'), rev);
      }
      const cmp = Ad.googleAssetCompareView(detail);
      const wrap = el('div', 'ad-gassets'); wrap.id = 'adGoogleAssets';
      wrap.append(note(`구글은 한 광고에 제목·설명·업체 이름을 함께 보여 줘요. 그래서 문구별 클릭을 모두 더하면 전체 클릭(${fmtInt(t.clicks)}회)보다 커지는 게 정상이에요. 같은 종류끼리만 비교하고, 노출이 ${cmp.minImpressions}회 미만인 문구는 아직 판단하지 않아요.`, 'ad-gsmall'));
      const VERDICT = { high: '평균보다 높아요', low: '평균보다 낮아요', same: '평균과 비슷해요', few: '노출이 적어 아직 몰라요' };
      let hidden = 0;
      cmp.groups.forEach((g) => {
        const rows = ui.allAssets ? g.items : g.items.slice(0, ASSET_ROWS); hidden += g.items.length - rows.length;
        wrap.append(subTitle(`${g.fieldName} · 평균 클릭률 ${pct(g.ctr)}`));
        if (!g.comparable) wrap.append(note(g.field === 'BUSINESS_NAME' ? '항상 함께 나가는 값이라 비교하지 않아요.' : '비교할 문구가 하나뿐이에요.', 'ad-gsmall'));
        const list = el('ul', 'ad-gasset-list');
        rows.forEach((a) => {
          const item = el('li', 'ad-gasset-item');
          item.append(el('p', 'ad-gasset-text', a.text), el('p', 'ad-gasset-nums', `노출 비중 ${pct(a.share)} · 클릭 ${fmtInt(a.clicks)}회 · 클릭률 ${pct(a.ctr)}`));
          if (a.verdict) item.append(el('span', `ad-gasset-verdict is-${a.verdict}`, VERDICT[a.verdict]));
          list.append(item);
        });
        if (!rows.length) list.append(el('li', 'ad-gempty', '문구가 없어요.'));
        wrap.append(list);
      });
      if (!cmp.groups.length) wrap.append(note('글자로 된 문구가 아직 없어요.', 'ad-gempty'));
      abChildren.push(wrap);
      if (hidden > 0 || (ui.allAssets && cmp.groups.some((g) => g.items.length > ASSET_ROWS))) {
        const btn = el('button', 'msg-choice', ui.allAssets ? '접기' : `문구 모두 보기 (${hidden}개 더)`); btn.type = 'button';
        btn.addEventListener('click', () => { ui.allAssets = !ui.allAssets; context.rerender(); });
        abChildren.push(btn);
      }
    }
    abChildren.push(subTitle('가장 잘 보인 조합'));
    const combos = Ad.googleCombinationView(detail);
    if (!combos.length) abChildren.push(note('아직 조합 기록이 없어요. 광고가 어느 정도 보인 뒤에 나와요.', 'ad-gempty'));
    else combos.forEach((g) => {
      const box = el('div', 'ad-gcombos'); box.append(el('p', 'ad-gsmall', g.group || '묶음'));
      g.combos.forEach((c, index) => {
        const card = el('div', 'ad-gcombo'); card.append(el('strong', '', `${index + 1}번 조합`));
        const ul = el('ul'); c.forEach((a) => ul.append(el('li', '', a.text ? `${a.fieldName}: ${a.text}` : a.fieldName))); card.append(ul); box.append(card);
      });
      abChildren.push(box);
    });
    groups.words.push(section('gsec-ab', '문구·소재 비교 (A/B 테스트)', '광고 문구나 사진 묶음을 두 가지로 만들어 어느 쪽에 반응이 오는지 볼 때 쓰는 자리예요.', abChildren));

    // ---------- 4. 보이는 곳 ----------
    const nets = Ad.googleNetworkView(detail);
    const netChildren = nets.length ? [shareStats('노출 비중', nets)] : [note('이 기간에 광고가 나간 곳 기록이 아직 없어요.', 'ad-gempty')];
    const netConv = Ad.googleNetworkConversionView(detail);
    if (nets.length && netConv.known) {
      netChildren.push(subTitle('곳별 클릭과 목표 달성'), note('"목표 달성"은 전화·길찾기 같은 행동이에요. 어느 곳의 클릭이 행동으로 이어졌는지 보세요.', 'ad-gsmall'));
      const netList = el('ul', 'ad-gasset-list'); netList.id = 'adGoogleNetworkConversions';
      netConv.items.forEach((n) => {
        const item = el('li', 'ad-gasset-item');
        const acts = n.actions.length ? ` (${n.actions.map((a) => `${a.name} ${conv(a.conversions)}건`).join(', ')})` : '';
        item.append(el('p', 'ad-gasset-text', n.name), el('p', 'ad-gasset-nums', `클릭 ${fmtInt(n.clicks)}회 · 광고비 ${micros(n.costMicros)}${n.conversions > 0 ? ` · 목표 달성 ${conv(n.conversions)}건${acts}` : ''}`));
        if (n.conversions > 0) item.append(el('p', 'ad-gasset-nums', `클릭 대비 ${pct(n.rate)} · 한 건당 광고비 ${micros(n.perConvMicros)}`));
        else if (n.clicks > 0) item.append(el('span', 'ad-gasset-verdict', '목표 달성 0건'));
        netList.append(item);
      });
      netChildren.push(netList);
    }
    groups.where.push(section('gsec-net', '광고가 나간 곳', '구글 검색, 지도, 유튜브 등 어디에서 광고가 보였는지 비중이에요.', netChildren));

    // ---------- 5. 기기·시간대·요일 ----------
    const timeChildren = [];
    if (view.days.length > 1) timeChildren.push(subTitle('날짜별 노출·클릭 (날짜는 일)'), pairChart('adGoogleDays', '날짜별', view.days.map((d) => ({ ...d, label: String(Number(d.date.slice(8))) })), fmtInt));
    if (view.hours.length) timeChildren.push(subTitle('시간대별 노출·클릭'), pairChart('adGoogleHours', '시간대별', view.hours.map((x) => ({ ...x, label: String(x.hour) })), fmtInt));
    if (view.devices.length) { const pair = el('div', 'ad-stat-pair'); pair.append(shareStats('기기', view.devices)); timeChildren.push(pair); }
    if (view.weekdays.length) timeChildren.push(subTitle('요일별 노출·클릭'), pairChart('adGoogleWeek', '요일별', view.weekdays));
    if (!timeChildren.length) timeChildren.push(note('이 기간에는 시간·요일·기기별 기록이 아직 없어요.', 'ad-gempty'));
    groups.where.push(section('gsec-time', '언제, 어떤 기기로 봤나요', '시간대·요일·기기별로 노출과 클릭을 나눠 본 거예요.', timeChildren));

    // ---------- 6. 전환·보조 숫자 ----------
    const cv = Ad.googleConversionView(detail);
    const extra = Ad.googleExtraView(detail, t);
    const convChildren = [];
    if (cv.items.length) {
      const box = el('div', 'ad-stat'); const dl = el('dl'); dl.id = 'adGoogleConversions';
      cv.items.forEach((c) => { const row = el('div'); row.append(el('dt', '', c.name), el('dd', '', `${conv(c.conversions)}건`)); dl.append(row); });
      box.append(dl); convChildren.push(box);
      if (cv.onlyOne) convChildren.push(note(`지금은 "${cv.items[0].name}"만 목표 달성으로 세고 있어요. 전화 문의 등을 더 추가하면 종류별로 나눠서 볼 수 있어요.`));
    } else convChildren.push(note('어떤 행동이 목표 달성으로 세어졌는지는 아직 받지 못했어요.', 'ad-gempty'));
    const extraCards = el('div', 'ad-kpi ad-gextra'); extraCards.id = 'adGoogleExtra';
    extraCards.append(kpiCard('반응한 비율', pct(extra.interactionRate), '광고를 본 사람 중 반응한 비율'), kpiCard('목표 달성 한 건당 비용', micros(extra.costPerConversionMicros)), kpiCard('전화 통화', extra.phoneCalls === null ? '—' : `${fmtInt(extra.phoneCalls)}건`));
    convChildren.push(extraCards);
    groups.conv.push(...convChildren);

    // ---------- 7. 연령·성별(값이 있을 때만) ----------
    const audience = Ad.googleAudienceView(detail);
    if (audience.ages.length || audience.genders.length) {
      const pair = el('div', 'ad-stat-pair');
      if (audience.ages.length) pair.append(shareStats('연령', audience.ages));
      if (audience.genders.length) pair.append(shareStats('성별', audience.genders));
      groups.where.push(section('gsec-aud', '어떤 분들이 봤나요', '구글이 알려 준 연령과 성별별 노출이에요. 알 수 없는 분도 있어요.', [pair]));
    }

    // ---------- 8. 캠페인별 ----------
    const statusLabel = { ENABLED: '사용 중', PAUSED: '일시중지', REMOVED: '삭제됨' };
    const campaignTable = el('table', 'ad-table'); campaignTable.id = 'adGoogleCampaigns';
    renderTable(campaignTable, ['캠페인', '현재 상태', '노출', '클릭', '클릭률', '광고비', '목표 달성'], view.campaigns.map((c) => ({ cells: [c.name || '—', statusLabel[c.status] || '확인 필요', fmtInt(c.impressions), fmtInt(c.clicks), pct(c.ctr), micros(c.costMicros), conv(c.conversions)] })), '캠페인이 없어요.');
    if (view.campaigns.length > 1) groups.camp.push(section('gsec-camp', '캠페인별 실적', '광고 묶음 전체(캠페인)별 합계예요.', [wrapOf(campaignTable)]));

    // ---------- 자세히 보기(묶음) ----------
    const sums = Ad.googleSectionSummaries(detail);
    const moreBox = el('div', 'ad-gmore'); moreBox.id = 'adGoogleMore';
    moreBox.append(el('h4', 'ad-gmore-title', '자세히 보기'), el('p', 'ad-gmore-desc', '궁금한 묶음을 눌러 열어 보세요.'));
    [['ggrp-where', '클릭은 어디서·언제 오나요', sums.where, groups.where], ['ggrp-words', '어떤 말·문구에 반응했나요', sums.words, groups.words], ['ggrp-conv', '목표 달성(전화·길찾기)과 비용은요', sums.conversion, groups.conv], ['ggrp-camp', '캠페인별로는 어떤가요', sums.campaign, groups.camp]]
      .filter(([, , , kids]) => kids.length).forEach(([id, title, text, kids]) => moreBox.append(group(id, title, text, kids)));
    body.push(moreBox);

    const failed = view.failed.filter((k) => k !== 'assetLookup');
    if (failed.length) body.push(note(`일부 값은 받지 못했어요: ${[...new Set(failed.map((k) => FAILED_NAMES[k] || k))].join(', ')}`));
    return { now, kpi, body, money };
  }

  // ---------- 지도 말풍선 ----------
  function show(ctx, id) {
    const found = ctx.tiles.get(id); if (!found) return;
    const { tile, region: r } = found;
    ctx.current = id;
    ctx.tiles.forEach(({ tile: other }, key) => { other.classList.toggle('is-active', key === id); other.setAttribute('aria-expanded', String(key === id && ctx.pinned === id)); });
    const h = ctx.format;
    const pop = ctx.pop;
    const rows = r.impressions ? [['노출', `${h.int(r.impressions)}회`], ['클릭', `${h.int(r.clicks)}회`], ['클릭률', h.pct(r.ctr)], ['광고비', h.micros(r.costMicros)], ['목표 달성', `${h.conv(r.conversions)}건`]] : [];
    const close = document.createElement('button'); close.type = 'button'; close.className = 'ad-geo-close'; close.textContent = '닫기';
    close.addEventListener('click', (event) => { event.stopPropagation(); const key = ctx.current; ctx.pinned = ''; hide(ctx); focusTile(ctx, key); });
    const head = document.createElement('strong'); head.className = 'ad-geo-title'; head.textContent = r.name;
    pop.replaceChildren(head);
    if (rows.length) {
      const dl = document.createElement('dl');
      rows.forEach(([k, v]) => { const row = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; row.append(dt, dd); dl.append(row); });
      pop.append(dl);
    } else { const p = document.createElement('p'); p.className = 'ad-geo-none'; p.textContent = '아직 노출 없음'; pop.append(p); }
    if (ctx.pinned === id) pop.append(close);
    pop.hidden = false;
    const mr = ctx.map.getBoundingClientRect(); const tr = tile.getBoundingClientRect();
    const width = Math.min(260, Math.max(160, mr.width - 16)); pop.style.width = `${width}px`;
    let left = tr.left - mr.left + tr.width / 2 - width / 2; left = Math.max(8, Math.min(left, mr.width - width - 8));
    let top = tr.bottom - mr.top + 6;
    if (top + pop.offsetHeight > mr.height && tr.top - mr.top - pop.offsetHeight - 6 >= 0) top = tr.top - mr.top - pop.offsetHeight - 6;
    pop.style.left = `${left}px`; pop.style.top = `${top}px`;
  }
  // 닫은 뒤 포커스를 돌려줄 때는 말풍선이 다시 열리지 않게 한다.
  function focusTile(ctx, key) {
    const found = ctx.tiles.get(key); if (!found) return;
    ctx.quiet = true; found.tile.focus({ preventScroll: true }); ctx.quiet = false;
  }
  function hide(ctx) {
    ctx.current = ''; ctx.pop.hidden = true;
    ctx.tiles.forEach(({ tile }) => { tile.classList.remove('is-active'); tile.setAttribute('aria-expanded', 'false'); });
  }
  // 문서 전체 Esc·바깥 누르기는 한 번만 연결하고, 지금 떠 있는 지도만 닫는다(다시 그려도 중복되지 않는다).
  function bindDocument() {
    if (ui.bound) return; ui.bound = true;
    document.addEventListener('keydown', (event) => {
      const ctx = ui.map; if (event.key !== 'Escape' || !ctx || !ctx.map.isConnected || ctx.pop.hidden) return;
      const key = ctx.current; ctx.pinned = ''; hide(ctx);
      focusTile(ctx, key);
    });
    document.addEventListener('click', (event) => {
      const ctx = ui.map; if (!ctx || !ctx.map.isConnected || ctx.pop.hidden) return;
      if (ctx.pop.contains(event.target)) return;
      ctx.pinned = ''; hide(ctx);
    });
  }

  // h: 공통 도구, detail: 서버 값, rows: 날짜별 줄, context: { rerender }
  function render(h, detail, rows, context) {
    bindDocument();
    ui.map = null;
    const parts = build(h, detail, rows, context);
    if (ui.map) {
      const micros = (v) => parts.money(Number(v) / 1000000);
      ui.map.format = { int: h.fmtInt, pct: (v) => (v === null || v === undefined ? '—' : h.fmtPct(v)), micros, conv: (v) => Number(Number(v || 0).toFixed(2)).toLocaleString('ko-KR') };
    }
    return parts;
  }
  window.AdGoogleView = { render };
})();
