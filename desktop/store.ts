import {yearName} from '../shared/yearOpening'
import {collect} from './collections'
import {priorClosing} from './closing'
import {hsnMarker,hsnChanges,applyHsn} from './hsn'
import {masters,migrateMaster,writeMaster,related,saveDetail} from './master'
import {numberJump} from '../shared/billing'
import {officialProblems,ownerChecks} from '../shared/official'
import {reviews,postTax,migrateTax} from './tax'
import {cashEntries,postCash,migrateCash} from './cash'
import {DatabaseSync} from 'node:sqlite'
import {hashSync,verifySync,Algorithm} from '@node-rs/argon2'
import {z} from 'zod'
import type {View,Result,Command,PriorEntries} from '../shared/types'
const name=z.string().trim().regex(/^[a-zA-Z0-9._-]{3,40}$/).toLowerCase()
const password=z.string().min(4).max(128).refine(s=>s.trim().length>=4)
const shop=z.string().trim().min(2).max(80)
const hash=(s:string)=>hashSync(s,{algorithm:Algorithm.Argon2id,memoryCost:32768,timeCost:3,parallelism:1})
import {Recovery,upgrade,integrity} from './recovery'
import {billingFor,businessForm,profile,writeDetails,year} from './profile'
import {billCopies,copySchema,writeCopy} from './billCopies'
import {scan} from './sourceFiles'
import {migrateStock,indexMoves,stock,writeStock,Notice} from './inventory'
import {migrateBook,book,writeBook} from './parties'
import {migratePurchases,purchases,postPurchase,sourceUse,sourceRefs,openSources} from './purchases'
import {migrateSales,sales,postSale} from './sales'
import {migrateEvents,entries,writeEvent,lateReturns,laterEntries} from './settlement'
import {carryTable,openingItems,started,yearBooks} from './yearBooks'
import {openYear,yearPlan} from './yearOpening'
import {available} from '../shared/master'
import {backupPasswordProblem} from '../shared/backupPassword'
import {futureDate} from '../shared/entryChecks'
import {readSetting,writeSetting,settingsTable,lastNumbers,raiseFloors,preferenceInput} from './settings'
import {copyBeforeUpgrade,returnedBefore,upgradeCopies} from './upgrades'
import {checkEntryDate,entryDates} from './entryGuard'
import {copiedToday} from './offsite'
const schema=13
const optionalTables='CREATE TABLE IF NOT EXISTS entry_drafts(scope TEXT, request TEXT, payload BLOB NOT NULL, PRIMARY KEY(scope,request)) STRICT; CREATE TABLE IF NOT EXISTS purchase_adjustments(document INTEGER PRIMARY KEY REFERENCES purchase_docs(id) ON DELETE CASCADE,data TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS bill_copies(period INTEGER,id TEXT,ref TEXT,data TEXT NOT NULL,PRIMARY KEY(period,id,ref)) STRICT; CREATE TABLE IF NOT EXISTS backup_access(id INTEGER PRIMARY KEY CHECK(id=1), salt BLOB NOT NULL, sealed BLOB NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS local_access(id INTEGER PRIMARY KEY CHECK(id=1), token BLOB NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS business_secret(id INTEGER PRIMARY KEY CHECK(id=1), sealed BLOB NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS customer_secrets(party INTEGER PRIMARY KEY REFERENCES parties(id) ON DELETE CASCADE,sealed BLOB NOT NULL) STRICT; '
// Each step moves the database up one version in its own transaction.
const migrations:Record<number,(db:DatabaseSync)=>void>={2:upgrade,3:migrateStock,4:migrateBook,5:migratePurchases,6:migrateSales,7:migrateEvents,8:migrateCash,9:migrateTax,10:migrateMaster,
 11:db=>{
  db.exec('BEGIN IMMEDIATE')
  try{db.exec(settingsTable+'; PRAGMA user_version=12; COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 },
 // Tables are unchanged. Bills and credit notes made from here on carry a tax rule that earlier versions cannot read,
 // so those versions must not open the file. Full A4 was the old default; retail bills now start on half a sheet.
 12:db=>{
  db.exec('BEGIN IMMEDIATE')
  try{
   const invoice=readSetting(db,'invoice')
   if(invoice?.paper==='A4')writeSetting(db,'invoice',{...invoice,paper:'Half'})
   db.exec('PRAGMA user_version=13; COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }}
export class Store{
 private db:DatabaseSync
 recovery!:Recovery
 private current=''
 now=()=>new Date()
 private dummy=hash('temporary dummy value')
 private held=false
 machine:{encryption?:import('./machine').Encryption}={}
 constructor(private path:string,private vault?:Pick<typeof import('electron').safeStorage,'isEncryptionAvailable'|'encryptString'|'decryptString'>,private report:(action:string,error:unknown)=>void=()=>{},private appVersion=''){
  this.db=new DatabaseSync(path)
  try{this.prepare(path,vault)}catch(e){if(this.db.isOpen)this.db.close();throw e}
  indexMoves(this.db);this.db.exec(carryTable)
 }
 private prepare(path:string,vault?:Store['vault']){
  this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;')
  const version=Number(this.db.prepare('PRAGMA user_version').get()!.user_version)
  this.recovery=new Recovery(this.db,path+'.backups',path,vault)
  if(version<0||version>schema)throw Error('Unknown database version')
  this.keepPreviousVersion(path,version)
  if(version<schema)this.db.exec(optionalTables)
  if(version<2)this.createWorkspace(version)
  for(let step=Math.max(version,2);step<schema;step++)migrations[step](this.db)
  this.db.exec(optionalTables+settingsTable)
  if(version>2&&version<12&&path!==':memory:'&&returnedBefore(path)){
   const years=this.db.prepare('SELECT start FROM years').all().map(r=>Number(r.start))
   if(years.length)writeSetting(this.db,'numbering',{since:new Date().toISOString(),years})
  }
  if(this.appVersion)writeSetting(this.db,'version',this.appVersion)
 }
 // An upgrade that changes the database never starts without a verified copy. A failed copy for an ordinary update is only reported.
 private keepPreviousVersion(path:string,version:number){
  if(path===':memory:'||!version)return
  const before=version===schema?readSetting(this.db,'version'):''
  if(version===schema&&(!this.appVersion||before===this.appVersion))return
  if(version===schema&&!this.db.prepare('SELECT 1 FROM workspace').get())return
  try{copyBeforeUpgrade(this.db,path,version,before||'earlier')}
  catch(e){if(version<schema)throw e;this.report('upgrade copy',e)}
 }
 private createWorkspace(version:number){
  this.db.exec('BEGIN IMMEDIATE')
  try{
   this.db.exec('CREATE TABLE workspace(id INTEGER PRIMARY KEY CHECK(id=1),shop TEXT NOT NULL,name TEXT NOT NULL,digest TEXT NOT NULL)')
   if(version===0){
    this.db.exec('CREATE TABLE audit(id INTEGER PRIMARY KEY,time TEXT DEFAULT CURRENT_TIMESTAMP,actor TEXT NOT NULL,action TEXT NOT NULL)')
   }else{
    // Keep the original profile records outside the active sign-in path.
    const existing=this.db.prepare('SELECT shop FROM settings').get()
    if(existing){
     const owner=this.db.prepare("SELECT name,digest FROM users WHERE role='Administrator' AND enabled=1 ORDER BY rowid LIMIT 1").get()
     if(!owner)throw Error('No active workspace owner')
     this.db.prepare('INSERT INTO workspace VALUES(1,?,?,?)').run(existing.shop,owner.name,owner.digest)
    }
    this.db.exec('ALTER TABLE users RENAME TO archived_users_v1; ALTER TABLE settings RENAME TO archived_settings_v1; ALTER TABLE throttle RENAME TO archived_throttle_v1')
   }
   this.db.exec('PRAGMA user_version=2; COMMIT')
  }catch(e){this.db.exec('ROLLBACK');throw e}
 }
 openLocal(){
  const row=this.db.prepare('SELECT name,digest,token FROM workspace JOIN local_access USING(id)').get()
  // A screen that locked itself stays locked when ShopDesk is reopened.
  if(!row||!this.vault||readSetting(this.db,'held'))return
  try{
   if(!this.vault.isEncryptionAvailable())return
   const saved=JSON.parse(this.vault.decryptString(Buffer.from(row.token as Uint8Array)))
   if(saved.id!==this.workspaceId()||saved.digest!==row.digest||saved.name!==row.name)return
   this.recovery.resume(saved.key)
   this.current=String(row.name)
   this.audit('Opened with Windows account')
  }catch{this.lock()}
 }
 reconcileHsn(open:()=>ReturnType<typeof import('./legacy').originalReader>){
  if(!this.current||this.db.prepare("SELECT 1 FROM audit WHERE action LIKE ?").get(hsnMarker+'%'))return false
  if(!this.db.prepare("SELECT 1 FROM master_details WHERE kind='product' AND json_extract(snapshot,'$.period') IS NOT NULL").get())return false
  const reader=open()
  try{
   this.db.exec('BEGIN IMMEDIATE')
   const changes=hsnChanges(this.db,reader)
   if(changes.length)this.recovery.save('safety')
   applyHsn(this.db,changes)
   this.db.exec('COMMIT')
   return !!changes.length
  }finally{
   if(this.db.isTransaction)this.db.exec('ROLLBACK')
   reader.close()
  }
 }
 workspaceId(){return String(this.db.prepare('SELECT identity FROM profile WHERE id=1').get()!.identity)}
 entryDraft(scope:string,request:string,data?:string){
  if(!this.current||this.held||typeof scope!=='string'||scope.length>256||typeof request!=='string'||request.length>100||!this.vault?.isEncryptionAvailable())throw Error()
  const year=this.db.prepare('SELECT active FROM profile').get()?.active
  if(!year||!scope.startsWith(year+'/'))throw Error()
  if(data===undefined&&scope===year+'/held'&&request==='summary'){
   const counts:Record<string,number>={}
   for(const row of this.db.prepare('SELECT scope,payload FROM entry_drafts WHERE scope LIKE ?').all(year+'/%')){
    const key=String(row.scope).slice(5)
    if(!/^(sale\/(pos|[FPSO][RW])|purchase\/(all|Fertilizer|Seed|Pesticide)\/Bill)$/.test(key))continue
    if(JSON.parse(this.vault.decryptString(Buffer.from(row.payload as Uint8Array))).held)counts[key]=(counts[key]||0)+1
   }
   return JSON.stringify(counts)
  }
  if(data===undefined){
   if(request==='list'){
    const rows=this.db.prepare('SELECT payload FROM entry_drafts WHERE scope=? ORDER BY rowid DESC').all(scope)
    return JSON.stringify(rows.map(row=>JSON.parse(this.vault!.decryptString(Buffer.from(row.payload as Uint8Array)))))
   }
   const row=this.db.prepare('SELECT payload FROM entry_drafts WHERE scope=? ORDER BY rowid DESC LIMIT 1').get(scope)
   return row?this.vault.decryptString(Buffer.from(row.payload as Uint8Array)):''
  }
  if(typeof data!=='string'||data.length>2000000||!request)throw Error()
  if(data)this.db.prepare('INSERT OR REPLACE INTO entry_drafts VALUES(?,?,?)').run(scope,request,this.vault.encryptString(data))
  else this.db.prepare('DELETE FROM entry_drafts WHERE scope=? AND request=?').run(scope,request)
  return ''
 }
 // Last year's documents, loaded only when an entry crosses 31 March.
 priorEntries():PriorEntries|null{
  const active=profile(this.db).active
  if(!this.signedIn()||!active||!started(this.db,active))return null
  const year=active-1
  return {year,billing:billingFor(this.db,year),sales:sales(this.db,true,year),settlements:[...entries(this.db,true,year),...laterEntries(this.db,year)],sources:openSources(this.db,year)}
 }
 close(){this.lock();this.db.close()}
 lock(){this.current='';this.held=false;this.recovery.clear()}
 // Lock the screen without ending the session, so the unfinished bill and scheduled backups are kept.
 hold(reason='Screen locked'){
  if(!this.current||this.held)return false
  this.held=true
  try{writeSetting(this.db,'held',true);this.audit(reason)}catch(e){this.report('screen lock',e)}
  return true
 }
 private release(){this.held=false;writeSetting(this.db,'held',undefined)}
 // Used before an action that replaces the database itself.
 confirmOwner(password:unknown){
  if(!this.signedIn())throw new Notice('Sign in first.')
  this.verify(this.current,z.string().min(1).max(128).parse(password))
 }
 note(action:string){this.audit(action)}
 idleMinutes(){return readSetting(this.db,'idle')??10}
 offsite(){return readSetting(this.db,'offsite')}
 saveOffsite(value:ReturnType<Store['offsite']>,note?:string){writeSetting(this.db,'offsite',value);if(note)this.audit(note)}
 // Facts for a support file. Names, balances and entries are never included.
 health(){
  const count=(t:string)=>Number(this.db.prepare('SELECT count(*) AS n FROM '+t).get()!.n)
  const pages=Number(this.db.prepare('PRAGMA page_count').get()!.page_count)*Number(this.db.prepare('PRAGMA page_size').get()!.page_size)
  return {schema,integrity:String(this.db.prepare('PRAGMA integrity_check').get()!.integrity_check),megabytes:Math.round(pages/104857.6)/10,
   counts:Object.fromEntries(['years','products','lots','moves','parties','sales','sale_events','purchase_docs','cash_entries','entry_drafts'].map(t=>[t,count(t)])),
   backups:this.recovery.list().length,recovery:this.db.prepare('SELECT created,kind,result FROM recovery ORDER BY id DESC LIMIT 10').all()}
 }
 signedIn(){return !!this.current&&!this.held&&!!this.db.prepare('SELECT 1 FROM workspace WHERE name=?').get(this.current)}
 private closing(input:unknown){const a=input as {closing?:unknown,statement?:unknown}|null;return !!a&&typeof a==='object'&&!!(a.closing||a.statement)}
 private audit(action:string){this.db.prepare('INSERT INTO audit(actor,action) VALUES(?,?)').run(this.current||'Signed out',action)}
 private view():View{
  const config=this.db.prepare('SELECT shop,name FROM workspace').get() as {shop:string,name:string}|undefined
  if(!config)return {first:true}
  if(this.current!==config.name)return {first:false}
  if(this.held)return {first:false,locked:true,shop:config.shop,me:{name:config.name}}
  const events=this.db.prepare('SELECT time,actor,action FROM audit ORDER BY id DESC LIMIT 30').all() as View['events']
  const info=profile(this.db),catalog=stock(this.db),directory=book(this.db),extra=masters(this.db)
  const other=extra.details.filter(x=>!available(x,info.active))
  if(other.length){
   const products=new Set(other.filter(x=>x.kind==='product').map(x=>x.id))
   const parties=new Set(other.filter(x=>x.kind==='party').map(x=>x.id))
   catalog.products=catalog.products.filter(x=>!products.has(x.id))
   catalog.lots=catalog.lots.filter(x=>!products.has(x.product))
   directory.people=directory.people.filter(x=>!parties.has(x.id))
   extra.details=extra.details.filter(x=>available(x,info.active))
  }
  const year=info.active
  const before=year&&info.years.includes(year-1)?yearBooks(this.db,year-1):undefined
  const across=year?{yearPlan:yearPlan(this.db,year,this.now(),before),nextStarted:started(this.db,year+1),late:{...lateReturns(this.db,year),billing:billingFor(this.db,year-1)},
   later:laterEntries(this.db,year),sourceUse:sourceUse(this.db,year),sourceRefs:sourceRefs(this.db,year),openingItems:openingItems(this.db,year)}:{}
  const files=this.recovery.list()
  const offsite=readSetting(this.db,'offsite'),waiting=readSetting(this.db,'numbering')
  const now=this.now().getTime()
  const preferences={idle:this.idleMinutes(),printer:readSetting(this.db,'printer'),books:readSetting(this.db,'books')?.through,invoice:readSetting(this.db,'invoice'),official:readSetting(this.db,'official'),encryption:this.machine.encryption,
   offsite:offsite&&{folder:offsite.folder,sameDisk:offsite.sameDisk,last:offsite.last,failed:offsite.failed,missed:!copiedToday(offsite.last,now)&&now-Date.parse(offsite.last||offsite.set)>36*3600000},
   ...(year?{numbers:{confirm:!!waiting?.years.includes(year),last:lastNumbers(this.db,year)}}:{}),
   upgrades:upgradeCopies(this.path)}
  return {...across,preferences,backupLock:this.recovery.lockStatus(files),priorClosing:info.active?priorClosing(this.db,info.active,before):{},copies:billCopies(this.db).filter(c=>c.period===info.active),automatic:!!this.db.prepare('SELECT 1 FROM local_access').get(),protectedIds:this.db.prepare('SELECT party FROM customer_secrets').all().map(r=>Number(r.party)),first:false,shop:config.shop,me:{name:config.name},events,masters:extra,tax:reviews(this.db),cash:cashEntries(this.db),settlements:entries(this.db),sales:sales(this.db),purchases:purchases(this.db),book:directory,inventory:catalog,profile:info,backups:files}
 }
 private verify(user:string,secret:string){
  const row=this.db.prepare('SELECT digest FROM workspace WHERE name=?').get(user)
  if(!verifySync(String(row?.digest??this.dummy),secret)||!row){
   this.audit('Authentication failed')
   // Slow repeated guesses. The correct password always works immediately, including after a restart.
   const recent=this.db.prepare("SELECT action,time>datetime('now','-1 minute') AS fresh FROM audit WHERE action<>'Access denied' ORDER BY id DESC LIMIT 6").all()
   if(recent.length===6&&recent.every(r=>r.fresh&&r.action==='Authentication failed'))Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000)
   throw new Notice('Check your username and password.')
  }
 }
 dispatch(cmd:Command,input?:unknown,selectedPath?:string):Result{
  const before=this.current
  let committed=false
  try{
   if(cmd==='status')return {view:this.view()}
   if(this.held){
    if(cmd==='unlock'){
     const a=z.strictObject({password:z.string().min(1).max(128)}).parse(input)
     this.verify(this.current,a.password);this.release();this.audit('Screen unlocked')
     return {view:this.view()}
    }
    if(cmd!=='logout')return {view:this.view(),error:'ShopDesk is locked. Enter your password to continue.'}
   }
   const me=this.signedIn()?{name:this.current}:undefined
   const first=!this.db.prepare('SELECT 1 FROM workspace').get()
   const v={me,first}
   if(cmd==='logout'){if(this.current)this.audit('Signed out');if(this.held)this.release();this.lock();return {view:this.view()}}
   if(cmd==='lock'){if(v.me)this.hold();return {view:this.view()}}
   if(cmd==='cancel'){this.recovery.cancel();return {view:this.view()}}
   if(v.me||v.first){
    if(cmd==='preview'||cmd==='external'){
     const a=z.strictObject({file:z.string().optional(),password:z.string().min(1).max(128)}).parse(input)
     if(cmd==='external'&&!selectedPath)return {view:this.view()}
     const preview=this.recovery.preview(cmd==='external'?selectedPath!:a.file||'',a.password,v.first,cmd==='external')
     return {view:{...this.view(),preview}}
    }
    if(cmd==='restore'){
     const a=z.strictObject({confirm:z.literal('RESTORE'),password}).parse(input)
     if(v.me)this.verify(v.me.name,a.password)
     const owner=this.recovery.restore(v.first,v.first?hash(a.password):undefined,a.password)
     if(v.first){this.current=owner;this.recovery.unlock(a.password)}
     return {view:this.view()}
    }
   }
   if(v.me&&cmd==='backupKey'){
    const a=z.strictObject({old:z.string().min(1).max(128),password:z.string().max(1000),relock:z.boolean()}).parse(input)
    this.verify(v.me.name,a.old)
    if(a.password===a.old)throw new Notice('Choose a backup password that is different from your sign-in password.')
    const shop=String(this.db.prepare('SELECT shop FROM workspace').get()!.shop)
    const problem=backupPasswordProblem(a.password,[v.me.name,shop,a.old])
    if(problem)throw new Notice(problem)
    const relocked=this.recovery.changeLock(a.password,a.relock)
    this.audit('Backup password set · '+relocked.done+' older copies protected again')
    return {view:{...this.view(),relocked}}
   }
   if(v.me&&cmd==='backup'){this.recovery.save('manual');return {view:this.view()}}
   if(v.me&&cmd==='check'){
    const scratch=new Store(':memory:',this.vault)
    try{
     const summary=this.recovery.verifyTransactions(scratch.recovery)
     this.audit('Database integrity verified · '+summary)
     return {view:{...this.view(),verification:summary}}
    }finally{scratch.close()}
   }
   if(cmd==='login'&&!v.first&&!v.me){
    const a=z.strictObject({name,password:z.string().min(1).max(128)}).parse(input)
    this.verify(a.name,a.password);this.recovery.unlock(a.password);this.current=a.name;this.release();this.audit('Signed in')
    return {view:this.view()}
   }
   if(cmd==='password'&&v.me){
    const a=z.strictObject({old:z.string().min(1).max(128),password}).parse(input)
    this.verify(v.me.name,a.old)
   }else if(!(cmd==='setup'&&v.first)&&(!v.me||cmd==='setup')){
    this.audit('Access denied');throw new Notice('Permission denied. Sign in with an authorized account.')
   }
   if(cmd==='access'){
    const a=z.object({old:z.string().min(1).max(128)}).parse(input)
    this.verify(this.current,a.old)
   }
   // Entries on closed days or in locked books are checked here once, whichever screen they come from.
   let closed=''
   if(entryDates.has(cmd)){
    const {closedReason,...data}=(input??{}) as Record<string,unknown>
    input=data
    const day=checkEntryDate(this.db,cmd,data)
    if(day&&(typeof closedReason!=='string'||!closedReason.trim()))return {view:this.view(),needsReason:day}
    if(day)closed='Entry on closed day '+day+' · '+String(closedReason).trim().slice(0,160)
    const active=profile(this.db).active
    if(active&&(cmd==='sale'&&data.revision===undefined||cmd==='settle'||cmd==='cash'&&data.kind==='Collection')&&readSetting(this.db,'numbering')?.years.includes(active))
     throw new Notice('Confirm the last printed bill numbers first. Open Safety & settings.')
   }
   if(['eraseIds','official','books'].includes(cmd))this.verify(this.current,z.object({password:z.string().min(1).max(128)}).parse(input).password)
   this.db.exec('BEGIN IMMEDIATE')
   if(closed)this.audit(closed)
   switch(cmd){
    case 'preferences':{
     const a=preferenceInput.parse(input)
     if(a.invoice)writeSetting(this.db,'invoice',a.invoice)
     if(a.printer!==undefined)writeSetting(this.db,'printer',a.printer||undefined)
     if(a.idle!==undefined){writeSetting(this.db,'idle',a.idle);this.audit(a.idle?'Screen locks after '+a.idle+' idle minutes':'Automatic screen lock turned off')}
     break
    }
    case 'books':{
     const a=z.strictObject({password:z.string(),through:z.union([z.iso.date(),z.literal('')])}).parse(input)
     if(a.through&&futureDate(a.through,this.now()))throw new Notice('Choose a date that has already passed.')
     writeSetting(this.db,'books',a.through?{through:a.through}:undefined)
     this.audit(a.through?'Books locked through '+a.through:'Books unlocked');break
    }
    case 'numbers':{
     const a=z.strictObject({period:year,last:z.record(z.string().regex(/^([FPSO][RW]|VD|CN|RC|RF)$/),z.number().int().min(0).max(999999)),sure:z.boolean().optional()}).parse(input)
     const waiting=readSetting(this.db,'numbering')
     if(a.period!==profile(this.db).active)throw new Notice('Check financial year.')
     const known=lastNumbers(this.db,a.period)
     for(const [k,n] of Object.entries(a.last))if(n<(known[k]||0))throw new Notice('A last number cannot be lower than one already used.')
     // A skipped number can never be used again, so a mistyped digit must not pass unnoticed.
     if(!a.sure&&Object.entries(a.last).some(([k,n])=>n-(known[k]||0)>numberJump))throw new Notice('A series would skip more than '+numberJump+' numbers. Check the number, then confirm the skip.')
     raiseFloors(this.db,Object.fromEntries(Object.entries(a.last).map(([k,n])=>[a.period+'/'+k,n])))
     const years=waiting?.years.filter(y=>y!==a.period)||[]
     writeSetting(this.db,'numbering',years.length?{since:waiting!.since,years}:undefined)
     this.audit('Last printed numbers confirmed for '+a.period+' · '+Object.entries(a.last).map(([k,n])=>k+' '+n).join(', '));break
    }
    case 'official':{
     const a=z.strictObject({password:z.string(),accountant:z.string().trim().min(2).max(120),approved:z.iso.date(),checks:z.array(z.string()).max(20)}).parse(input)
     if(readSetting(this.db,'official'))throw new Notice('Official billing has already started.')
     const problems=officialProblems(this.view(),this.now())
     if(problems.length)throw new Notice(problems[0])
     if(ownerChecks.some(([key])=>!a.checks.includes(key)))throw new Notice('Complete every item in the checklist first.')
     if(futureDate(a.approved,this.now()))throw new Notice('The approval date cannot be in the future.')
     writeSetting(this.db,'official',{accountant:a.accountant,approved:a.approved,started:this.now().toISOString()})
     this.audit('Official billing started · approved by '+a.accountant+' on '+a.approved+' · confirmed '+ownerChecks.map(([k])=>k).join(', '));break
    }
    case 'eraseIds':{
     z.strictObject({password:z.string(),confirm:z.literal('ERASE')}).parse(input)
     const rows=this.db.prepare('SELECT party FROM customer_secrets').all()
     for(const row of rows){
      const id=Number(row.party),old=masters(this.db).details.find(d=>d.kind==='party'&&d.id===id)
      if(old?.data.aadhaarTail)continue
      let tail=''
      try{tail=this.recovery.readId(id).slice(-4)}catch{/* Unreadable here, so there is nothing to keep. */}
      if(tail)saveDetail(this.db,{kind:'party',id,data:{...old?.data,aadhaarTail:tail}})
     }
     this.db.exec('DELETE FROM customer_secrets')
     this.audit('Erased '+rows.length+' full Aadhaar numbers');break
    }
    case 'openings':{
     const a=z.strictObject({period:year,reason:z.string().trim().min(1).max(180),rows:z.array(z.strictObject({party:z.number().int().positive(),revision:z.number().int().positive(),side:z.enum(['Debit','Credit']),amount:z.string()})).min(1).max(5000)}).parse(input)
     if(new Set(a.rows.map(r=>r.party)).size!==a.rows.length)throw new Notice('Each account can appear only once.')
     for(const row of a.rows)writeBook(this.db,'opening',{...row,period:a.period,reason:a.reason})
     this.audit('Saved '+a.rows.length+' opening balances for '+a.period);break
    }
    case 'setup':{
     const a=z.strictObject({name,password,shop}).parse(input)
     this.db.prepare('INSERT INTO workspace VALUES(1,?,?,?)').run(a.shop,a.name,hash(a.password))
     this.current=a.name;this.audit('Workspace created');break
    }
    case 'business':{
     const a=businessForm.parse(input)
     if(a.shop)this.db.prepare('UPDATE workspace SET shop=? WHERE id=1').run(a.shop)
     if(a.account&&a.removeAccount)throw new Notice('Choose either replace or remove account.')
     if((a.account||a.removeAccount)&&!a.details)throw new Notice('Missing bank details.')
     if(a.details){
      const prior=profile(this.db).legacyProfile
      const accountTail=a.removeAccount?'':a.account?.slice(-4)??prior?.accountTail??''
      if(a.account||a.removeAccount)this.recovery.saveBank(a.account||'')
      writeDetails(this.db,{...a.details,year:prior?.year,accountTail})
     }
     this.db.prepare('UPDATE profile SET address=?,gstin=?,phone=?').run(a.address,a.gstin,a.phone)
     this.audit('Business profile updated');break
    }
    case 'tax':{const message=postTax(this.db,input);if(message)this.audit(message);break}
    case 'cash':{const message=(input as {kind?:string})?.kind==='Collection'?collect(this.db,input,this.view()):postCash(this.db,input,false,false,this.closing(input)?this.view():undefined);if(message)this.audit(message);break}
    case 'openYear':{const message=openYear(this.db,input,this.now(),()=>this.recovery.save('safety'));if(message)this.audit(message);break}
    case 'settle':{const message=writeEvent(this.db,input,()=>this.view());if(message)this.audit(message);break}
    case 'billCopy':{
     const c=copySchema.parse(input)
     if(c.period!==profile(this.db).active)throw new Notice('Check financial year.')
     writeCopy(this.db,c);this.audit('Saved local bill copy '+c.ref);break
    }
    case 'sale':{const message=postSale(this.db,input,()=>this.view(),this.now(),!!readSetting(this.db,'official'));this.db.prepare('DELETE FROM entry_drafts WHERE request=?').run((input as {request:string}).request);if(message)this.audit(message);break}
    case 'purchase':{const message=postPurchase(this.db,input);this.db.prepare('DELETE FROM entry_drafts WHERE request=?').run((input as {request:string}).request);if(message)this.audit(message);break}
    case 'master':this.audit(writeMaster(this.db,input));break
    case 'party':{
     const party=input as {id?:number,extra?:Record<string,string>}
     if(party?.id&&party.extra){
      let value=''
      try{value=this.recovery.readId(party.id)}catch{/* Saved under another Windows account. */}
      if(value&&party.extra.aadhaarTail!==value.slice(-4))throw new Notice('The last four digits must match the saved Aadhaar number.')
     }
     this.audit(related(this.db,'party',input,x=>writeBook(this.db,'party',x))!);break}
    case 'opening':{this.audit(writeBook(this.db,cmd,input));break}
    case 'product':this.audit(related(this.db,'product',input,x=>writeStock(this.db,'product',x))!);break
    case 'lot':case 'move':{
     const action=writeStock(this.db,cmd,input)
     if(action)this.audit(action)
     break
    }
    case 'year':{
     const a=z.strictObject({start:year}).parse(input)
     this.db.prepare('INSERT OR IGNORE INTO years VALUES(?)').run(a.start)
     this.db.prepare('UPDATE profile SET active=?').run(a.start)
     this.audit('Selected year '+yearName(a.start));break
    }
    case 'scan':{
     if(!selectedPath)throw new Notice('Select one extracted year folder.')
     try{scan(this.db,selectedPath)}catch(e){throw e instanceof Notice?e:new Notice('Could not stage this folder. Check names, file permissions and table format.')}
     this.audit('Staged DBF inventory only');break
    }
    case 'settings':{
     const a=z.strictObject({shop}).parse(input)
     this.db.prepare('UPDATE workspace SET shop=?').run(a.shop)
     this.audit('Workspace settings updated');break
    }
    case 'access':{
     const a=z.strictObject({old:z.string().min(1).max(128),mode:z.enum(['require','skip'])}).parse(input)
     if(a.mode==='skip'){
      if(!this.vault?.isEncryptionAvailable()||process.platform!=='win32')throw new Notice('Windows secure storage is unavailable.')
      const digest=this.db.prepare('SELECT digest FROM workspace').get()!.digest
      const token=this.vault.encryptString(JSON.stringify({id:this.workspaceId(),name:this.current,digest,key:this.recovery.localKey()}))
      this.db.prepare('INSERT OR REPLACE INTO local_access VALUES(1,?)').run(token)
      this.audit('Password prompt disabled')
     }else{
      this.db.exec('DELETE FROM local_access')
      this.audit('Password prompt enabled')
     }
     break
    }
    case 'password':{
     this.db.exec('DELETE FROM local_access')
     const a=z.object({password}).parse(input)
     this.recovery.rotateIds(a.password)
    this.db.prepare('UPDATE workspace SET digest=? WHERE name=?').run(hash(a.password),this.current)
     this.audit('Password changed');break
    }
    default:throw new Notice('Unknown action.')
   }
   this.db.exec('COMMIT')
   committed=true
   if(cmd==='setup'||cmd==='password')this.recovery.unlock((input as {password:string}).password)
   return {view:this.view()}
  }catch(e){
   try{this.db.exec('ROLLBACK')}catch{}
   if(e instanceof Notice&&e.cause)this.report(cmd,e.cause)
   if(!(e instanceof Notice||e instanceof z.ZodError)){
    this.report(cmd,e)
    const code=Number((e as {errcode?:number}).errcode)&255
    // The transaction was rolled back, so a busy or full disk does not need a new sign-in.
    if(!committed&&before&&(code===5||code===13))
     return {view:this.view(),error:code===5?'Another program is using the database. Nothing was saved. Close it and try again.':'The disk is full. Nothing was saved. Free some space and try again.'}
    this.lock()
    if(committed)return {view:{first:false},error:'Saved, but the screen could not refresh. Sign in again and check the latest entry before repeating it.'}
   }
   else if(!before&&cmd==='setup')this.lock()
   return {view:this.view(),error:e instanceof Notice?e.message:e instanceof z.ZodError?'Check the highlighted requirements and try again.':'Unable to save. Check local storage and sign in again.'}
  }
 }
}
