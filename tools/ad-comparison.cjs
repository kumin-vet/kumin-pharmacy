// 로컬 관리자 전용. 광고 문구와 실적만 읽는다.
const fs = require('node:fs');
const path = require('node:path');
const {parseEnv} = require('node:util');
const root = path.resolve(__dirname,'..');
function naverTotals(rows) {
  if (!Array.isArray(rows) || !rows.length ||
    rows.some(r=>![r.impCnt,r.clkCnt,r.salesAmt].every(n=>Number.isFinite(n)&&n>=0))) return null;
  return rows.reduce((a,r)=>({impressions:a.impressions+r.impCnt,clicks:a.clicks+r.clkCnt,spend:a.spend+r.salesAmt}),
    {impressions:0,clicks:0,spend:0});
}
const searchAds = {
  '834485283119':'A · 기존 지역 안내',
  '834799765423':'A · 건강 부담',
  '834799765426':'B · 피부 상담'
};
function googleRow(row) {
  const {ad,primaryStatus} = row.adGroupAd;
  const m=row.metrics;
  if (!searchAds[ad.id] || !m || ![m.impressions,m.clicks,m.costMicros].every(n=>/^\d+$/.test(String(n)))) return null;
  return {role:searchAds[ad.id],title:ad.responsiveSearchAd.headlines.slice(0,3).map(x=>x.text).join(' · '),
    status:primaryStatus,impressions:Number(m.impressions),clicks:Number(m.clicks),spend:Number(m.costMicros)/1e6};
}
async function google(from,to) {
  const env=parseEnv(fs.readFileSync(path.join(root,'.env.google-ads-secrets.local'),'utf8'));
  const id=env.GOOGLE_ADS_CUSTOMER_ID.replace(/\D/g,'');
  const doc=fs.readFileSync(path.join(root,'docs/handoff-2026-12-12.md'),'utf8');
  const expected=doc.match(/올바른 계정: 구민동물병원 ([\d-]+)/)?.[1].replace(/\D/g,'');
  if (!expected || id!==expected) throw Error('account');
  const auth=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(8000),
    body:new URLSearchParams({client_id:env.GOOGLE_ADS_CLIENT_ID,client_secret:env.GOOGLE_ADS_CLIENT_SECRET,
      refresh_token:env.GOOGLE_ADS_REFRESH_TOKEN,grant_type:'refresh_token'})});
  if(!auth.ok) throw Error('auth');
  const token = (await auth.json()).access_token;
  const headers = {
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
    ...(env.GOOGLE_ADS_DEVELOPER_TOKEN ? { 'developer-token': env.GOOGLE_ADS_DEVELOPER_TOKEN } : {}),
    ...(env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ? { 'login-customer-id': env.GOOGLE_ADS_LOGIN_CUSTOMER_ID.replace(/\D/g, '') } : {})
  };
  const adIds = Object.keys(searchAds).join(',');
  const metaQuery = "SELECT ad_group_ad.ad.id,ad_group_ad.ad.responsive_search_ad.headlines,ad_group_ad.primary_status FROM ad_group_ad WHERE campaign.id=24623707651 AND ad_group_ad.ad.id IN (" + adIds + ")";
  const statQuery = "SELECT ad_group_ad.ad.id,ad_group_ad.ad.responsive_search_ad.headlines,ad_group_ad.primary_status,metrics.impressions,metrics.clicks,metrics.cost_micros FROM ad_group_ad WHERE campaign.id=24623707651 AND ad_group_ad.ad.id IN (" + adIds + ") AND segments.date BETWEEN '" + from + "' AND '" + to + "'";
  const [rMeta, rStat] = await Promise.all([metaQuery, statQuery].map((query) =>
    fetch('https://googleads.googleapis.com/v26/customers/' + id + '/googleAds:searchStream', {
      method: 'POST', headers, body: JSON.stringify({ query }), signal: AbortSignal.timeout(12000)
    })
  ));
  if (!rMeta.ok || !rStat.ok) throw Error('ads');
  const metaRows = (await rMeta.json()).flatMap((x) => x.results || []);
  const statRows = (await rStat.json()).flatMap((x) => x.results || []);
  const ads = Object.keys(searchAds).map((adId) => {
    const stat = statRows.find((x) => x.adGroupAd.ad.id === adId);
    if (stat) return googleRow(stat);
    const meta = metaRows.find((x) => x.adGroupAd.ad.id === adId);
    return meta && googleRow({ ...meta, metrics: { impressions: '0', clicks: '0', costMicros: '0' } });
  });
  if (ads.some((x) => !x)) throw Error('incomplete');
  return [{name:'A그룹 안의 문구 비교',ads:ads.slice(0,2)},{name:'B그룹 · 다른 키워드로 운영',ads:ads.slice(2)}];
}
async function naver(from,to,cred) {
  const {NAVER_BASE,signNaver}=await import('../supabase/functions/ad-sync-naver/mapping.mjs');
  async function get(uri,args={}) {
    const stamp=String(Date.now());
    const r=await fetch(NAVER_BASE+uri+'?'+new URLSearchParams(args),{signal:AbortSignal.timeout(6500),
      headers:{'X-Timestamp':stamp,'X-API-KEY':cred.key,'X-Customer':cred.customer,
        'X-Signature':await signNaver(stamp,'GET',uri,cred.secret)}});
    if(!r.ok) throw Error('naver');
    return r.json();
  }
  const campaign=(await get('/ncc/campaigns')).find(c=>c.name==='구민_파워링크_SNS인사이트_1213');
  const groups=await get('/ncc/adgroups',{nccCampaignId:campaign.nccCampaignId});
  const results=[];
  for (const g of groups.sort((a,b)=>a.name.localeCompare(b.name))) {
    const ads=(await get('/ncc/ads',{nccAdgroupId:g.nccAdgroupId})).filter(a=>a.ad?.headline && a.status!=='DELETED');
    ads.sort((a,b)=>a.nccAdId.localeCompare(b.nccAdId));
    if (ads.length!==2) continue;
    const pair=await Promise.all(ads.map(async (a,i)=>{
      const stats=await get('/stats',{id:a.nccAdId,fields:'["impCnt","clkCnt","salesAmt"]',timeIncrement:1,
        timeRange:JSON.stringify({since:from,until:to})});
      const totals=naverTotals(stats.data);
      return {role:i?'B안':'A안',title:a.ad.headline,status:a.status,...totals};
    }));
    results.push({name:g.name.replace(/^\d+_/,'').replaceAll('_',' · '),ads:pair});
  }
  if(!results.length) throw Error('missing');
  return results;
}
function parseToday(text) {
  const blocks=text.split('그룹 상세');
  const rows=[];
  for(const [group,title,id] of [
    ['B 테스트 1202','동물약국, 건강 부담 덜어드려요','1796124748222141000'],
    ['구민동물병원 #3','강아지가 자꾸 긁어서 걱정되시나요?','1797147933715515000']
  ]) {
    const match=blocks.filter(s=>s.includes('켜짐\n'+group+'\n') && s.includes('광고중 1\n'+title+'\n광고중'));
    if(match.length!==1) return null;
    const m=match[0].match(/노출수\s*([\d,]+)회\s*클릭수\s*([\d,]+)회\s*반응수\s*[\d,]+건\s*총 지출\s*([\d,]+)원/);
    if (!m) return null;
    const [impressions,clicks,spend]=m.slice(1).map(n=>Number(n.replaceAll(',','')));
    rows.push({id,title,impressions,clicks,spend});
  }
  return rows;
}
let running;
async function daangn() {
  const exec=require('node:util').promisify(require('node:child_process').execFile);
  const script=require('node:url').pathToFileURL(path.join(__dirname,'daangn-today.mjs')).href;
  const {stdout,stderr}=await exec('ego-browser',['nodejs','-e','await import('+JSON.stringify(script)+')'],{windowsHide:true,timeout:30000});
  const data=(stdout+'\n'+stderr).match(/^KUMIN_TODAY (.+) END\r?$/m);
  if(!data) throw Error('missing');
  return {at:Date.now(),rows:JSON.parse(data[1])};
}
async function compare({channel,from,to},cred) {
  if(channel==='daangn') {
    if (!running) running=daangn().finally(()=>{running=null;});
    return running;
  }
  const {checkRange}=await import('../supabase/functions/ad-sync-naver/mapping.mjs');
  if (!['google','naver'].includes(channel)||checkRange(from,to)) throw Error('range');
  const start=channel==='google'?'2026-12-16':'2026-12-15';
  if(from<start) from=start;
  if(to<from) return {start,groups:[]};
  const groups=channel==='google'?await google(from,to):await naver(from,to,cred);
  return {from,to,groups};
}
module.exports={compare,googleRow,naverTotals,parseToday};
