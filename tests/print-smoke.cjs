// One-press billing: the bill is saved, printed and the next one is ready. The printer is simulated, so no paper is used.
const {_electron}=require('playwright-core')
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-print-')),pass='fictional-test-261',shots=process.env.SHOP_SAMPLES
let app
async function run(){
 app=await _electron.launch({args:['--user-data-dir='+tmp,'.'],timeout:60000})
 const p=await app.firstWindow();p.setDefaultTimeout(15000)
 const printers=names=>app.evaluate(({BrowserWindow},names)=>{
  const w=BrowserWindow.getAllWindows()[0].webContents;global.jobs??=[];global.jam=false
  w.getPrintersAsync=async()=>[...names,'Microsoft Print to PDF','OneNote (Desktop)'].map(name=>({name}))
  w.print=(options,done)=>{void w.printToPDF({preferCSSPageSize:true,printBackground:true}).then(b=>{global.jobs.push({options,pages:b.toString('latin1').match(/\/Type\s*\/Page\b/g).length});done(!global.jam,global.jam?'jam':'')})}
 },names)
 const jobs=()=>app.evaluate(()=>global.jobs),jam=on=>app.evaluate((_,on)=>{global.jam=on},on)
 const fill=(k,x)=>p.locator('[name="'+k+'"]').first().fill(x),click=name=>p.getByRole('button',{name,exact:true}).first().click(),see=t=>p.getByText(t).first().waitFor()
 const home=()=>click('Back to dashboard'),sales=()=>p.evaluate(async()=>(await window.desk.status()).view.sales.length)
 const shot=async n=>{if(shots)await p.screenshot({path:path.join(shots,n+'.png')})}
 await printers(['Shop Printer'])
 await fill('shop','Demo Agro Centre');await fill('name','owner');await fill('password',pass);await fill('confirm',pass);await click('Create workspace');await see('Select Financial Year');await click('Continue to System')
 await p.evaluate(async()=>{
  const id=()=>crypto.randomUUID(),run=async(c,d)=>{const r=await window.desk[c](d);if(r.error)throw Error(c+': '+r.error)},year=(await window.desk.status()).view.profile.active
  await run('business',{address:'12 Market Road',gstin:'36AAPFU0939F1ZW',phone:'0000000001'})
  await run('product',{sku:'A',name:'Urea 45 kg',category:'Fertilizer',technical:'',manufacturer:'',hsn:'3102',unit:'bag',barcode:'',buy:'80',sell:'105',minimum:'0',extra:{gst:'5.00'}})
  await run('lot',{product:1,number:'GOOD',made:'',expiry:''});await run('move',{lot:1,period:year,kind:'Opening',quantity:'500',reason:'Count',request:id()})
 })
 await p.reload();await see('Select Financial Year');await click('Continue to System')
 const add=async n=>{await fill('saleItem','Urea');await p.locator('#stockResults [role=option]').first().click();await fill('addquantity',String(n));await click('+ Add Item')}
 // One key saves, prints and opens the next bill
 await click('Fertilizer Sale Retail');await add(1);await shot('sale-ready');await p.keyboard.press('F10')
 await see(/FR\/1 · Walk-in · .* sent to Shop Printer/);await shot('next-bill')
 let done=await jobs();assert.equal(done.length,1);assert.equal(done[0].pages,1)
 assert.deepEqual(done[0].options,{silent:true,deviceName:'Shop Printer',printBackground:true,pageSize:'A4'})
 assert.equal(await sales(),1);assert.equal(await p.evaluate(()=>document.activeElement.name),'customerPhone');assert.equal(await p.locator('[name=quantity0]').count(),0)
 // The next customer, with an impatient double press, gives one bill and one print
 await add(2);await p.keyboard.press('F10');await p.keyboard.press('F10');await see(/FR\/2 .* sent to/)
 assert.equal(await sales(),2);assert.equal((await jobs()).length,2)
 // The button does the same. A likely duplicate is shown before anything is saved
 await add(2);await click('Save & Print');await see(/Possible duplicate of FR\/2/);await p.getByRole('button',{name:'Confirm & print',exact:true}).waitFor();assert.equal(await sales(),2)
 await p.keyboard.press('F10');await see(/FR\/3 .* sent to/);assert.equal(await sales(),3)
 // A printer fault never loses or repeats the bill
 await jam(true);await add(4);await p.keyboard.press('F10');await see(/FR\/4 is saved, but it did not print/);assert.equal(await sales(),4);await shot('printer-fault')
 await jam(false);await click('Print');await see('Sent to Shop Printer.');assert.equal(await sales(),4);assert.equal((await jobs()).length,5)
 await click('Preview');await p.locator('.previewPages canvas').waitFor({state:'visible'});await click('Close')
 // Plain saving still asks for confirmation and does not print
 await click('New sale');await add(5);await click('Save Invoice');await click('Confirm sale');await see('Original for recipient');assert.equal((await jobs()).length,5);await home()
 // Two printers: ask once and remember
 await printers(['Shop Printer','Office Laser']);await click('Fertilizer Sale Retail');await add(6);await p.keyboard.press('F10');await see('Choose the printer for bills');await shot('choose-printer');assert.equal(await sales(),5)
 await click('Office Laser');await see(/FR\/6 .* sent to Office Laser/);await home()
 // Receipt paper is as long as the bill
 await click('Business');await p.locator('[name=defaultPaper]').selectOption('80');assert.equal(await p.locator('[name=billPrinter]').inputValue(),'Office Laser');await click('Save invoice preferences');await see('Settings saved');await home()
 await click('Fertilizer Sale Retail');await add(7);await p.keyboard.press('F10');await see(/FR\/7 .* sent to/);done=(await jobs()).at(-1);assert.equal(done.options.pageSize.width,80000);assert.ok(done.options.pageSize.height>=100000);assert.equal(done.pages,1);await home()
 // An owner who wants to look first still can
 await click('Business');await p.locator('[name=billPrinter]').selectOption(':preview');await click('Save invoice preferences');await see('Settings saved');await home()
 const before=(await jobs()).length;await click('Fertilizer Sale Retail');await add(8);await p.keyboard.press('F10');await p.locator('.previewPages canvas').waitFor({state:'visible'});assert.equal(await sales(),8);assert.equal((await jobs()).length,before)
 await click('Close')
 // More than the recorded stock can be sold without another tick
 await click('New sale');assert.ok(await p.locator('[name=allowShortage]').isChecked());await add(900);await see(/Shortage .* after sale/);await click('Save Invoice');await click('Confirm sale');await see('Original for recipient');assert.equal(await sales(),9)
 // Printing needs a signed-in owner and a real printer
 assert.match(await p.evaluate(()=>window.printBill({printer:'Unknown',paper:'A4'}).then(()=>'sent',e=>e.message)),/Printing failed/)
 await app.evaluate(({powerMonitor})=>{powerMonitor.emit('lock-screen')});await p.locator('.lockScreen').waitFor()
 assert.match(await p.evaluate(()=>window.printBill({printer:'Shop Printer',paper:'A4'}).then(()=>'sent',e=>e.message)),/Sign in first/)
 console.log('PASS one-press save and print, printer fault, choice, receipt and preview')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(app)await app.close().catch(()=>{});if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('shopdesk-print-'))fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})})
