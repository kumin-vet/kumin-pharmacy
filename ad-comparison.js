// 문구별 집계는 캠페인 합계와 섞지 않는다. 로컬 관리자 전용.
(function () {
  'use strict';
  const section = document.getElementById('adCopyResults');
  const cache = new Map();
  let active = '', seq = 0;
  function render(channel,range,el,force=false) {
    const local = window.LOCAL_FUNCTIONS_URL === location.origin && ['localhost','127.0.0.1'].includes(location.hostname);
    if (!local || !range || !['google','naver'].includes(channel) || currentProfile?.role!=='admin') {
      section.hidden=true; active=''; seq++; return;
    }
    section.hidden=false;
    const key = [channel,range.from,range.to].join('/');
    if (!force && active === key) return;
    active=key;
    const request=++seq;
    const saved=cache.get(key);
    const google=channel==='google';
    const head=el('div','ad-ab-head');
    const retry=el('button','msg-choice','실적 새로고침');
    retry.type='button';
    retry.onclick=()=>render(channel,range,el,true);
    head.append(el('h3','',google?'구글 검색광고 · 문구별 실적':'네이버 파워링크 · 문구별 실적'),retry);
    const note=el('p','ad-note','광고별 클릭과 노출을 확인하고 있어요.');
    note.setAttribute('role','status');
    const content=el('div','ad-copy-body');
    section.replaceChildren(head,note,content);
    function paint({data,at}) {
      if (!data.groups.length) {
        note.textContent='비교 시작일은 '+data.start+'이에요. 시작일 이후 기간을 선택하세요.';
        return;
      }
      const today=data.to===getLocalDate();
      note.textContent=data.from.slice(5).replace('-','/')+' ~ '+data.to.slice(5).replace('-','/')+
        (today?' · 오늘 진행 중 포함':'')+' · '+new Date(at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})+' 조회';
      const stages={ELIGIBLE:'게재 가능',PENDING:'심사 중',NOT_ELIGIBLE:'게재 불가',PAUSED:'중지',LIMITED:'제한됨'};
      const fmt=n=>Number.isFinite(n)?n.toLocaleString('ko-KR'):'미집계';
      for (const group of data.groups) {
        content.append(el('h4','',group.name));
        for(const ad of group.ads) {
          const line=el('div','ad-copy-row');
          const title=el('div','ad-copy-name');
          title.append(el('span','ad-ab-label',ad.role),el('span','ad-note',stages[ad.status]||'상태 확인 필요'),el('strong','',ad.title));
          line.append(title);
          const ctr=ad.impressions>0?(100*ad.clicks/ad.impressions).toFixed(2)+'%':'—';
          for (const [label,value] of [['클릭',fmt(ad.clicks)],['노출',fmt(ad.impressions)],['클릭률',ctr],['광고비',ad.spend==null?'미집계':fmt(Math.round(ad.spend))+'원']]) {
            const box=el('div','ad-copy-metric');
            box.append(el('span','',label),el('strong','',value)); line.append(box);
          }
          content.append(line);
        }
      }
      content.append(el('p','ad-note',google?'광고별 합계예요. 제목은 구글이 조합해 보여주며, 12/16에는 주소 변경 심사로 노출이 중단된 시간이 있어요.':'같은 그룹의 두 문구끼리 비교하세요. 노출이 적으면 클릭률만으로 승자를 정하기 어려워요.'));
    }
    if (!force && saved && Date.now()-saved.at<120000) { paint(saved);return; }
    retry.disabled=true;
    fetch('/functions/v1/ad-comparison',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},
      body:JSON.stringify({channel,from:range.from,to:range.to}),signal:AbortSignal.timeout(30000)})
      .then(res=>{if (!res.ok) throw Error();return res.json();})
      .then(data=>{
        if(request!==seq)return;
        const next={data,at:Date.now()};
        paint(next);cache.set(key,next);
      }).catch(()=>{
        if(request!==seq)return;
        content.replaceChildren();
        if (saved) paint(saved);
        note.textContent=(saved?note.textContent+' · 마지막 기록이에요. ':'')+'문구별 조회에 실패했어요. 실적 새로고침을 눌러 주세요.';
      }).finally(()=>{retry.disabled=false;});
  }
  window.AdComparison={render};
})();
