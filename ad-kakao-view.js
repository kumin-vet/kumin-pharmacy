// 카카오 "우리매장 알리기" 화면 그리기. 계산은 ad-kakao-core.js에서 하고, 여기서는 받은 값을 화면 조각으로만 만든다.
// 카카오가 준 글자(동 이름·반응 종류 등)는 모두 textContent로만 넣는다.
(function () {
  'use strict';
  const K = window.AdKakaoCore;
  const ui = { opened: new Set(), closed: new Set() };

  // h: ad-view.js의 공통 도구(el, fmtInt, fmtPct, renderTable, kpiCard), view: Kakao.kakaoView 결과
  function render(h, view) {
    const { el, fmtInt, fmtPct, kpiCard } = h;
    const t = view.totals;
    const won = (v) => (v === null || v === undefined ? '—' : `${Math.round(v).toLocaleString('ko-KR')}원`);
    const pct = (v) => (v === null || v === undefined ? '—' : fmtPct(v));
    const share = (v) => `${Math.round(v * 100)}%`; // 비중은 정수 %로 쉽게
    const note = (text, className = 'ad-note') => el('p', className, text);
    const md = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${m}/${d}`; };

    const section = (id, title, desc, children, defaultOpen) => {
      const box = el('details', 'ad-gsec'); box.id = id;
      box.open = defaultOpen ? !ui.closed.has(id) : ui.opened.has(id);
      box.addEventListener('toggle', () => {
        if (defaultOpen) { if (box.open) ui.closed.delete(id); else ui.closed.add(id); } else if (box.open) ui.opened.add(id); else ui.opened.delete(id);
      });
      box.append(el('summary', 'ad-gsec-title', title));
      if (desc) box.append(el('p', 'ad-gsec-desc', desc));
      box.append(...children);
      return box;
    };
    // 가로 막대: 이름 / 막대 / 숫자. 390px에서도 세로로 쌓여 가로로 넘치지 않는다.
    const bars = (items, valueText) => {
      const list = el('ul', 'ad-kbars');
      const max = Math.max(...items.map((x) => x.share), 0.0001);
      items.forEach((x) => {
        const li = el('li', 'ad-kbar');
        const track = el('span', 'ad-kbar-track'); const fill = el('span', 'ad-kbar-fill'); fill.style.width = `${Math.max(2, Math.round((x.share / max) * 100))}%`; track.append(fill);
        li.append(el('span', 'ad-kbar-name', x.name), track, el('span', 'ad-kbar-value', valueText(x)));
        list.append(li);
      });
      return list;
    };

    // ---------- 요약 카드 (4열 균등) ----------
    const kpi = [
      kpiCard(view.allEstimated ? '광고비(예상)' : '광고비', won(t.cost), view.allEstimated ? '노출 1회 0.5원 · 부가세 별도' : '카카오 화면 기준'),
      kpiCard('노출', `${fmtInt(t.impressions)}회`, t.usersPerDay === null ? '' : `하루 ${fmtInt(Math.round(t.usersPerDay))}명에게 보임`),
      kpiCard('클릭', `${fmtInt(t.clicks)}회`, `클릭률 ${pct(t.ctr)}`),
      kpiCard('반응', `${fmtInt(t.reactions)}건`, '전화·길찾기·공유 등')
    ];

    const body = [];
    // ---------- 핵심 발견 ----------
    const insights = K.kakaoInsights(view);
    const ins = el('div', 'ad-gins'); ins.id = 'adKakaoInsights';
    ins.append(el('h4', 'ad-gins-title', '핵심 발견'), el('p', 'ad-gins-desc', '숫자를 보고 먼저 알아 두면 좋은 것만 골랐어요.'));
    if (insights.caution) { const c = el('p', 'ad-gcaution', insights.caution); c.id = 'adKakaoCaution'; c.setAttribute('role', 'status'); ins.append(c); }
    if (insights.items.length) {
      const list = el('ol', 'ad-gins-list');
      insights.items.forEach((x) => {
        const card = el('li', `ad-gin is-${x.tone}`); card.dataset.insight = x.id;
        const act = el('p', 'ad-gin-action'); act.append(el('strong', '', '해 볼 것 '), x.action);
        card.append(el('span', 'ad-gin-badge', x.toneLabel), el('p', 'ad-gin-title', x.title), el('p', 'ad-gin-evidence', x.evidence), act);
        list.append(card);
      });
      ins.append(list);
    } else ins.append(note(view.hasData ? '아직 뚜렷하게 말씀드릴 내용이 없어요. 숫자가 더 쌓이면 여기에 정리돼요.' : '숫자가 쌓이면 여기에 알려 드릴게요.', 'ad-gempty'));
    body.push(ins);

    // ---------- 어디서 보여요 / 어떤 반응 ----------
    const where = [];
    where.push(el('h5', 'ad-gsub', '어디서 보였나요'));
    if (view.places.length) where.push(bars(view.places, (x) => `${fmtInt(x.impressions)}회 · ${share(x.share)}`));
    else where.push(note('아직 지면별 숫자가 없어요.', 'ad-gempty'));
    where.push(el('h5', 'ad-gsub', '어떤 반응이 있었나요'));
    if (view.reactionKinds.length) {
      where.push(bars(view.reactionKinds, (x) => `약 ${fmtInt(x.count)}건 · ${share(x.share)}`));
      where.push(note('반응 종류는 카카오가 비율만 알려 줘요. 건수는 전체 반응 수에서 계산한 어림값이에요.', 'ad-gsmall'));
    } else where.push(note('아직 반응이 없어요.', 'ad-gempty'));
    body.push(section('ksec-where', '어디서 보이고, 어떤 반응이 있었나요', '카카오톡과 카카오맵 중 어디서 많이 보였는지, 눌러 본 뒤 무엇을 했는지예요.', where, true));

    // ---------- 동네별 노출 ----------
    const area = [];
    if (view.areas.length) {
      area.push(bars(view.areas, (x) => `${fmtInt(x.impressions)}회 · ${share(x.share)}`));
      area.push(note('위치를 알 수 있는 손님만 동네별로 나뉘어요. 그래서 동네별 합계가 전체 노출과 다를 수 있어요.', 'ad-gsmall'));
    } else area.push(note('동네별 숫자는 노출이 생기면 나와요.', 'ad-gempty'));
    body.push(section('ksec-area', '어느 동네에 보였나요', '광고를 설정한 6개 동 중 어디에 많이 나갔는지예요.', area, true));

    // ---------- 광고 설정 보기(접힘) ----------
    const s = K.KAKAO_SETTINGS;
    const rows = [['기간', `${md(s.startDate)}부터, ${s.endDate}`], ['하루 예산', `${s.dailyBudget.toLocaleString('ko-KR')}원씩 · 합계 2,000원`], ['광고비', `노출 1회당 ${s.costPerImpression}원(부가세 별도)`], ['보이는 곳', s.places], ['동네', s.areas], ['대상', s.audience], ['비교 광고', `${s.creatives}개`]];
    const dl = el('dl', 'ad-kset');
    rows.forEach(([k, v]) => { const box = el('div'); box.append(el('dt', '', k), el('dd', '', v)); dl.append(box); });
    body.push(section('ksec-settings', '광고 설정 보기', `카카오 화면에서 ${md(s.checkedOn)}에 확인한 값이에요. 바뀌면 이 값은 따라가지 않아요.`, [dl], false));

    // ---------- 누가 눌렀나(접힘) ----------
    const age = [];
    if (view.ages.length) {
      age.push(bars(view.ages.slice(0, 8).map((x) => ({ ...x, name: x.label })), (x) => `약 ${fmtInt(x.clicks)}회 · ${share(x.share)}`));
      age.push(note('성별·연령은 카카오가 클릭 비율만 알려 줘요. 클릭 수는 그날 클릭에 비율을 곱한 어림값이에요.', 'ad-gsmall'));
    } else age.push(note('아직 성별·연령 숫자가 없어요.', 'ad-gempty'));
    body.push(section('ksec-age', '누가 눌렀나요', '광고를 누른 분의 성별·연령대예요.', age, false));

    return { kpi, body };
  }

  let report = { test: '46821-47464', pairs: {} };
  let request = 0;
  function renderAB(root, el, source = '') {
    const seq = ++request;
    const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
    if (local && !source) {
      fetch('./kakao-ab.local.json', { cache: 'no-store',
        headers: window.LOCAL_FUNCTIONS_URL === location.origin && typeof accessToken !== 'undefined' && accessToken
          ? {Authorization: 'Bearer ' + accessToken} : {}
      })
        .then(response => {
          if (!response.ok) throw Error('missing');
          return response.json();
        }).then(next => {
          if (seq !== request) return;
          K.compareAB(next, today);
          report = next;
          renderAB(root, el, 'local');
        }).catch(() => {
          if (seq === request) renderAB(root, el, 'failed');
        });
    }
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const { days, excluded, totalDays, totals, imbalance } = K.compareAB(report, today);
    // 비교에서 제외된 날은 참고용으로만 보여 주고 공식 합계에는 더하지 않는다.
    const refDay = !days.length && excluded.at(-1);
    const title = el('div', 'ad-ab-head');
    const phase = today < '2026-12-16' ? '공정 비교 준비 중' : today > '2026-12-28' ? '기간 종료' : '비교 기간';
    title.append(el('h4', '', '카카오 A/B 테스트'), el('span', 'ad-ab-label', phase));
    const grid = el('div', 'ad-ab');
    const count = n => n == null ? '—' : n.toLocaleString('ko-KR');
    const pct = n => n == null ? '—' : (n * 100).toFixed(2) + '%';
    for (const [key, type, copy] of [['A', '기본 자동 구성', '매장 기본 자동 문구 (구민동물병원)'], ['B', '증상 질문', '강아지가 자꾸 긁나요?']]) {
      const card = el('article', 'ad-ab-card'), v = totals[key];
      if (refDay) {
        const previous = report.pairs[refDay][key];
        card.append(el('p','ad-ab-today','12/' + refDay + ' 참고 · 비교 제외'));
        card.append(el('p','ad-ab-title',key + '안 · ' + copy));
        const metrics = el('div','ad-ab-hero');
        for (const [label,value] of [['클릭',count(previous.c)+'회'],['노출',count(previous.i)+'회']]) {
          const box = el('div','ad-ab-hero-item');
          box.append(el('span','',label),el('strong','',value)); metrics.append(box);
        }
        card.append(metrics,el('p','ad-ab-progress','참고 클릭률 ' + pct(previous.i ? previous.c / previous.i : null)));
        grid.append(card);continue;
      }
      const head = el('p', 'ad-ab-title');
      head.append(el('span', 'ad-ab-label', key + '안 · ' + type), el('span', '', copy));
      const hero = el('div', 'ad-ab-hero');
      for (const [label, value] of [['클릭률', pct(v.ctr)], ['반응', count(v.r)]]) {
        const box = el('div', 'ad-ab-hero-item');
        box.append(el('span', '', label), el('strong', '', value));
        hero.append(box);
      }
      const list = el('dl', 'ad-ab-numbers');
      for (const [label, value] of [['노출', count(v.i)], ['클릭', count(v.c)]]) {
        const item = el('div');
        item.append(el('dt', '', label), el('dd', '', value));
        list.append(item);
      }
      const bar = el('span', 'ad-ab-bar'), fill = el('span');
      fill.style.width = (totalDays ? (100 * days.length / totalDays) : 0) + '%';
      bar.append(fill);
      card.append(head, hero, list, bar, el('p', 'ad-ab-progress', '비교한 날 ' + days.length + ' / ' + totalDays + '일'));
      grid.append(card);
    }
    const guard = imbalance === 'waiting'
      ? el('p', 'ad-gcaution', `한쪽 광고가 아직 첫 노출 전이에요 (A ${count(totals.A.i)}회 · B ${count(totals.B.i)}회). 두 광고 모두 노출된 뒤 비교해 주세요.`)
      : imbalance === 'skewed'
        ? el('p', 'ad-gcaution', `한쪽 광고에 노출이 크게 쏠렸어요 (A ${count(totals.A.i)}회 · B ${count(totals.B.i)}회). 노출 차이가 크면 문구 우열을 단정하기 어려워요.`)
        : null;
    if (guard) guard.setAttribute('role', 'status');
    const excludedNote = excluded.length ? ` · 12/${excluded.join(', 12/')} 제외(A안 일부 소재 보류)` : '';
    const message = el('p', 'ad-note', days.length
      ? '공통 집계 ' + days.length + '/' + totalDays + '일 · 마지막 비교일 12/' + days.at(-1) + excludedNote + ' · 두 광고 모두 정상 승인된 날만 비교해요.'
      : (today <= '2026-12-16' ? '첫 비교일은 12/16이에요. 12/17 오전 10시 15분에 마감 자료를 수집할 예정이에요.' : '두 광고의 마감 실적이 모두 도착하면 비교가 시작돼요.') + excludedNote);
    message.setAttribute('role', 'status');
    const file = el('input');
    file.type = 'file';
    file.accept = '.json';
    file.hidden = true;
    const button = el('button', 'msg-choice', '파일 직접 선택');
    button.type = 'button';
    button.onclick = () => file.click();
    file.onchange = async () => {
      const selected = file.files[0];
      if (!selected) return;
      try {
        if (selected.size > 100000) throw Error('size');
        const next = JSON.parse(await selected.text());
        K.compareAB(next, today);
        report = next;
        renderAB(root, el, 'manual');
      } catch {
        message.textContent = '파일을 확인해 주세요. KuminAds 폴더의 kakao-ab.json을 선택해 주세요.';
        file.value = '';
      }
    };
    const controls = el('div', 'ad-ab-head');
    if (local && source !== 'failed') {
      const refresh = el('button', 'msg-choice', '저장된 실적 새로고침');
      refresh.type = 'button';
      refresh.onclick = () => renderAB(root, el);
      controls.append(el('span', 'ad-note', source === 'manual' ? '직접 선택한 파일이에요.' :
        source ? '이 PC의 수집 결과 · 매일 오전 10시 15분 수집 예정' : '저장된 실적을 확인하고 있어요.'), refresh, file);
    } else {
      controls.append(el('span', 'ad-note', source === 'failed' ? '자동으로 읽지 못했어요. KuminAds 폴더의 kakao-ab.json을 선택하세요.' : 'KuminAds 폴더에서 kakao-ab.json을 선택하세요.'), button, file);
    }
    root.replaceChildren(title, el('p', 'ad-ab-period', '2026. 12. 16 ~ 12. 28 · 하루 각 1,000원 (12/15은 A안 일부 보류 후 17:00 복원돼 제외)'), ...(guard ? [guard] : []), grid, message, controls);
  }

  window.AdKakaoView = { render, renderAB };
})();
