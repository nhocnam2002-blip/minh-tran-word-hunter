const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');

// Use the real API handler, grading and session storage with the smoke suite's in-memory DB.
module.exports=async ({request,studentCookie,invite})=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[],calls=[];
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>sessionStorage.setItem('wh_session','cookie'));
    assert.equal((await request('studentExperienceSave',{mode:'classic',language:'en'},studentCookie)).statusCode,200);
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!=='https://reasy.test')return route.abort();
      if(url.pathname==='/api'){
        const {action,...data}=req.postDataJSON();
        const response=await request(action,data,req.headers()['x-reasy-session']?studentCookie:'');
        calls.push([action,response.statusCode]);
        return route.fulfill({status:response.statusCode,contentType:'application/json',body:response.body});
      }
      const file=path.resolve('public','.'+url.pathname);
      if(req.isNavigationRequest())return route.fulfill({path:'public/index.html'});
      if(!file.startsWith(path.resolve('public')+path.sep)||!fs.existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    try{
      await page.goto('https://reasy.test/exams/g/take?invite='+encodeURIComponent(invite));
      await page.locator('[data-act=start]').click();
      await page.locator('#arena .bubble[data-id=a]').click();
      await page.locator('.qcard .correct').waitFor();
      assert.match(await page.locator('.qcard').innerText(),/Big/);
      await page.reload();
      await page.locator('.qcard .correct').waitFor();
      assert.match(await page.locator('.qcard').innerText(),/Big/);
      for(const action of ['start','answer','finish','studentResult'])
        assert.ok(calls.some(([a,status])=>a===action&&status===200),action);
      assert.deepEqual(errors,[]);
      console.log('PASS Word Hunter invite → play → grade → finish → reopen saved answers');
    }catch(error){
      console.error(calls,errors,(await page.locator('body').innerText()).slice(-400));
      throw error;
    }
  }finally{await browser.close();}
};
