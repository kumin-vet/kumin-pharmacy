// ego-browser nodejs 전용. 로그인된 구민동물병원 화면의 금액만 전달한다.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import balances from '../ad-balances.js';
const channel = new URL(import.meta.url).searchParams.get('channel');
if (!['google','daangn','kakao','all'].includes(channel)) throw Error('channel');
const task = await createTaskSpace('Kumin cash ' + Date.now());
async function read(page, key) {
  if (key === 'google') {
    const doc = fs.readFileSync(fileURLToPath(new URL('../docs/handoff-2026-12-12.md',import.meta.url)),'utf8');
    const q = doc.match(/ocid=\d+&euid=\d+&__u=\d+&uscid=\d+&__c=\d+&authuser=1&workspaceId=0/)?.[0];
    if (!q) throw Error('clinic account');
    await page.goto('https://ads.google.com/aw/billing/summary?' + q);
    await page.waitForFunction(()=>document.title.includes('구민동물병원') && document.body.innerText.includes('다음 자동 결제'),undefined,{timeout:15000});
  } else if (key === 'daangn') {
    await page.goto('https://ads-lite.business.daangn.com/advertisements');
    await page.waitForFunction(()=>document.body.innerText.includes('구민동물병원') && /광고캐시\s*[\d,]+원/.test(document.body.innerText),undefined,{timeout:15000});
  } else {
    await page.cdp("Emulation.setUserAgentOverride",{userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",platform:'iPhone'});
    await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
    await page.cdp("Emulation.setTouchEmulationEnabled",{enabled:true});
    const wallet = 'https://ezad.kakao.com/ad-target/52578/cash/wallet/1032723/ad-account/1114770';
    for(let i=0;i<2;i++) {
      await page.goto(wallet);
      const ready = await page.waitForFunction(()=>document.body.innerText.includes('구민동물병원 동물약국') && document.body.innerText.includes('총 잔액') && !document.body.innerText.includes('로딩중'),undefined,{timeout:6000}).catch(()=>false);
      if (ready) break;
    }
  }
  const amount = balances.parse(key,await page.evaluate(()=>document.title+'\n'+document.body.innerText));
  if (amount !== null) console.log('KUMIN_BALANCE '+key+' '+amount+' END');
}
try {
  const keys = channel === 'all' ? ['google','daangn','kakao'] : [channel];
  const pages = [task.page('p1')];
  while (pages.length<keys.length) pages.push(await task.newPage());
  await Promise.allSettled(keys.map((key,i)=>read(pages[i],key)));
} finally { await task.finish({keep:[]}); }
