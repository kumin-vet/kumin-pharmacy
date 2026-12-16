// 카카오 "우리매장 알리기" 광고 계산(화면과 무관한 순수 함수). 시험: node tests/ad-kakao-core.test.cjs
// 데이터는 DB 표(ad_kakao_*)에서 읽은 줄들이다. 카카오는 어제까지만, 하루 1번 저장된다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AdKakaoCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 2026-12-14 카카오 쉬운광고 화면에서 확인한 설정(화면의 "광고 설정 보기"에 그대로 보여 준다)
  const KAKAO_SETTINGS = {
    checkedOn: '2026-12-14', startDate: '2026-12-11', endDate: '12/28까지', dailyBudget: 1000, costPerImpression: 0.5,
    audience: '모든 성별, 모든 연령대', places: '카카오톡(더보기 탭 하단), 카카오맵 검색 결과', areas: '천호제1동, 명일제1동, 천호제3동 외 3곳(총 6개 동)', creatives: 2
  };
  const MIN_IMPRESSIONS = 500;   // 이보다 적으면 "참고만" 안내
  const MIN_DAYS = 3;
  const LOW_CLICKS = 100;        // 클릭이 이보다 적으면 좋다/나쁘다를 단정하지 않는다
  const TONE_LABELS = { good: '좋은 소식', check: '확인 필요', info: '참고' };
  const INSIGHT_MAX = 5;

  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const int = (v) => Math.round(num(v)).toLocaleString('ko-KR');
  const pctText = (r) => `${(r * 100).toFixed(r >= 0.095 || r === 0 ? 0 : 1)}%`;
  const won = (v) => `${int(v)}원`;
  const inRange = (row, range) => row && row.perf_date && (!range || ((!range.from || row.perf_date >= range.from) && (!range.to || row.perf_date <= range.to)));
  const pick = (rows, range) => (Array.isArray(rows) ? rows.filter((r) => inRange(r, range)) : []);

  // 선택한 기간의 값을 한꺼번에 정리한다. data = { daily, place, area, age, reaction }
  function kakaoView(data, range) {
    const d = data || {};
    const daily = pick(d.daily, range).sort((a, b) => (a.perf_date < b.perf_date ? -1 : 1));
    const days = daily.map((r) => {
      const impressions = num(r.impressions), clicks = num(r.clicks), reactions = num(r.reactions);
      const cost = r.cost_won === null || r.cost_won === undefined ? impressions * KAKAO_SETTINGS.costPerImpression : num(r.cost_won);
      return { date: r.perf_date, users: r.users === null || r.users === undefined ? null : num(r.users), impressions, clicks, reactions, cost, costSource: r.cost_source || 'estimated', ctr: impressions ? clicks / impressions : null };
    });
    const sum = (k) => days.reduce((s, x) => s + x[k], 0);
    const totals = { impressions: sum('impressions'), clicks: sum('clicks'), reactions: sum('reactions'), cost: sum('cost') };
    totals.ctr = totals.impressions ? totals.clicks / totals.impressions : null;
    totals.reactionRate = totals.clicks ? totals.reactions / totals.clicks : null;
    totals.costPerClick = totals.clicks ? totals.cost / totals.clicks : null;
    totals.costPerReaction = totals.reactions ? totals.cost / totals.reactions : null;
    const userDays = days.filter((x) => x.users !== null);
    // 손님 수는 날짜끼리 더하면 같은 분이 겹쳐 세어지므로 "하루 평균"만 낸다.
    totals.usersPerDay = userDays.length ? userDays.reduce((s, x) => s + x.users, 0) / userDays.length : null;
    const allEstimated = days.length > 0 && days.every((x) => x.costSource === 'estimated');

    const group = (rows, key, valueKey) => {
      const map = new Map();
      pick(rows, range).forEach((r) => { map.set(r[key], (map.get(r[key]) || 0) + num(r[valueKey])); });
      const total = [...map.values()].reduce((s, v) => s + v, 0);
      return [...map.entries()].map(([name, value]) => ({ name, value, share: total ? value / total : 0 })).sort((a, b) => b.value - a.value);
    };
    const places = group(d.place, 'place', 'impressions').map((x) => ({ name: x.name, impressions: x.value, share: x.share }));
    const areaRows = pick(d.area, range);
    const areaUsers = new Map();
    areaRows.forEach((r) => { if (r.users !== null && r.users !== undefined) areaUsers.set(r.area, (areaUsers.get(r.area) || 0) + num(r.users)); });
    const areas = group(d.area, 'area', 'impressions').map((x) => ({ name: x.name, impressions: x.value, share: x.share, users: areaUsers.has(x.name) ? areaUsers.get(x.name) : null }));
    const reactionKinds = group(d.reaction, 'kind', 'count_est').map((x) => ({ name: x.name, count: x.value, share: x.share }));

    // 성·연령: 카카오는 그날 클릭의 비율만 준다. 그날 클릭 수를 곱해 어림 클릭 수로 합친다.
    const clicksByDate = new Map(days.map((x) => [x.date, x.clicks]));
    const ageMap = new Map();
    pick(d.age, range).forEach((r) => {
      const key = `${r.gender}|${r.age_group}`;
      const est = num(r.click_share_pct) / 100 * (clicksByDate.get(r.perf_date) || 0);
      const cur = ageMap.get(key) || { gender: r.gender, ageGroup: r.age_group, clicks: 0 };
      cur.clicks += est; ageMap.set(key, cur);
    });
    // 비중의 기준은 "성·연령 값이 있는 날의 전체 클릭"이다(카카오가 준 비율의 합이 100%가 아니어도 부풀리지 않는다).
    const ageDates = new Set(pick(d.age, range).map((r) => r.perf_date));
    const ageTotal = [...ageDates].reduce((s, date) => s + (clicksByDate.get(date) || 0), 0);
    const ages = [...ageMap.values()].map((x) => ({ ...x, label: `${x.ageGroup} ${x.gender}`.replace(' 알 수 없음', '').replace(/^알 수 없음 /, ''), share: ageTotal ? x.clicks / ageTotal : 0 })).sort((a, b) => b.clicks - a.clicks);

    return {
      hasData: days.length > 0, days, totals, allEstimated, places, areas, ages, reactionKinds,
      lastDate: days.length ? days[days.length - 1].date : null, dayCount: days.length,
      budgetUsed: days.length ? totals.cost / days.length / KAKAO_SETTINGS.dailyBudget : null,
      reactionOverClickDays: days.filter((x) => x.reactions > x.clicks && x.clicks > 0).length
    };
  }

  // 핵심 발견 카드. 표본이 적으면 단정하지 않고 모두 "참고"로 표시한다.
  function kakaoInsights(view) {
    const t = view.totals;
    const items = [];
    const lowClicks = t.clicks < LOW_CLICKS;
    const add = (id, tone, priority, title, evidence, action) => items.push({ id, tone: lowClicks && tone === 'good' ? 'info' : tone, toneLabel: TONE_LABELS[lowClicks && tone === 'good' ? 'info' : tone], priority, title, evidence, action });
    if (!view.hasData) return { status: 'empty', caution: '', items: [], lowSample: false };

    const caution = (t.impressions < MIN_IMPRESSIONS || view.dayCount < MIN_DAYS)
      ? `아직 데이터가 적어요. ${view.dayCount}일, 노출 ${int(t.impressions)}회, 클릭 ${int(t.clicks)}회라서 아래 내용은 참고만 해 주세요.`
      : (lowClicks ? `클릭이 ${int(t.clicks)}회뿐이라 아직 결론 내기엔 일러요. 아래 내용은 참고만 해 주세요.` : '');

    if (t.impressions === 0) {
      add('nodata', 'check', 9.5, '이 기간에는 광고가 나가지 않았어요.', '저장된 노출이 0회예요.', '카카오 쉬운광고에서 광고 상태와 잔액을 확인해 보세요.');
    }
    // 1. 클릭은 있는데 반응이 없다 / 반응이 있다
    if (t.clicks >= 30 && t.reactions === 0) {
      add('reaction0', 'check', 10, `클릭 ${int(t.clicks)}회가 있었지만 전화·길찾기 같은 반응은 0건이에요.`, `광고비 ${won(t.cost)}를 쓰는 동안 기록된 반응이 없어요.`, '카카오맵 매장 화면에서 전화·길찾기 버튼이 잘 보이는지 확인해 보세요.');
    } else if (t.reactions >= 1 && t.clicks > 0) {
      const few = t.reactions < 5 ? ' 건수가 적어 우연일 수 있어요.' : '';
      add('reaction', 'good', 8, `클릭 ${int(t.clicks)}회 중 ${int(t.reactions)}건이 전화·길찾기 같은 반응으로 이어졌어요.`, `클릭 대비 ${pctText(t.reactionRate)}, 반응 1건당 광고비 ${won(t.costPerReaction)}.${few}`, '어떤 반응이 많은지 아래 "어떤 반응이 있었나"에서 확인해 보세요.');
    }
    // 2. 반응 종류 쏠림
    const reactionTotal = view.reactionKinds.reduce((s, x) => s + x.count, 0);
    if (reactionTotal >= 5 && view.reactionKinds.length) {
      const top = view.reactionKinds[0];
      if (top.share >= 0.5) {
        const call = view.reactionKinds.find((x) => /전화/.test(x.name));
        add('actionmix', 'info', 7, `반응의 ${pctText(top.share)}가 "${top.name}"이에요.`, `${top.name} 약 ${int(top.count)}건 / 전체 약 ${int(reactionTotal)}건(비율로 계산한 어림값).${call ? '' : ' 전화하기는 아직 없어요.'}`, top.name.includes('길') ? '직접 찾아오려는 분이 많다는 뜻일 수 있어요.' : '이 반응이 계속 이어지는지 지켜보세요.');
      }
    }
    // 3. 하루 예산을 얼마나 썼나
    if (view.dayCount >= MIN_DAYS && view.budgetUsed !== null) {
      const base = `하루 예산 ${won(KAKAO_SETTINGS.dailyBudget)} 중 하루 평균 ${won(t.cost / view.dayCount)}을 썼어요(예산의 ${pctText(view.budgetUsed)}).`;
      if (view.budgetUsed < 0.5) add('budget', 'check', 6, base, '예산의 절반도 쓰지 못했어요. 광고가 보이는 횟수가 적다는 뜻일 수 있어요.', '노출 지역(6개 동)이 좁아서일 수 있어요. 지역을 넓힐지 지켜보며 정하세요.');
      else if (view.budgetUsed >= 0.9) add('budget', 'info', 3, base, '예산을 거의 다 쓰고 있어요.', '효과를 확인한 뒤에 예산을 늘릴지 정하세요.');
    }
    // 4. 어느 동네·지면에 쏠렸나
    const areaImp = view.areas.reduce((s, x) => s + x.impressions, 0);
    if (areaImp >= MIN_IMPRESSIONS && view.areas.length) {
      const top = view.areas[0];
      if (top.share >= 0.6) add('area', 'info', 4, `노출의 ${pctText(top.share)}가 ${top.name}에 몰렸어요.`, `${top.name} 노출 ${int(top.impressions)}회 / 동네별 합계 ${int(areaImp)}회. 위치를 알 수 있는 손님만 동네별로 나뉘어요.`, '다른 동네에도 고르게 나가는지 며칠 더 지켜보세요.');
    }
    const placeImp = view.places.reduce((s, x) => s + x.impressions, 0);
    if (placeImp >= MIN_IMPRESSIONS && view.places.length) {
      const top = view.places[0];
      if (top.share >= 0.7) add('place', 'info', 3, `노출의 ${pctText(top.share)}가 ${top.name}에서 나왔어요.`, `${top.name} 노출 ${int(top.impressions)}회 / 전체 ${int(placeImp)}회.`, '두 지면 중 어느 쪽 클릭이 반응으로 이어지는지는 카카오가 나누어 주지 않아요. 전체 반응으로만 판단하세요.');
    }
    // 5. 누가 눌렀나
    const ageClicks = view.ages.reduce((s, x) => s + x.clicks, 0);
    if (ageClicks >= 50 && view.ages.length && view.ages[0].share >= 0.4) {
      add('age', 'info', 2, `누른 분은 ${view.ages[0].label}이(가) 가장 많아요.`, `클릭의 약 ${pctText(view.ages[0].share)}(비율로 계산한 어림값).`, '광고 문구가 이 분들께 맞는지 살펴보세요.');
    }
    // 6. 반응이 클릭보다 많은 날
    if (view.reactionOverClickDays > 0) {
      add('reactionOver', 'info', 1, `반응이 클릭보다 많은 날이 ${view.reactionOverClickDays}일 있어요.`, '광고를 누르지 않고 카카오맵 매장 화면에서 바로 전화·길찾기를 한 경우도 함께 세기 때문이에요.', '이상한 것이 아니에요. 참고만 하세요.');
    }
    items.sort((a, b) => b.priority - a.priority);
    return { status: 'ok', caution, items: items.slice(0, INSIGHT_MAX), lowSample: Boolean(caution) };
  }

  // 광고별 합계는 두 쪽 모두 정상 승인·마감된 날만 사용한다. 12/15은 A안 일부 소재 보류로 기본 제외한다. 매장 쿠폰 비용은 배분하지 않는다.
  const DEFAULT_KAKAO_EXCLUDE = ['15'];
  function compareAB(report, today) {
    if (report.test !== '46821-47464' || !report.pairs || typeof report.pairs !== 'object' || Array.isArray(report.pairs)) throw Error('report');
    const valid = n => Number.isSafeInteger(n) && n >= 0;
    const excludeSet = new Set(Array.isArray(report.excludeDays) ? report.excludeDays.map(String) : DEFAULT_KAKAO_EXCLUDE);
    const totalDays = 14 - [...excludeSet].filter((d) => /^(1[5-9]|2[0-8])$/.test(d)).length;
    const days = [];
    const excluded = [];
    for (const [day, row] of Object.entries(report.pairs)) {
      if (!/^(1[5-9]|2[0-8])$/.test(day) || !row || (!row.A && !row.B)) throw Error('day');
      for (const v of [row.A, row.B]) {
        if (v !== undefined && (!v || !valid(v.i) || !valid(v.c) || (v.r != null && !valid(v.r)))) throw Error('counts');
      }
      if (row.A && row.B && '2026-12-' + day < today) {
        if (excludeSet.has(day)) excluded.push(day);
        else days.push(day);
      }
    }
    days.sort();
    excluded.sort();
    const totals = {};
    for (const key of ['A', 'B']) {
      const sum = field => days.length && days.every(d => valid(report.pairs[d][key][field]))
        ? days.reduce((n, d) => n + report.pairs[d][key][field], 0) : null;
      const i = sum('i'), c = sum('c');
      totals[key] = { i, c, r: sum('r'), ctr: i ? c / i : null };
    }
    let imbalance = null;
    if (days.length && totals.A.i != null && totals.B.i != null) {
      const hi = Math.max(totals.A.i, totals.B.i), lo = Math.min(totals.A.i, totals.B.i);
      if (hi > 0 && lo === 0) imbalance = 'waiting';
      else if (lo > 0 && hi / lo >= 3 && hi - lo >= 20) imbalance = 'skewed';
    }
    return { days, excluded, totalDays, totals, imbalance };
  }

  return { compareAB, KAKAO_SETTINGS, MIN_IMPRESSIONS, MIN_DAYS, LOW_CLICKS, kakaoView, kakaoInsights };
});
