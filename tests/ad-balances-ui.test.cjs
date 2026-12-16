// node tests/ad-balances-ui.test.cjs
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {spawn} = require('node:child_process');
const base = 'http://127.0.0.1:4217';
(async()=>{
  const server = spawn(process.execPath,['tools/local-erp-server.js','4217'],{stdio:['ignore','pipe','inherit']});
  let browser;
  try {
    await require('node:events').once(server.stdout,'data');
    assert.equal((await fetch(base+'/functions/v1/ad-balances',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
    browser = await chromium.launch();
    const values = {naver:2999, daangn:3000, google:2929, kakao:0};
    for (const width of [1440,768,390]) {
      const page = await browser.newPage({viewport:{width,height:900}});
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/kakao-ab.local.json',route=>route.fulfill({json:{test:'46821-47464',pairs:{}}}));
      await page.route('**/functions/v1/ad-balances',route=>{
        const refresh=route.request().postDataJSON().refresh;
        const balances = Object.fromEntries(Object.entries(values).map(([k,v])=>[k,{amount:refresh===k?3000:v,at:Date.now()}]));
        return route.fulfill({json:{balances}});
      });
      await page.goto(base);
      await page.evaluate(()=>{
        currentProfile={role:'admin'}; currentUser={id:'test'}; accessToken='mock';
        apiAll=async()=>[];
        window.AdApi.checkNaverStatus=async()=>({connected:false});
        window.AdApi.fetchGoogleDetail=async()=>({connected:false,detail:null});
        document.querySelector('#adNav').hidden=false;
        window.AdView.start();document.querySelector('#adNav').click();
      });
      await page.waitForFunction(()=>document.querySelector('#adBalanceMoney').textContent==='2,999원',null,{timeout:4500});
      for (const [key,value] of Object.entries(values)) {
        await page.locator('#adFilterPlatform button[data-value="'+key+'"]').click();
        assert.equal(await page.locator('#adBalanceMoney').innerText(),value.toLocaleString('ko-KR')+'원');
        const button = await page.locator('#adBalanceRefresh').boundingBox();
        const amount = await page.locator('#adBalanceMoney').boundingBox();
        assert.equal(button.height,44);
        assert.ok(Math.abs((button.y+button.height/2)-(amount.y+amount.height/2)) < 3, width+'px 금액과 버튼 정렬');
        if(width>=768) assert.equal(amount.height,button.height);
        assert.equal(await page.locator('#adBalanceAlert').isVisible(),key==='naver'||key==='kakao');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector('#adBalanceRefresh').getBoundingClientRect().right<=innerWidth));
      }
      await page.click('#adBalanceRefresh');
      await page.waitForFunction(()=>document.querySelector('#adBalanceMoney').textContent==='3,000원',null,{timeout:4000});
      assert.equal(await page.locator('#adBalanceAlert').isVisible(),false);
      assert.deepEqual(errors,[]);
      console.log('광고 잔액 화면 통과',width);
      await page.close();
    }
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
