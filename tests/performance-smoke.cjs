const { _electron }=require('playwright-core')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-test-'))
let app
async function launch(){
 app=await _electron.launch({args:['--user-data-dir='+tmp,'.'],timeout:60000})
 assert.equal(path.resolve(await app.evaluate(({app})=>app.getPath('userData'))),path.resolve(tmp))
 const p=await app.firstWindow({timeout:30000});p.setDefaultTimeout(60000)
 p.on('pageerror',e=>console.log(e.message))
 return p
}
async function check(){
 let p=await launch()
 const fill=(key,value)=>p.locator('[name="'+key+'"]').fill(value)
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const see=text=>p.getByText(text,{exact:true}).first().waitFor()
 const pass='demotest-secret-111'
 await see('Create your workspace')
 if(process.env.SHOP_PREVIEW)await p.screenshot({path:process.env.SHOP_PREVIEW})
 assert.equal(await p.evaluate(()=>typeof window.require),'undefined')
 await fill('shop','Demo Shop');await fill('name','owner');await fill('password',pass);await fill('confirm',pass)
 await click('Create workspace');await see('Select Financial Year');await p.locator('[name=financialYear]').selectOption('2025');await click('Continue to System');await see('Dashboard Overview')

 for(const width of [810,1180,1920]){
  await p.setViewportSize({width,height:width===1920?1000:760})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'dashboard width '+width)
  if(width===1180)await p.screenshot({path:path.resolve('../Analysis/ShopDesk-Phase-5-preview.png')})
 }
 await p.getByLabel('Analysis period').selectOption('2025-05')
 await click('Village sales')
 assert.equal(await p.getByLabel('Analysis period').inputValue(),'2025-05')
 await click('Back to dashboard')
 await p.locator('.tradePlot button').nth(5).click()
 await see('Financial year trend')
 assert.equal(await p.getByLabel('Comparison month',{exact:true}).inputValue(),'5')
 await click('Financial performance')
 await see('Margin after recorded expenses')
 console.log('PASS dashboard widths 810, 1180, 1920, period drill-down, comparisons and performance')
}
check().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(app)await app.close();if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('shopdesk-test-'))fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})})
