import {masters,masterSchema,restoreMasters} from './master'
import {reviews,postTax,taxSchema} from './tax'
import {cashEntries,postCash,cashSchema} from './cash'
import {DatabaseSync} from 'node:sqlite'
import {createHmac,randomUUID,randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {mkdirSync,readFileSync,writeFileSync,renameSync,readdirSync,statSync,lstatSync,rmSync,openSync,readSync,closeSync} from 'node:fs'
import {backupKey,decrypt,encrypt,identityOf,isLocked,newLock,saltOf,signInKey,type Lock} from './backupLock'
import {z} from 'zod'

import {stockSchema,stock,importStock,Notice} from './inventory'
import {bookSchema,book,restoreBook} from './parties'
import {purchaseSchema,purchases,restorePurchases} from './purchases'
import {salesSchema,sales,restoreSales} from './sales'
import {eventSchema,entries,restoreEvents} from './settlement'
import {carrySchema,carries} from './yearBooks'
import {restoreCarries} from './yearOpening'
export {Notice}
export const year=z.number().int().min(1900).max(2199)
export const business=z.strictObject({address:z.string().trim().max(300),gstin:z.string().trim().toUpperCase().regex(/^([A-Z0-9]{15})?$/),phone:z.string().trim().max(24)})
export function upgrade(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{
 db.exec(`
 CREATE TABLE profile(id INTEGER PRIMARY KEY CHECK(id=1),identity TEXT NOT NULL UNIQUE,address TEXT NOT NULL DEFAULT '',gstin TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',active INTEGER REFERENCES years(start));
 CREATE TABLE years(start INTEGER PRIMARY KEY CHECK(start BETWEEN 1900 AND 2199));
 CREATE TABLE staging(file TEXT PRIMARY KEY,records INTEGER NOT NULL CHECK(records>=0),deleted INTEGER NOT NULL CHECK(deleted BETWEEN 0 AND records),digest TEXT NOT NULL);
 CREATE TABLE recovery(id INTEGER PRIMARY KEY,created TEXT NOT NULL,kind TEXT NOT NULL,result TEXT NOT NULL);
 PRAGMA user_version=3;`)
 db.prepare('INSERT INTO profile(id,identity) VALUES(1,?)').run(randomUUID())
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function integrity(db:DatabaseSync){
 if(db.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw new Notice('Database integrity check failed. Stop editing and keep existing backups.')
}
const fileName=z.string().regex(/^[A-Z0-9_-]{1,48}\.DBF$/)
const manifest=z.array(z.strictObject({file:fileName,records:z.number().int().nonnegative(),deleted:z.number().int().nonnegative(),digest:z.string().regex(/^[a-f0-9]{64}$/)}).refine(r=>r.deleted<=r.records)).max(500)
export function inspectTable(file:string,b:Buffer){
  if(b.length<33)throw new Notice('Incomplete DBF header.')
  const records=b.readUInt32LE(4),h=b.readUInt16LE(8),w=b.readUInt16LE(10)
  if(![3,48].includes(b[0])||h<33||w<1||h+records*w>b.length)throw new Notice('Unsupported or truncated DBF table.')
  let deleted=0
  for(let j=h;j<h+records*w;j+=w){
   if(b[j]===42)deleted++
   else if(b[j]!==32)throw new Notice('Invalid DBF row marker.')
  }
  return {file:file.toUpperCase(),records,deleted,digest:createHash('sha256').update(b).digest('hex')}
}
export function inspectFolder(dir:string){
 const rows=[]
 for(const file of readdirSync(dir).filter(n=>/\.dbf$/i.test(n))){
  const path=join(dir,file),stat=lstatSync(path)
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>64*1024*1024||rows.length>=500)throw new Notice('Choose a single year folder of ordinary DBF files.')
  const b=readFileSync(path)
  rows.push(inspectTable(file,b))
 }
 if(!rows.length)throw new Notice('Choose an extracted financial-year folder containing DBF files.')
 return manifest.parse(rows)
}
function stage(db:DatabaseSync,rows:z.infer<typeof manifest>){
 db.exec('DELETE FROM staging')
 const put=db.prepare('INSERT INTO staging VALUES(?,?,?,?)')
 for(const r of rows)put.run(r.file,r.records,r.deleted,r.digest)
}
export function scan(db:DatabaseSync,dir:string){stage(db,inspectFolder(dir))}
const info=z.string().max(120)
const legacyProfile=z.strictObject({year:year.optional(),alternate:info,fertilizer:info,wholesale:info,pesticide:info,seed:info,cotton:info,bank:info,branch:info,accountTail:z.string().max(4),ifsc:info})
const accountNumber=z.string().regex(/^[0-9]{4,34}$/)
export const businessForm=business.extend({shop:z.string().trim().min(2).max(80).optional(),
 details:legacyProfile.omit({year:true,accountTail:true}).optional(),account:accountNumber.optional(),removeAccount:z.boolean().optional()})
function legacyDetails(db:DatabaseSync){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='business_extra'").get())return
 const row=db.prepare('SELECT data FROM business_extra WHERE id=1').get()
 return row?legacyProfile.parse(JSON.parse(String(row.data))):undefined
}
export function writeDetails(db:DatabaseSync,data?:z.infer<typeof legacyProfile>){
 db.exec('CREATE TABLE IF NOT EXISTS business_extra(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL) STRICT')
 if(data)db.prepare('INSERT OR REPLACE INTO business_extra VALUES(1,?)').run(JSON.stringify(legacyProfile.parse(data)))
 else db.exec('DELETE FROM business_extra')
}
const protectedRows=z.array(z.strictObject({party:z.number().int().positive(),value:z.string().regex(/^[2-9]\d{11}$/)}))
const offsets=z.record(z.string().regex(/^[FPSO][RW]$/),z.number().int().min(0).max(999999999))
function billingRows(db:DatabaseSync){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='billing_start'").get())return []
 return db.prepare('SELECT period,data FROM billing_start').all().map(row=>({period:Number(row.period),bases:offsets.parse(JSON.parse(String(row.data)))}))
}
export function saveBases(db:DatabaseSync,period:number,bases:Record<string,number>){
 db.exec('CREATE TABLE IF NOT EXISTS billing_start(period INTEGER PRIMARY KEY,data TEXT NOT NULL) STRICT')
 db.prepare('INSERT INTO billing_start VALUES(?,?)').run(period,JSON.stringify(offsets.parse(bases)))
}
export const copySchema=z.strictObject({
 period:year,id:z.string().regex(/^original-\d+$/),ref:z.string().max(180).regex(/^(?:[FPSO]R\/\d+|(?:PV|DR)\/.*\/.+)$/),
 date:z.iso.date(),party:z.string().trim().min(1).max(400),
 lines:z.array(z.strictObject({item:z.string().trim().min(1).max(600),qty:z.string().regex(/^\d{1,10}(\.\d{1,3})?$/),rate:z.string().regex(/^\d{1,10}(\.\d{1,4})?$/),amount:z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)})).min(1).max(500)
}).refine(c=>c.date>=c.period+'-04-01'&&c.date<=(c.period+1)+'-03-31')
export type BillCopy=z.infer<typeof copySchema>
export function billCopies(db:DatabaseSync):BillCopy[]{
 return db.prepare('SELECT data FROM bill_copies').all().map(r=>copySchema.parse(JSON.parse(String(r.data))))
}
export function writeCopy(db:DatabaseSync,c:BillCopy){
 db.prepare('INSERT OR REPLACE INTO bill_copies VALUES(?,?,?,?)').run(c.period,c.id,c.ref,JSON.stringify(c))
}
const portableDraft=z.strictObject({
 scope:z.string().max(256),request:z.string().min(1).max(100),data:z.string().max(2000000)
}).refine(row=>{
 try{
  const value=JSON.parse(row.data)
  return value.request===row.request&&typeof value.time==='string'&&value.values!=null&&typeof value.values==='object'&&
   (value.held===undefined||typeof value.held==='boolean')
 }catch{return false}
})
const snapshot=z.strictObject({
 drafts:z.array(portableDraft).optional(),
 copies:z.array(copySchema).optional(),
 carries:carrySchema.optional(),
 numbering:z.array(z.strictObject({period:year,bases:offsets})).optional(),
 bankAccount:accountNumber.optional(),legacyProfile:legacyProfile.optional(),customerIds:protectedRows.optional(),
 schema:z.union([z.literal(3),z.literal(4),z.literal(5),z.literal(6),z.literal(7),z.literal(8),z.literal(9),z.literal(10),z.literal(11)]),masters:masterSchema.optional(),tax:taxSchema.optional(),cash:cashSchema.optional(),settlements:eventSchema.optional(),sales:salesSchema.optional(),purchases:purchaseSchema.optional(),book:bookSchema.optional(),inventory:stockSchema.optional(),identity:z.string().uuid(),created:z.iso.datetime(),shop:z.string().min(2).max(80),
 owner:z.string().regex(/^[a-z0-9._-]{3,40}$/),business,years:z.array(year).max(300),active:year.nullable(),staging:manifest,
 events:z.array(z.object({time:z.string(),actor:z.string(),action:z.string()}))
}).refine(s=>s.active===null||s.years.includes(s.active)).refine(s=>s.schema===3?!s.inventory:!!s.inventory).refine(s=>s.schema>=5?!!s.book:!s.book).refine(s=>s.schema>=6?!!s.purchases:!s.purchases).refine(s=>s.schema>=7?!!s.sales:!s.sales).refine(s=>s.schema>=8?!!s.settlements:!s.settlements).refine(s=>s.schema>=9?!!s.cash:!s.cash).refine(s=>s.schema>=10?!!s.tax:!s.tax).refine(s=>s.schema===11?!!s.masters:!s.masters)
type Snapshot=z.infer<typeof snapshot>
function capture(db:DatabaseSync,customerIds:z.infer<typeof protectedRows>,drafts:z.infer<typeof portableDraft>[],bankAccount?:string){
 const p=db.prepare('SELECT * FROM profile').get()!,w=db.prepare('SELECT * FROM workspace').get()!
 return snapshot.parse({carries:carries(db),drafts,copies:billCopies(db),numbering:billingRows(db),bankAccount,legacyProfile:legacyDetails(db),customerIds,schema:11,masters:masters(db),tax:reviews(db,true),cash:cashEntries(db,true),settlements:entries(db,true),sales:sales(db,true),purchases:purchases(db,true),book:book(db,true),inventory:stock(db,true),identity:p.identity,created:new Date().toISOString(),shop:w.shop,owner:w.name,
 business:{address:p.address,gstin:p.gstin,phone:p.phone},active:p.active,
 years:db.prepare('SELECT start FROM years ORDER BY start').all().map(r=>r.start),
 staging:db.prepare('SELECT * FROM staging').all(),events:db.prepare('SELECT time,actor,action FROM audit ORDER BY id').all()})
}
export const billingFor=(db:DatabaseSync,period:number)=>billingRows(db).find(row=>row.period===period)?.bases
export function profile(db:DatabaseSync){
 const p=db.prepare('SELECT address,gstin,phone,active FROM profile').get() as {address:string,gstin:string,phone:string,active:number|null}
 const years=db.prepare('SELECT start FROM years ORDER BY start DESC').all().map(r=>Number(r.start))
 const stats=db.prepare('SELECT count(*) AS files,coalesce(sum(records-deleted),0) AS records,coalesce(sum(deleted),0) AS deleted FROM staging').get() as {files:number,records:number,deleted:number}
 const log=db.prepare('SELECT created,kind,result FROM recovery ORDER BY id DESC LIMIT 10').all() as {created:string,kind:string,result:string}[]
 return {...p,billing:billingRows(db).find(row=>row.period===p.active)?.bases,legacyProfile:legacyDetails(db),years,stats:{...stats},log}
}
const pattern=/^\d{13}-(manual|hourly|safety)-[a-f0-9-]{36}\.shopdesk$/
const derive=signInKey
const maxFile=64*1024*1024,maxContent=400*1024*1024
function seal(data:Snapshot,key:Buffer,salt?:Buffer){
 return encrypt(gzipSync(JSON.stringify(data)),data.identity,key,salt)
}
function open(bytes:Buffer,key:Buffer){
 const plain=decrypt(bytes,key)
 // Snapshots made before compression start with a JSON brace.
 const data=snapshot.parse(JSON.parse((plain[0]===0x1f&&plain[1]===0x8b?gunzipSync(plain,{maxOutputLength:maxContent}):plain).toString()))
 if(data.identity!==identityOf(bytes))throw Error()
 return data
}
// Keep every hourly copy for two days, then the last of each day for 90 days and the last of each month.
// Manual and safety copies are never removed.
export function expiredCopies(files:string[],now=Date.now()){
 const kept=new Set<string>(),day=86400000,expired:string[]=[]
 for(const file of files.filter(f=>pattern.test(f)&&f.split('-')[1]==='hourly').sort().reverse()){
  const time=Number(file.slice(0,13)),age=now-time
  if(age<2*day)continue
  const at=new Date(time),month=at.getFullYear()+'/'+at.getMonth()
  const slot=age<90*day?month+'/'+at.getDate():month
  if(kept.has(slot))expired.push(file)
  else kept.add(slot)
 }
 return expired
}
export class Recovery{
 private key?:Buffer
 private skipped=0
 private pending?:Snapshot
 private pendingLock?:Lock
 private headers=new Map<string,boolean>()
 private last=0
 constructor(private db:DatabaseSync,readonly folder:string,private vault?:Pick<typeof import('electron').safeStorage,'isEncryptionAvailable'|'encryptString'|'decryptString'>){}
 private snapshot(){
  const rows=this.db.prepare('SELECT * FROM entry_drafts ORDER BY rowid').all()
  if(rows.length&&!this.vault?.isEncryptionAvailable())throw new Notice('Cannot unlock saved drafts. Check Windows encryption before backing up.')
  // Drafts are bound to one Windows profile. An unreadable draft must never block a copy of the posted records.
  const drafts=rows.flatMap(row=>{
   try{return [portableDraft.parse({scope:row.scope,request:row.request,data:this.vault!.decryptString(Buffer.from(row.payload as Uint8Array))})]}
   catch{return []}
  })
  this.skipped=rows.length-drafts.length
  return capture(this.db,this.privateRows(),drafts,this.readBank()||undefined)
 }
 // Replay the same validation as a real restore, on an isolated empty database.
 verifyTransactions(target:Recovery){
  integrity(this.db)
  if(target===this||target.db.prepare('SELECT 1 FROM workspace').get())throw new Notice('An empty verification database is required.')
  const s=this.snapshot()
  target.pending=s
  try{
   target.restore(true,'verification',randomUUID())
  }catch(error){throw new Notice('Transaction replay failed. Check bill totals, stock links, opening revisions and payments before continuing.',{cause:(error as Error).cause??error})}
  for(const query of [
   'SELECT number,period,series,seq,party,request,due FROM sales ORDER BY number',
   'SELECT number,invoice,revision,request FROM sale_events ORDER BY number',
   'SELECT * FROM sale_moves ORDER BY movement',
   'SELECT * FROM event_moves ORDER BY movement',
   'SELECT * FROM year_carry ORDER BY period,revision'
  ]){
   if(JSON.stringify(this.db.prepare(query).all())!==JSON.stringify(target.db.prepare(query).all()))
    throw new Notice('Transaction mismatch in '+query.split(' FROM ')[1].split(' ')[0]+'. Check invoice and stock records.')
  }
  return (s.sales?.length||0)+' sales, '+(s.purchases?.docs.length||0)+' purchase documents, '+(s.settlements?.length||0)+' follow-up entries, '+(s.cash?.length||0)+' cash entries and '+(s.book?.entries.length||0)+' opening revisions'
 }
 private idKey(key=this.key,bank=false){
  if(!key)throw new Notice('Sign in first.')
  return createHmac('sha256',key).update(bank?'ShopDesk/business-account/v1':'ShopDesk/customer-id/v1').digest()
 }
 readId(party:number){
  return this.openSecret(party)
 }
 readBank(){return this.openSecret('bank')}
 private openSecret(party:number|'bank'){
  const row=party==='bank'?this.db.prepare('SELECT sealed FROM business_secret WHERE id=1').get():this.db.prepare('SELECT sealed FROM customer_secrets WHERE party=?').get(party)
  if(!row)return ''
  const data=Buffer.from(row.sealed as Uint8Array),key=this.idKey(this.key,party==='bank')
  try{
   const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
   cipher.setAAD(Buffer.from(String(party)))
   cipher.setAuthTag(data.subarray(12,28))
   return Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString()
  }catch{throw new Notice('Unable to unlock customer details.')}finally{key.fill(0)}
 }
 private privateRows(){
  return this.db.prepare('SELECT party FROM customer_secrets').all().map(r=>({party:Number(r.party),value:this.readId(Number(r.party))}))
 }
 storeId(party:number,value:string,root=this.key){
  this.sealSecret(party,value,root)
 }
 saveBank(value:string,root=this.key){
  if(!value){this.db.exec('DELETE FROM business_secret');return}
  this.sealSecret('bank',accountNumber.parse(value),root)
 }
 private sealSecret(party:number|'bank',value:string,root=this.key){
  const key=this.idKey(root,party==='bank'),iv=randomBytes(12)
  try{
   const cipher=createCipheriv('aes-256-gcm',key,iv)
   cipher.setAAD(Buffer.from(String(party)))
   const data=Buffer.concat([cipher.update(value),cipher.final()])
   const sealed=Buffer.concat([iv,cipher.getAuthTag(),data])
   if(party==='bank')this.db.prepare('INSERT OR REPLACE INTO business_secret VALUES(1,?)').run(sealed)
   else this.db.prepare('INSERT INTO customer_secrets VALUES(?,?)').run(party,sealed)
  }finally{key.fill(0)}
 }
 rotateIds(password:string){
  const rows=this.privateRows(),bank=this.readBank()
  if(!rows.length&&!bank)return
  const root=derive(password,this.identity())
  try{
   this.db.exec('DELETE FROM customer_secrets')
   if(bank)this.saveBank(bank,root)
   for(const row of rows)this.storeId(row.party,row.value,root)
  }finally{root.fill(0)}
 }
 private identity(){return String(this.db.prepare('SELECT identity FROM profile').get()!.identity)}
 localKey(){
  if(!this.key)throw new Notice('Sign in first.')
  return this.key.toString('base64')
 }
 resume(key:string){
  const root=Buffer.from(key,'base64')
  if(root.length!==32)throw new Error('Invalid local key')
  this.clear();this.key=root
 }
 unlock(password:string){this.clear();this.key=derive(password,this.identity())}
 clear(){this.key?.fill(0);this.key=undefined;this.cancel()}
 cancel(){this.pending=undefined;this.pendingLock?.key.fill(0);this.pendingLock=undefined}
 // The key made from the backup password is kept under Windows encryption, so hourly copies need no prompt.
 private storeLock(lock:Lock){
  if(!this.vault?.isEncryptionAvailable())throw new Notice('Windows secure storage is unavailable. The backup password was not changed.')
  this.db.prepare('INSERT OR REPLACE INTO backup_access VALUES(1,?,?)').run(lock.salt,this.vault.encryptString(lock.key.toString('base64')))
 }
 private lock():Lock|undefined{
  const row=this.db.prepare('SELECT salt,sealed FROM backup_access WHERE id=1').get()
  if(!row)return
  try{
   const key=Buffer.from(this.vault!.decryptString(Buffer.from(row.sealed as Uint8Array)),'base64')
   if(key.length!==32)throw Error()
   return {key,salt:Buffer.from(row.salt as Uint8Array)}
  }catch{throw new Notice('Backups are paused because this Windows account cannot unlock the backup password. Open Backups and set the backup password again.')}
 }
 // Copies that still open with a sign-in password. A file's first bytes never change except when it is protected again.
 private weak(files=this.list()){
  return files.filter(file=>{
   let old=this.headers.get(file)
   if(old===undefined){
    try{
     const head=Buffer.alloc(4),fd=openSync(join(this.folder,file),'r')
     try{readSync(fd,head,0,4,0)}finally{closeSync(fd)}
     old=!isLocked(head)
    }catch{return false}
    this.headers.set(file,old)
   }
   return old
  })
 }
 lockStatus(files:string[]):{state:'none'|'ready'|'broken',weak:string[]}{
  let state:'none'|'ready'|'broken'='none'
  try{const lock=this.lock();if(lock){lock.key.fill(0);state='ready'}}catch{state='broken'}
  return {state,weak:this.weak(files)}
 }
 // Save the new password and prove it with a verified copy before touching any existing file.
 changeLock(password:string,relock:boolean){
  if(!this.key)throw new Notice('Sign in first.')
  let old:Lock|undefined
  try{old=this.lock()}catch{/* Setting the password again is the way out of a lost Windows key. */}
  const next=newLock(password)
  try{
   this.db.exec('BEGIN IMMEDIATE')
   try{this.storeLock(next);this.save('manual');this.db.exec('COMMIT')}
   catch(error){try{this.db.exec('ROLLBACK')}catch{}throw error}
   let done=0,left=0
   if(relock)for(const file of this.list()){
    const result=this.protect(file,next,old)
    if(result==='done')done++
    else if(result==='left')left++
   }
   return {done,left}
  }finally{next.key.fill(0);old?.key.fill(0)}
 }
 // Lock one copy again with the new key. The original stays until its replacement has been read back.
 private protect(file:string,next:Lock,old?:Lock){
  const path=join(this.folder,file),part=path+'.partial'
  try{
   if(statSync(path).size>maxFile)return 'left'
   const bytes=readFileSync(path),modern=isLocked(bytes)
   if(modern&&saltOf(bytes).equals(next.salt))return 'same'
   const key=modern?old&&saltOf(bytes).equals(old.salt)?old.key:undefined:this.key
   if(!key)return 'left'
   const plain=decrypt(bytes,key)
   writeFileSync(part,encrypt(plain,identityOf(bytes),next.key,next.salt),{flush:true})
   if(!decrypt(readFileSync(part),next.key).equals(plain))throw Error()
   renameSync(part,path)
   this.headers.delete(file)
   return 'done'
  }catch{
   rmSync(part,{force:true})
   return 'left'
  }
 }
 list(){
  try{return readdirSync(this.folder).filter(f=>pattern.test(f)).sort().reverse()}
  catch{return []}
 }
 private log(kind:string,result:string){
  this.db.prepare('INSERT INTO recovery(created,kind,result) VALUES(?,?,?)').run(new Date().toISOString(),kind,result)
 }
 due(now=Date.now()){
  if(!this.key||now-this.last<3600000)return
  this.last=now
  try{this.save('hourly')}catch(error){this.last=now-3300000;throw error}
 }
 private prune(){
  try{
   for(const file of expiredCopies(this.list()))rmSync(join(this.folder,file))
   for(const file of readdirSync(this.folder))if(/^\d{13}-.*\.shopdesk\.partial$/.test(file))rmSync(join(this.folder,file))
  }catch{/* A locked old copy is retried after the next backup. */}
 }
 save(kind:'manual'|'hourly'|'safety'){
  if(!this.key)throw new Notice('Sign in first.')
  let lock:Lock|undefined
  try{
   lock=this.lock()
   integrity(this.db)
   const s=this.snapshot(),key=lock?.key??this.key
   mkdirSync(this.folder,{recursive:true})
   const file=join(this.folder,Date.now()+'-'+kind+'-'+randomUUID()+'.shopdesk')
   const bytes=seal(s,key,lock?.salt)
   if(bytes.length>maxFile)throw new Notice('Backup failed. Records exceed the snapshot size limit. Close ShopDesk and copy its data folder to another drive.')
   writeFileSync(file+'.partial',bytes,{flag:'wx',flush:true})
   open(readFileSync(file+'.partial'),key)
   renameSync(file+'.partial',file)
   this.log(kind,this.skipped?'Verified · '+this.skipped+' unreadable drafts skipped':'Verified')
   if(kind==='hourly')this.prune()
  }catch(error){this.log(kind,'Failed');if(error instanceof Notice)throw error;throw new Notice('Backup failed. Check available disk space and folder permissions.',{cause:error})}
  finally{lock?.key.fill(0)}
 }
 preview(file:string,password:string,fresh:boolean,external=false){
  this.cancel()
  let modern=false
  try{
   if(!external&&!pattern.test(file))throw Error()
   const path=external?file:join(this.folder,file)
   if(!path.endsWith('.shopdesk')||lstatSync(path).isSymbolicLink()||statSync(path).size>maxFile)throw Error()
   const b=readFileSync(path)
   modern=isLocked(b)
   const id=z.string().uuid().parse(identityOf(b))
   const salt=modern?Buffer.from(saltOf(b)):undefined
   const k=salt?backupKey(password,salt):derive(password,id)
   try{
    const s=open(b,k)
    if(!fresh&&s.identity!==this.identity())throw new Notice('This backup belongs to another workspace.')
    if(!fresh&&!s.inventory&&this.db.prepare('SELECT 1 FROM products').get())throw new Notice('This older snapshot lacks inventory. Recover it only in an empty workspace.')
    if(!fresh&&!s.book&&this.db.prepare('SELECT 1 FROM parties').get())throw new Notice('This older backup lacks contacts and opening balances. Recover it in an empty workspace.')
    if(!fresh&&!s.purchases&&this.db.prepare('SELECT 1 FROM purchase_docs').get())throw new Notice('This older snapshot lacks purchase records.')
    if(!fresh&&!s.sales&&this.db.prepare('SELECT 1 FROM sales').get())throw new Notice('This backup lacks sales records.')
    if(!fresh&&!s.masters&&this.db.prepare('SELECT 1 FROM master_records UNION ALL SELECT 1 FROM master_details LIMIT 1').get())throw new Notice('This backup lacks master records.')
    if(!fresh&&!s.tax&&this.db.prepare('SELECT 1 FROM tax_reviews').get())throw new Notice('This backup lacks purchase tax reviews.')
    if(!fresh&&!s.cash&&this.db.prepare('SELECT 1 FROM cash_entries').get())throw new Notice('This backup lacks cash records.')
    if(!fresh&&!s.settlements&&this.db.prepare('SELECT 1 FROM sale_events').get())throw new Notice('This backup lacks returns and payments.')
    this.pending=s
    if(salt&&fresh)this.pendingLock={key:Buffer.from(k),salt}
    return {drafts:s.drafts?.length,held:s.drafts?.filter(x=>JSON.parse(x.data).held).length,shop:s.shop,created:s.created,years:s.years.length,files:s.staging.length,products:s.inventory?.products.length||0,movements:s.inventory?.moves.length||0,contacts:s.book?.people.length||0,openings:s.book?.entries.length||0,purchases:s.purchases?.docs.length||0,sales:s.sales?.length||0,masters:(s.masters?.records.length||0)+(s.masters?.details.length||0),tax:s.tax?.length||0,cash:s.cash?.length||0,settlements:s.settlements?.length||0}
   }finally{k.fill(0)}
  }catch(e){this.log('Verify','Rejected');throw e instanceof Notice?e:new Notice(modern?'Cannot verify backup. This copy needs its backup password, not the sign-in password. Check the password, file and version.':'Cannot verify backup. This copy needs the sign-in password from its date. Check the password, file and version.')}
 }
 restore(fresh:boolean,newDigest?:string,newPassword?:string){
  const s=this.pending,adopt=this.pendingLock&&{key:Buffer.from(this.pendingLock.key),salt:this.pendingLock.salt}
  if(!s||(!fresh&&s.identity!==this.identity()))throw new Notice('Verify the backup again before restoring.')
  this.cancel()
  if(!fresh&&!s.inventory&&this.db.prepare('SELECT 1 FROM products').get())throw new Notice('This snapshot lacks inventory.')
  if(!fresh&&!s.book&&this.db.prepare('SELECT 1 FROM parties').get())throw new Notice('This backup lacks contacts and opening balances.')
  if(!fresh&&!s.purchases&&this.db.prepare('SELECT 1 FROM purchase_docs').get())throw new Notice('This backup lacks purchase records.')
  if(!fresh&&!s.sales&&this.db.prepare('SELECT 1 FROM sales').get())throw new Notice('This backup lacks sales records.')
  if(!fresh&&!s.masters&&this.db.prepare('SELECT 1 FROM master_records UNION ALL SELECT 1 FROM master_details LIMIT 1').get())throw new Notice('This backup lacks master records.')
    if(!fresh&&!s.tax&&this.db.prepare('SELECT 1 FROM tax_reviews').get())throw new Notice('This backup lacks purchase tax reviews.')
    if(!fresh&&!s.cash&&this.db.prepare('SELECT 1 FROM cash_entries').get())throw new Notice('This backup lacks cash records.')
    if(!fresh&&!s.settlements&&this.db.prepare('SELECT 1 FROM sale_events').get())throw new Notice('This backup lacks returns and payments.')
  if(!fresh)this.save('safety')
  const db=this.db
  try{
   db.exec('BEGIN IMMEDIATE')
   if(fresh){
    if(!newDigest||db.prepare('SELECT 1 FROM workspace').get())throw Error()
    db.prepare('INSERT INTO workspace VALUES(1,?,?,?)').run(s.shop,s.owner,newDigest)
    const event=db.prepare('INSERT INTO audit(time,actor,action) VALUES(?,?,?)')
    for(const e of s.events)event.run(e.time,e.actor,e.action)
    // A recovered workspace keeps using the backup password that was just proven.
    if(adopt&&this.vault?.isEncryptionAvailable())this.storeLock(adopt)
   }else db.prepare('UPDATE workspace SET shop=? WHERE id=1').run(s.shop)
   db.exec('DELETE FROM year_carry; DELETE FROM entry_drafts; DELETE FROM customer_secrets; DELETE FROM master_details; DELETE FROM master_records; DELETE FROM tax_reviews; DELETE FROM cash_entries; DELETE FROM event_moves; DELETE FROM sale_events; DELETE FROM sale_moves; DELETE FROM sales; DELETE FROM purchase_lines; DELETE FROM purchase_docs; DELETE FROM openings; DELETE FROM parties; DELETE FROM moves; DELETE FROM lots; DELETE FROM products; UPDATE profile SET active=NULL; DELETE FROM years')
   for(const row of s.drafts||[]){
    if(!this.vault?.isEncryptionAvailable()||!s.years.some(y=>row.scope.startsWith(y+'/')))throw Error('Draft unavailable')
    const blob=this.vault.encryptString(row.data)
    if(this.vault.decryptString(blob)!==row.data)throw Error('Draft verification failed')
    db.prepare('INSERT INTO entry_drafts VALUES(?,?,?)').run(row.scope,row.request,blob)
   }
   for(const y of s.years)db.prepare('INSERT INTO years VALUES(?)').run(y)
   db.prepare('UPDATE profile SET identity=?,address=?,gstin=?,phone=?,active=?').run(s.identity,s.business.address,s.business.gstin,s.business.phone,s.active)
   stage(db,s.staging)
   if(s.inventory)importStock(db,s.inventory,new Set([...(s.sales||[]).filter(x=>x.draft.allowShortage).flatMap(x=>x.details.map(l=>l.movement)),...(s.carries||[]).flatMap(c=>c.lots.map(l=>l.movement))]))
   if(s.numbering){
    if(billingRows(db).length)db.exec('DELETE FROM billing_start')
    for(const row of s.numbering)saveBases(db,row.period,row.bases)
   }
   writeDetails(db,s.legacyProfile)
   if(s.book)restoreBook(db,s.book)
   db.exec('DELETE FROM business_secret')
   if(s.customerIds?.length||s.bankAccount){
    const root=fresh?derive(newPassword!,s.identity):this.key
    try{if(s.bankAccount)this.saveBank(s.bankAccount,root);for(const row of s.customerIds||[])this.storeId(row.party,row.value,root)}
    finally{if(fresh)root?.fill(0)}
   }
   if(s.purchases)restorePurchases(db,s.purchases)
   db.exec("DELETE FROM bill_copies")
   for(const c of s.copies||[])writeCopy(db,c)
   if(s.sales)restoreSales(db,s.sales)
   if(s.settlements)restoreEvents(db,s.settlements)
   for(const a of s.cash||[])postCash(db,a,true)
   for(const a of s.tax||[])postTax(db,a,true)
   restoreCarries(db,s.carries||[])
   if(s.masters)restoreMasters(db,s.masters)
   integrity(db)
   this.log('Restore','Completed')
   db.prepare('INSERT INTO audit(actor,action) VALUES(?,?)').run(s.owner,'Recovered snapshot '+s.created)
   db.exec('COMMIT')
   return s.owner
  }catch(error){
   try{db.exec('ROLLBACK')}catch{}
   this.log('Restore','Failed')
   throw new Notice('Restore failed. The previous data was retained.',{cause:error})
  }finally{adopt?.key.fill(0)}
 }
}
