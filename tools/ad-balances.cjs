'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {display} = require('../ad-balances.js');
const channels = ['naver','google','daangn','kakao'];
const folder = path.join(require('node:os').homedir(),'KuminAds');
const file = path.join(folder,'ad-balances.json');
function cached() {
  const values = {};
  try {
    const raw = JSON.parse(fs.readFileSync(file,'utf8'));
    for(const key of channels) {
      if (display(key,raw[key]).time) values[key] = {amount:raw[key].amount,at:raw[key].at};
    }
  } catch { /* 첫 조회 */ }
  return values;
}

async function admin(header, config, request=fetch) {
  if (!/^Bearer [^\s]+$/.test(header || '')) return false;
  const headers = {apikey:config.supabasePublishableKey,Authorization:header};
  const get = target => request(config.supabaseUrl+target,{headers,signal:AbortSignal.timeout(8000)});
  const auth = await get('/auth/v1/user');
  if (!auth.ok) return false;
  const {id} = await auth.json();
  if (!id || typeof id !== 'string') return false;
  const result = await get('/rest/v1/profiles?select=role&active=eq.true&id=eq.'+encodeURIComponent(id));
  return result.ok && (await result.json())[0]?.role === 'admin';
}

async function naver(cred) {
  if (!cred.key || !cred.secret || !cred.customer) throw Error();
  const {NAVER_BASE,signNaver} = await import('../supabase/functions/ad-sync-naver/mapping.mjs');
  const uri='/billing/bizmoney', stamp=String(Date.now());
  const r=await fetch(NAVER_BASE+uri,{headers:{'X-Timestamp':stamp,'X-API-KEY':cred.key,'X-Customer':cred.customer,
    'X-Signature':await signNaver(stamp,'GET',uri,cred.secret)},signal:AbortSignal.timeout(7000)});
  if (!r.ok) throw Error();
  return (await r.json()).bizmoney;
}
async function readScreens(channel) {
  const script = pathToFileURL(path.join(__dirname,'ad-balance-capture.mjs'));
  script.searchParams.set('channel',channel);
  const {stdout,stderr}=await promisify(execFile)('ego-browser',['nodejs','-e','await import('+JSON.stringify(script.href)+')'],
    {windowsHide:true,timeout:40000});
  const values = {};
  for (const [,key,value] of (stdout+'\n'+stderr).matchAll(/^KUMIN_BALANCE (daangn|google|kakao) (\d+(?:\.\d+)?) END\r?$/gm)) values[key]=Number(value);
  return values;
}
let busy = false;
async function collect(channel,cred) {
  if (busy || !(channels.includes(channel)||channel==='all')) throw Error('unavailable');
  busy=true;
  try {
    const amounts={};
    if(channel!=='naver') Object.assign(amounts,await readScreens(channel).catch(()=>({})));
    if(channel==='all'||channel==='naver') amounts.naver=await naver(cred).catch(()=>null);
    const balances=cached();
    const keys=channel==='all'?channels:[channel];
    const missing=keys.filter(key=>!Number.isFinite(amounts[key]));
    for (const key of keys) if (!missing.includes(key)) balances[key]={amount:amounts[key],at:Date.now()};
    if(missing.length<keys.length) {
      fs.mkdirSync(folder,{recursive:true});
      const tmp=file+'.'+process.pid+'.tmp';
      fs.writeFileSync(tmp,JSON.stringify(balances),{mode:0o600});
      fs.renameSync(tmp,file);
    }
    return {balances,failed:missing.length>0};
  } finally { busy=false; }
}
module.exports={admin,channels,cached,collect};
if(require.main===module) {
  collect('all',require('./local-erp-server.js').loadCred()).then(({balances,failed})=>{
    console.log('광고 잔액 확인',Object.keys(balances).length,'개',failed?'일부 조회 실패':'완료');
    if(failed) process.exitCode=1;
  }).catch(()=>{ console.error('잔액 조회 실패');process.exitCode=1; });
}
