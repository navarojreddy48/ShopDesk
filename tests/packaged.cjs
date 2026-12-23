// Checks the packaged app, not the source folder. Pass a path to test an installed ShopDesk.exe.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawn}=require('node:child_process')
const {extractAll,listPackage}=require('@electron/asar')
const exe=path.resolve(process.argv[2]||'release/win-unpacked/ShopDesk.exe'),{version}=require('../package.json')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-packaged-')),data=path.join(tmp,'data')
let child,browser
async function launch(){
 fs.rmSync(path.join(data,'DevToolsActivePort'),{force:true})
 child=spawn(exe,['--user-data-dir='+data,'--remote-debugging-port=0'],{stdio:'ignore',env:{...process.env,ELECTRON_RUN_AS_NODE:''}})
 const file=path.join(data,'DevToolsActivePort')
 for(let i=0;i<150&&!fs.existsSync(file);i++)await new Promise(r=>setTimeout(r,200))
 browser=await chromium.connectOverCDP('http://127.0.0.1:'+fs.readFileSync(file,'utf8').split('\n')[0])
 const context=browser.contexts()[0],p=context.pages()[0]||await context.waitForEvent('page')
 p.setDefaultTimeout(20000);return p
}
async function close(p){
 const gone=new Promise(r=>child.once('exit',r))
 await p.close().catch(()=>{});await gone;await browser.close().catch(()=>{})
}
async function run(){
 const archive=path.join(path.dirname(exe),'resources','app.asar')
 const files=listPackage(archive)
 const stray=files.filter(f=>!/^[\\/](build|dist|node_modules|package\.json)/.test(f)||/legacy-data|hsn-catalogue|\.sqlite|\.shopdesk$/.test(f))
 assert.deepEqual(stray,[],'Only the built app may be packaged')
 // Run the packaged modules on their own, away from this folder's node_modules.
 const bare=path.join(tmp,'bare');extractAll(archive,bare)
 const {Workbook}=require(path.join(bare,'node_modules','exceljs'))
 const book=new Workbook();book.addWorksheet('Test').addRow(['works']);assert.ok((await book.xlsx.writeBuffer()).length>1000)
 const pkg=JSON.parse(fs.readFileSync(path.join(bare,'package.json')));assert.equal(pkg.version,version);assert.equal(pkg.name,'shopdesk')

 let p=await launch()
 const fill=(k,v)=>p.locator('[name="'+k+'"]').fill(v),click=n=>p.getByRole('button',{name:n,exact:true}).click()
 const see=t=>p.getByText(t,{exact:true}).first().waitFor()
 const pin='4826',strong='tractor-monsoon-violet-73'
 await see('Create your workspace');assert.ok((await p.title()).includes(version))
 await fill('shop','Demo Shop');await fill('name','owner');await fill('password',pin);await fill('confirm',pin);await click('Create workspace')
 await see('Select Financial Year');await click('Continue to System');await see('Dashboard Overview')
 await click('Set backup password');await see('Backup password · Not set')
 await click('Suggest one');const made=await p.locator('[name=backupPass]').inputValue();assert.equal(made.length,24)
 assert.equal(await p.locator('[name=backupAgain]').inputValue(),made)
 await fill('backupPass',strong);await fill('backupAgain','different');await fill('backupOwner',pin);await p.locator('[name=written]').check()
 if(process.env.SHOP_SAMPLES)await p.screenshot({path:path.join(process.env.SHOP_SAMPLES,'backup-setup.png'),fullPage:true})
 await p.locator('form button:has-text("Set backup password")').click();await see('The backup passwords do not match.')
 await fill('backupAgain',strong);await p.locator('form button:has-text("Set backup password")').click();await see('Backup password · On')
 assert.equal(await p.locator('[name=backupPass]').isVisible(),false)
 if(process.env.SHOP_SAMPLES)await p.screenshot({path:path.join(process.env.SHOP_SAMPLES,'backup-password.png'),fullPage:true})
 const copies=fs.readdirSync(path.join(data,'workspace.sqlite.backups'));assert.equal(copies.length,1)
 assert.equal(fs.readFileSync(path.join(data,'workspace.sqlite.backups',copies[0])).subarray(0,4).toString(),'SDB2')
 await p.locator('select').first().selectOption(copies[0]);await fill('secret',pin);await click('Verify snapshot')
 await p.getByText('needs its backup password').waitFor()
 assert.ok((await p.evaluate(()=>window.printPreview())).length>1000)
 await close(p)

 p=await launch();await see('Welcome back');await fill('name','owner');await fill('password',pin);await click('Sign in')
 await see('Select Financial Year');await click('Continue to System');await see('Dashboard Overview')
 assert.equal(await p.getByRole('button',{name:'Set backup password'}).count(),0)
 await click('Backups');await click('Back up now');await see('Encrypted backup verified')
 await click('Check database');await see('Database integrity checks passed')
 await p.locator('select').first().selectOption(copies[0]);await fill('secret',strong);await click('Verify snapshot');await see('VERIFIED SNAPSHOT')
 await close(p)
 console.log('Packaged app '+version+' passed')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{if(child?.exitCode===null)child.kill();setTimeout(()=>{try{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5})}catch{}},500)})
