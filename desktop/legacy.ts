import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {createHash,createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto'
import {join,relative} from 'node:path'
import {existsSync,lstatSync,readFileSync,readdirSync,renameSync} from 'node:fs'
import {inspectTable} from './sourceFiles'
import {z} from 'zod'

export type Vault={encryptString:(s:string)=>Buffer,decryptString:(b:Buffer)=>string}
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const privateTables=['TRST','FOXUSER','SETUP']
const restricted=/PASS|AADHA|ADHAR|PANNO|BANKAC|DECOD|MODPASS|^EXTRA[0-9]+$/i
function columns(b:Buffer){
 const cols:{name:string,start:number,end:number}[]=[]
 let p=1,i=32
 const h=b.readUInt16LE(8)
 for(;i<h&&b[i]!==13;i+=32){
  if(i+32>h)throw Error('Incomplete column')
  const name=b.toString('latin1',i,i+11).split('\0')[0].trim().toUpperCase(),end=p+b[i+16]
  if(!restricted.test(name))cols.push({name,start:p,end})
  p=end
 }
 if(p!==b.readUInt16LE(10)||i>=h)throw Error('Invalid column widths')
 return cols
}
function decode(db:DatabaseSync,key:Buffer,scope:string,folder:string,table:string){
 const row=db.prepare('SELECT payload,digest FROM legacy WHERE folder=? AND name=?').get(folder,table)
 if(!row)throw Error('Unknown table')
 const data=Buffer.from(row.payload as Uint8Array)
 const c=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
 c.setAAD(Buffer.from(JSON.stringify([scope,folder,table])))
 c.setAuthTag(data.subarray(12,28))
 const b=Buffer.concat([c.update(data.subarray(28)),c.final()])
 if(hash(b)!==row.digest)throw Error('Digest mismatch')
 return b
}
function unlock(db:DatabaseSync,scope:string,vault:Vault){
 const r=db.prepare('SELECT wrapped FROM archive WHERE workspace=?').get(scope)
 if(!r)throw Error('Wrong workspace')
 return Buffer.from(vault.decryptString(Buffer.from(r.wrapped as Uint8Array)),'base64')
}
function list(root:string){
 const files:string[]=[]
 for(const folder of ['',...readdirSync(root).filter(s=>/^LGF[0-9]{4}$/i.test(s))]){
  const dir=join(root,folder)
  if(lstatSync(dir).isSymbolicLink())throw Error('Unexpected folder link')
  for(const f of readdirSync(dir).filter(n=>/^[a-z0-9_-]+\.dbf$/i.test(n))){
   const path=join(dir,f),s=lstatSync(path)
   if(!s.isFile()||s.isSymbolicLink()||s.size>64*1024*1024)throw Error('Invalid table')
   files.push(path)
  }
 }
 return files.sort()
}
export function importLegacy(root:string,target:string,scope:string,vault:Vault){
 const files=list(root)
 if(!files.length)throw Error('No source tables')
 const tmp=target+'.'+randomUUID()+'.partial'
 const existing=existsSync(target)
 const db=new DatabaseSync(existing?target:tmp,{readOnly:existing})
 try{
  if(!existing){
   db.exec('BEGIN IMMEDIATE;CREATE TABLE archive(workspace TEXT PRIMARY KEY,wrapped BLOB,created TEXT);CREATE TABLE legacy(folder TEXT,name TEXT,original TEXT,records INTEGER,deleted INTEGER,digest TEXT,payload BLOB,PRIMARY KEY(folder,name))')
   const key=randomBytes(32)
   db.prepare('INSERT INTO archive VALUES(?,?,?)').run(scope,vault.encryptString(key.toString('base64')),new Date().toISOString())
   const put=db.prepare('INSERT INTO legacy VALUES(?,?,?,?,?,?,?)')
   for(const file of files){
    const original=relative(root,file),folder=original===file.split(/[\\/]/).pop()?'Root':original.slice(0,7).toUpperCase()
    const table=file.split(/[\\/]/).pop()!.slice(0,-4).toUpperCase(),b=readFileSync(file)
    const m=inspectTable(table+'.DBF',b)
    if(!privateTables.includes(table))columns(b)
    const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
    c.setAAD(Buffer.from(JSON.stringify([scope,folder,table])))
    const encrypted=Buffer.concat([c.update(b),c.final()])
    put.run(folder,table,original,m.records,m.deleted,m.digest,Buffer.concat([iv,c.getAuthTag(),encrypted]))
   }
   db.exec('COMMIT')
  }
  if(db.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok')throw Error('Archive integrity failure')
  const key=unlock(db,scope,vault)
  const rows=db.prepare('SELECT folder,name,original,records,deleted FROM legacy ORDER BY original').all()
  const originals=new Set(files.map(f=>relative(root,f)))
  if(rows.length!==files.length)throw Error('Table count changed')
  let records=0,deleted=0,bytes=0
  for(const row of rows){
   const original=String(row.original)
   if(!originals.delete(original))throw Error('Source set changed')
   const b=decode(db,key,scope,String(row.folder),String(row.name))
   if(!b.equals(readFileSync(join(root,original))))throw Error('Source differs. Existing import preserved.')
   const m=inspectTable(original,b)
   if(m.records!==row.records||m.deleted!==row.deleted)throw Error('Row mismatch')
   records+=m.records;deleted+=m.deleted;bytes+=b.length
  }
  const summary={existing,files:rows.length,records,deleted,bytes}
  db.close()
  if(!existing){
   if(existsSync(target))throw Error('Import already exists')
   renameSync(tmp,target)
  }
  return summary
 }finally{if(db.isOpen)db.close()}
}
const query=z.strictObject({folder:z.string().regex(/^(LGF[0-9]{4}|Root)$/),table:z.string().regex(/^[A-Z0-9_-]{1,48}$/),search:z.string().max(120),page:z.number().int().min(0).max(100000),mode:z.enum(['Active','Deleted','All'])})
export function archivePage(file:string,scope:string,vault:Vault,input:unknown){
 const q=query.parse(input)
 const db=new DatabaseSync(file,{readOnly:true})
 try{
  const key=unlock(db,scope,vault)
  const tables=db.prepare('SELECT folder,name,records,deleted FROM legacy ORDER BY folder DESC,name').all() as {folder:string,name:string,records:number,deleted:number}[]
  const selected=tables.find(t=>t.folder===q.folder&&t.name===q.table)
  if(!selected||privateTables.includes(q.table))return {tables,fields:[] as string[],rows:[] as string[][],matches:0}
  const b=decode(db,key,scope,q.folder,q.table),cols=columns(b)
  const h=b.readUInt16LE(8),w=b.readUInt16LE(10),needle=q.search.trim().toUpperCase()
  const rows:string[][]=[]
  let matches=0
  for(let n=0;n<selected.records;n++){
   const p=h+n*w,deleted=b[p]===42
   if(q.mode!=='All'&&deleted!==(q.mode==='Deleted'))continue
   if(!needle&&(matches<q.page*40||rows.length>=40)){matches++;continue}
   const values=cols.map(c=>b.toString('latin1',p+c.start,p+c.end).trim())
   if(needle&&!values.some(x=>x.toUpperCase().includes(needle))&&String(n+1)!==needle)continue
   if(matches++>=q.page*40&&rows.length<40)rows.push([String(n+1),deleted?'Deleted':'Active',...values])
  }
  return {tables,fields:['Row','Marker',...cols.map(x=>x.name)],rows,matches}
 }finally{db.close()}
}
export type ArchivePage=ReturnType<typeof archivePage>
function protect(data:Buffer,method:'Protect'|'Unprotect'){
 const script="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$bytes=[Convert]::FromBase64String([Console]::ReadLine());[Console]::Write([Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::"+method+"($bytes,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser)))"
 const result=execFileSync(join(process.env.SystemRoot!,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:15000,encoding:'utf8',input:data.toString('base64')+'\n'})
 return Buffer.from(result.trim(),'base64')
}
export const windowsVault:Vault={
 encryptString:s=>protect(Buffer.from(s),'Protect'),
 decryptString:b=>protect(b,'Unprotect').toString()
}
export function originalReader(path:string,scope:string,vault:Vault){
 const db=new DatabaseSync(path,{readOnly:true})
 const key=unlock(db,scope,vault)
 return {close:()=>db.close(),business:(year:number)=>{
  const folder='LGF'+String(year).slice(-2)+String(year+1).slice(-2)
  const b=decode(db,key,scope,folder,'SETUP')
  try{
   const h=b.readUInt16LE(8)
   if(b.readUInt32LE(4)!==1||b[h]!==32)throw Error('Expected a single active setup record')
   const fields=columns(b)
   function get(name:string){
    const c=fields.find(x=>x.name===name)
    return c?b.toString('latin1',h+c.start,h+c.end).trim():''
   }
   if(get('FIN_STRT')!==year+'0401'||get('FIN_END')!==(year+1)+'0331')throw Error('Unexpected setup dates')
   const gstin=get('TINNO')
   if(!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]{3}$/.test(gstin)||gstin!==get('APGSTNO'))throw Error('Check legacy GSTIN fields')
   const shop=get('COMP_NAME'),address=['ADD1','ADD2','ADD3','CITY','PIN'].map(get).filter(Boolean).join(' ')
   const phone=get('PHONE1OFF').replace(/,+$/,'')
   if(!shop||shop.length>80||!address||!phone)throw Error('Incomplete legacy details')
   const extra={year,alternate:get('PHONE1RES'),fertilizer:get('AGLRNO'),wholesale:get('AGLWNO'),pesticide:get('PESTLCNO'),seed:get('SEEDLCNO'),cotton:get('CSEEDLCNO'),bank:get('NAME'),branch:get('TITLE'),accountTail:get('BANKNAME').slice(-4),ifsc:get('BRANCH')}
   return {shop,address,phone,gstin,extra}
  }finally{b.fill(0)}
 },read:(year:number,table:string)=>{
  const folder='LGF'+String(year).slice(-2)+String(year+1).slice(-2)
  if(privateTables.includes(table))throw Error('Restricted table')
  const b=decode(db,key,scope,folder,table),cols=columns(b),rows:Record<string,string>[]=[]
  const h=b.readUInt16LE(8),w=b.readUInt16LE(10)
  for(let i=0;i<b.readUInt32LE(4);i++){
   const p=h+i*w
   if(b[p]!==32)continue
   const row:Record<string,string>={row:String(i+1)}
   for(const c of cols)row[c.name]=b.toString('latin1',p+c.start,p+c.end).trim()
   rows.push(row)
  }
  return rows
 }}
}
export type OriginalDoc={accountCode?:string,id:string,date:string,ref:string,party:string,status:string,type:string,methods:string[],amount:bigint,net:null,note:string,details:{sku?:string,made?:string,expiry?:string,item:string,qty:string,source:string,amount:bigint}[]}
export function originalDocs(reader:ReturnType<typeof originalReader>,year:number){
 const read=(name:string)=>reader.read(year,name)
 const people=new Map(read('MASTER').map(r=>[r.CODE,r.DESC]))
 const suffix=year===2026?'':'-'+year
 const farmers=read('PARTY')
 const phones=new Map(farmers.map(r=>[r.PHONENO,r.PARNAME]))
 const farmerCodes=new Map<string,string>()
 for(const r of farmers)if(r.PHONENO)farmerCodes.set(r.PHONENO,farmerCodes.has(r.PHONENO)?'':'LGF'+year+'-P'+r.row)
 const items=new Map(read('ITEM').map(r=>[r.ITEMCODE,r.DESC]))
 type R=Record<string,string>
 const key=(r:R)=>JSON.stringify([r.TYPE,r.INVTYPE,r.INVNO,r.INVDATE])
 const lines=new Map<string,R[]>()
 for(const r of read('SALES2')){
  const k=key(r);if(!lines.has(k))lines.set(k,[])
  lines.get(k)!.push(r)
 }
 const paise=(v:string)=>BigInt(Math.round(Number(v||0)*100)||0)
 const types=new Map(Object.entries({SV:'Sale',SR:'Sales return',PV:'Purchase bill',DR:'Goods receipt',RP:'Purchase return'}))
 const date=(raw:string)=>{
  if(!raw)return ''
  const iso=raw.slice(0,4)+'-'+raw.slice(4,6)+'-'+raw.slice(6)
  return Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso?iso:''
 }
 const docs:OriginalDoc[]=[]
 for(const r of read('SALES1')){
  if(!types.has(r.TYPE))continue
  const a=r.INVDATE
  const party=(r.PHONENO&&phones.get(r.PHONENO))||people.get(r.CUSCODE)||r.CUSCODE||'Walk-in'
  const accountCode=r.TYPE==='SV'&&r.PHONENO&&phones.has(r.PHONENO)?farmerCodes.get(r.PHONENO):
   r.CUSCODE&&people.has(r.CUSCODE)?r.CUSCODE.toUpperCase()+suffix:undefined
  docs.push({accountCode,id:'original-'+r.row,type:r.TYPE,ref:[r.TYPE,r.INVTYPE,r.INVNO].join('/'),party,date:a.slice(0,4)+'-'+a.slice(4,6)+'-'+a.slice(6),status:'Imported '+types.get(r.TYPE),methods:r.MODE?[r.MODE]:[],amount:paise(r.BILLAMT||r.TOTAL),net:null,note:'Original document · Row '+r.row+' · Read-only',details:(lines.get(key(r))||[]).map(l=>({sku:l.ITEMCODE?l.ITEMCODE.toUpperCase()+suffix:undefined,made:date(l.MFGDATE1),expiry:date(l.EXPDATE1),item:[l.ITEMCODE,items.get(l.ITEMCODE),l.BATCHNO].filter(Boolean).join(' / '),qty:l.QTY,source:l.ITEMRATE||'—',amount:paise(l.NETAMT||l.AMOUNT)}))})
 }
 return docs
}
