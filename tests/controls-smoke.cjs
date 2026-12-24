// Desktop run for safeguards that live in the main process. Uses made-up data in a temporary folder.
const {_electron}=require('playwright-core')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {DatabaseSync}=require('node:sqlite')
const {isLocked}=require('../build/desktop/backupLock')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-test-')),drive=path.join(tmp,'usb'),pass='demotest-secret-111',strong='tractor-monsoon-violet-73'
const samples=process.env.SHOP_SAMPLES
fs.mkdirSync(drive)
let app
async function launch(){
 app=await _electron.launch({args:['--user-data-dir='+tmp,'.'],timeout:60000})
 // Scripted clicks do not count as Windows activity, so the idle lock would start on an unattended PC.
 await app.evaluate(({powerMonitor})=>{powerMonitor.getSystemIdleTime=()=>0})
 const p=await app.firstWindow({timeout:10000});p.setDefaultTimeout(15000)
 await app.evaluate(({BrowserWindow})=>{BrowserWindow.getAllWindows()[0].webContents.getPrintersAsync=async()=>[]});
 p.on('pageerror',e=>{console.log(e.message);process.exitCode=1})
 return p
}
const day=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
async function run(){
 let p=await launch()
 const fill=(k,x)=>p.locator('[name="'+k+'"]').first().fill(x),click=name=>p.getByRole('button',{name,exact:true}).first().click(),see=text=>p.getByText(text).first().waitFor()
 const home=()=>click('Back to dashboard'),shot=async name=>{if(samples)await p.screenshot({path:path.join(samples,name+'.png'),fullPage:true})}
 const seed=cmds=>p.evaluate(async list=>{for(const [c,d] of list){const r=await window.desk[c](d);if(r.error)throw Error(c+': '+r.error)}},cmds)
 await fill('shop','Demo Agro Centre');await fill('name','owner');await fill('password',pass);await fill('confirm',pass);await click('Create workspace');await see('Select Financial Year');await click('Continue to System')
 const year=await p.evaluate(async()=>(await window.desk.status()).view.profile.active),id=()=>crypto.randomUUID()
 await seed([['business',{shop:'Demo Agro Centre',address:'12 Market Road, Demo Town 500001',gstin:'36AAPFU0939F1ZW',phone:'0000000001',account:'001122334455',details:{alternate:'0000000002',fertilizer:'FL/2026/114',wholesale:'',pesticide:'',seed:'',cotton:'',bank:'Demo Bank',branch:'Market Road',ifsc:'DEMO0000001'}}],
  ...[['A','Urea 45 kg','3102','5.00'],['B','DAP 50 kg','3105','5.00'],['C','Micronutrient mix','2833','18.00'],['D','Unlisted item','','5.00'],['E','Water soluble fertilizer 19-19-19, 25 kg','3105','5.00'],['F','Zinc sulphate 10 kg','2833','18.00'],['G','Potash 50 kg','3104','5.00']].map(([sku,name,hsn,gst])=>['product',{sku,name,category:'Fertilizer',technical:'',manufacturer:'Demo Brand',hsn,unit:'bag',barcode:'',buy:'80',sell:'105',minimum:'0',extra:{gst}}]),
  ['lot',{product:1,number:'GOOD',made:'',expiry:day(300)}],['lot',{product:1,number:'OLD',made:'',expiry:day(-1)}],['lot',{product:2,number:'D1',made:'',expiry:''}],['lot',{product:3,number:'M1',made:'',expiry:''}],...[5,6,7].map(product=>['lot',{product,number:'LOT-2026-'+product,made:'',expiry:day(300)}]),
  ...[1,2,3,4,5,6,7].map(lot=>['move',{lot,period:year,kind:'Opening',quantity:'50',reason:'Count',request:id()}]),
  ...[['CUST','Ramesh Demo','Customer'],['SUP','Supplier Demo','Supplier']].map(([code,name,kind])=>['party',{code,name,kind,phone:'',village:'Demo Town',mandal:'',address:'',gstin:'',credit:'',extra:{}}])])
 await p.reload();await see('Select Financial Year');await click('Continue to System')
 await see('Your backups open with your sign-in password.');await shot('dashboard-notices')

 // Openings for every account on one screen
 await click('Opening balances');await p.getByLabel('Opening for Ramesh Demo CUST').fill('1500.50');await p.getByLabel('Opening for Supplier Demo SUP').fill('800')
 await p.getByLabel('I compared both totals with my old books').check();await shot('openings');await click('Save 2 opening balances');await see('Opening balances saved');await home()

 // Backup runs outside the main process while the window keeps answering
 await click('Backups');await fill('backupPass',strong);await fill('backupAgain',strong);await fill('backupOwner',pass);await p.locator('[name=written]').check();await click('Set backup password');await see('Backup password saved and verified')
 await click('Back up now');await see('Encrypted backup verified')
 await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]})},drive)
 await click('Choose drive or folder');await see('Off-PC copy made and verified.')
 const copied=fs.readdirSync(path.join(drive,'ShopDesk backups'));assert.equal(copied.length,1);assert.ok(isLocked(fs.readFileSync(path.join(drive,'ShopDesk backups',copied[0]))))
 await see('This folder is on the same physical disk as ShopDesk');await shot('backups')
 fs.renameSync(drive,drive+'-gone');await click('Copy now');await see('The off-PC copy could not be made.');fs.renameSync(drive+'-gone',drive);await click('Copy now');await see('Off-PC copy made and verified.');await home()

 // Windows lock hides the open bill and keeps it
 await click('Fertilizer Sale Retail');await fill('customerName','Ramesh');await p.getByRole('option',{name:/Ramesh Demo/}).click()
 await fill('saleItem','Urea');await p.locator('#stockResults [role=option]').first().click();await see('Expired stock of this item cannot be sold.');await click('+ Add Item')
 await app.evaluate(({powerMonitor})=>{powerMonitor.emit('lock-screen')});await p.locator('.lockScreen').waitFor();await shot('locked')
 assert.equal((await p.evaluate(()=>window.desk.status())).view.locked,true);assert.match(await p.evaluate(()=>window.printPreview().then(()=>'open',e=>e.message)),/Sign in first/)
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');assert.equal(await p.locator('.lockScreen[open]').count(),1)
 await fill('unlockPassword','bad');await click('Unlock');await p.locator('.lockScreen [role=alert]').waitFor();await fill('unlockPassword',pass);await click('Unlock');await p.locator('.lockScreen').waitFor({state:'detached'})
 assert.equal(await p.locator('.entryLines tbody tr').count(),1);assert.equal(await p.locator('[name=customerName]').inputValue(),'Ramesh Demo')
 // Bills carry no test label
 await click('Save Invoice');await click('Confirm sale');await see('Original for recipient');await see('Tax Invoice');assert.equal(await p.getByText('TEST COPY').count(),0);await home()

 // Official billing
 await click('Business');await p.locator('[name=printBank]').check();await click('Save invoice preferences');await see('Settings saved');await home()
 await click('Start official billing');await see('Choose a backup drive that is not on the same disk as ShopDesk.');await app.close()
 // This PC has one disk, so record the test folder as a separate drive.
 {const d=new DatabaseSync(path.join(tmp,'workspace.sqlite'));d.exec("UPDATE app_settings SET data=json_set(data,'$.sameDisk',json('false')) WHERE name='offsite'");d.close()}
 p=await launch();const signIn=async()=>{await see('Welcome back');await fill('name','owner');await fill('password',pass);await click('Sign in');await click('Continue to System')};await signIn()
 await click('Start official billing');await see('Everything ShopDesk can check is ready.');await shot('official')
 for(const box of await p.locator('[name^="check."]').all())await box.check()
 await fill('accountant','Sample Accountant');await fill('approved',day());await fill('officialOwner',pass);await click('Start official billing');await see('Official billing is on');await home()
 await click('Fertilizer Sale Retail')
 for(const name of ['Urea','DAP','Micronutrient']){await fill('saleItem',name);await p.locator('#stockResults [role=option]').first().click();await fill('addquantity','2');await click('+ Add Item')}
 await see('Official fertilizer bills need the customer’s name and village or address.');await click('Save Invoice');assert.equal(await p.getByRole('button',{name:'Confirm sale'}).count(),0)
 await fill('customerName','Ramesh');await p.getByRole('option',{name:/Ramesh Demo/}).click()
 await click('Save Invoice');await click('Confirm sale');await p.locator('.billTitle').waitFor()
 assert.equal(await p.getByText('TEST COPY').count(),0)
 const bill=await p.locator('.billBody').innerText()
 for(const text of ['Tax Invoice','Original for recipient','FL/2026/114','Telangana (36)','Reverse charge: No','Rupees six hundred and thirty only'.replace(' and',''),'Authorised signature','Purchaser’s signature','A · Demo Brand · HSN 3102','Ramesh Demo'])assert.ok(bill.includes(text),text)
 assert.ok(bill.includes('Contact: 0000000001 | 0000000002'),'both contacts')
 // Nothing is printed for amounts this bill does not have.
 for(const text of ['₹0.00','Discount','Charges','Freight','Hamali','Due at sale','Gross','Round-off'])assert.ok(!bill.includes(text),text)
 assert.ok(!bill.includes('A/c'),'a paid bill does not ask for a transfer')
 await shot('invoice')
 for(const [paper,pages] of [['Half',1],['A4',1],['A5',1],['80',1]]){
  await p.locator('[name=paper]').selectOption(paper)
  const bytes=Buffer.from(Object.values(await p.evaluate(async()=>[...await window.printPreview()])));if(samples)fs.writeFileSync(path.join(samples,'invoice-'+paper+'.pdf'),bytes)
  assert.equal(bytes.toString('latin1').match(/\/Type\s*\/Page\b/g).length,pages,paper)
 }
 // Two bills share one sheet: the shop copy sits under the customer's, and nothing is cut.
 await p.locator('[name=paper]').selectOption('Half');assert.equal(await p.locator('.halfPage .slot').count(),1);await p.locator('[name=otherHalf]').selectOption('shop');assert.equal(await p.locator('.a4Sheet .slot .billBody').count(),2)
 assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.slot')].every(x=>x.scrollHeight<=x.clientHeight&&x.scrollWidth<=x.clientWidth)))
 {const bytes=Buffer.from(await p.evaluate(async()=>[...await window.printPreview()]));assert.equal(bytes.toString('latin1').match(/\/Type\s*\/Page\b/g).length,1)}
 // A long footer no longer fits half a page, so the bill moves to full A4 by itself.
 await p.locator('[name=otherHalf]').selectOption('');await p.locator('.billBrand h2').first().evaluate(x=>{x.style.paddingTop='90mm'});await see('This bill is too long for half a page, so it prints on full A4.')
 await p.locator('[name=paper]').selectOption('A4');await p.locator('[name=invoiceCopy]').selectOption('both')
 {const bytes=Buffer.from(await p.evaluate(async()=>[...await window.printPreview()]));if(samples)fs.writeFileSync(path.join(samples,'invoice-both.pdf'),bytes);assert.equal(bytes.toString('latin1').match(/\/Type\s*\/Page\b/g).length,2)}
 await home()
 // Six items with discounts, freight, hamali and part payment stay on half a page in both languages.
 const six=[[1,'5.00'],[3,'5.00'],[4,'18.00'],[5,'5.00'],[6,'18.00'],[7,'5.00']].map(([lot,gst])=>({lot,quantity:'2',rate:'1350.50',discount:'50',gst}))
 await seed([['sale',{period:year,date:day(),series:'FR',party:1,tax:'Local',inclusive:true,place:'36 Telangana',round:true,discount:'25',cash:'2000',upi:'0',card:'0',hamali:'60',freight:'250',request:id(),lines:six}]])
 await p.reload();await see('Select Financial Year');await click('Continue to System');await click('View Sales');await p.locator('button',{hasText:/^Open$/}).first().click();await p.locator('.billTitle').waitFor()
 await p.locator('[name=paper]').selectOption('Half')
 for(const language of ['en','te']){
  await p.locator('[name=invoiceLanguage]').selectOption(language);await p.waitForTimeout(300)
  assert.equal(await p.locator('.halfPage .slot .saleScroll tbody tr').count(),6,language)
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.slot')].every(x=>x.scrollHeight<=x.clientHeight&&x.scrollWidth<=x.clientWidth)),language)
  const bytes=Buffer.from(await p.evaluate(async()=>[...await window.printPreview()]));if(samples)fs.writeFileSync(path.join(samples,'six-'+language+'.pdf'),bytes);assert.equal(bytes.toString('latin1').match(/\/Type\s*\/Page\b/g).length,1)
 }
 await home();await click('GST reports');await see('saved before official billing started: 1.');await click('HSN & rates');await see('HSN missing');await shot('rates');await home()

 // Support file and safety screen
 const report=path.join(tmp,'support.txt');await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file})},report)
 await click('Safety & settings');await shot('safety');await click('Save support file');await see('Saved '+report)
 const text=fs.readFileSync(report,'utf8');for(const secret of ['Ramesh','Demo Agro','Market Road','36AAPFU'])assert.ok(!text.includes(secret),secret)
 await home();await app.close()

 // An update keeps the earlier database, and it can be put back
 const file=path.join(tmp,'workspace.sqlite'),count=()=>{const d=new DatabaseSync(file,{readOnly:true});try{return d.prepare('SELECT count(*) AS n FROM sales').get().n}finally{d.close()}}
 {const d=new DatabaseSync(file);d.exec("UPDATE app_settings SET data='\"0.18.9\"' WHERE name='version'");d.close()}
 p=await launch();await see('Welcome back');await fill('name','owner');await fill('password',pass);await click('Sign in');await click('Continue to System')
 await click('Fertilizer Sale Retail');await fill('saleItem','DAP');await p.locator('#stockResults [role=option]').first().click();await click('+ Add Item');await fill('customerName','Ramesh');await p.getByRole('option',{name:/Ramesh Demo/}).click();await click('Save Invoice');await click('Confirm sale');await p.locator('.billTitle').waitFor();await home();assert.equal(count(),4)
 await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>0})
 await click('Backups');await p.getByText('Go back to an earlier version').click();await fill('rollbackOwner','wrong');await fill('goBack','GO BACK');await click('Put this copy back');await see('Check your username and password.');assert.equal(count(),4)
 await shot('rollback');const closed=app.waitForEvent('close');await fill('rollbackOwner',pass);await click('Put this copy back').catch(()=>{});await closed
 assert.equal(count(),3);assert.ok(fs.readdirSync(tmp).some(f=>f.startsWith('workspace.sqlite.replaced-')))
 p=await launch();await signIn()
 // Four bills were printed, so billing waits and numbers continue after the fourth
 await click('Safety & settings');await see('New bills are paused until you confirm.');assert.equal(await p.locator('[name=lastFR]').inputValue(),'4')
 await p.locator('[name=lastFR]').fill('30000');await click('Confirm last printed numbers');await see('This skips more than 1,000 numbers: Fertilizer retail to 30000.');await shot('numbers')
 await p.locator('[name=lastFR]').fill('4');await p.locator('[name=sure]').check();await click('Confirm last printed numbers');await see(/Next numbers: FR.*5/);await app.close()
 console.log('PASS openings, background backup, off-PC copy, Windows lock, official invoice, PDF sizes, support file and rollback')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(app)await app.close().catch(()=>{});if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('shopdesk-test-'))fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})})
