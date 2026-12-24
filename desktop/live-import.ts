import {hsnChanges,applyHsn} from './hsn'
import {supplement} from './reconcile'
import {seriesBases} from '../shared/billing'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {originalReader,windowsVault} from './legacy'
import {stock,stockSchema} from './inventory'
import {book,bookSchema} from './parties'
import {masters,masterSchema} from './master'
import {integrity} from './recovery'
import {saveBases,business,profile,writeDetails} from './profile'
const home=join(process.env.APPDATA!,'shopdesk')
const db=new DatabaseSync(join(home,'workspace.sqlite'))
const apply=process.argv.includes('--apply')
const reader=originalReader(join(home,'legacy.sqlite'),String(db.prepare('SELECT identity FROM profile').get()!.identity),windowsVault)
const scale=(s:string)=>{const n=Number(s||0)*1000;if(!Number.isFinite(n)||Math.abs(n-Math.round(n))>0.0001)throw Error('Invalid stock precision');return Math.round(n)}
const date=(s:string)=>{if(!s)return '';const d=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);return Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:''}
const unit=(s:string)=>({kg:'kg',kgs:'kg',gr:'g',grm:'g',gm:'g',g:'g',gms:'g',gram:'g',grams:'g',ml:'ml',mls:'ml',lt:'L',ltr:'L',l:'L',bag:'bag',pack:'pack'} as Record<string,string>)[s.toLowerCase()]||'unit'
const category=(s:string)=>({F:'Fertilizer',S:'Seed',COTT:'Seed',MAZE:'Seed',P:'Pesticide'} as Record<string,string>)[s]||'Other'
const validHsn=(s:string)=>/^([0-9]{4}|[0-9]{6}|[0-9]{8})$/.test(s)?s:''
const now=new Date().toISOString()
try{
 db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000')
 if(apply){
  const backup=join(home,'before-live-'+Date.now()+'.sqlite')
  db.prepare('VACUUM INTO ?').run(backup)
  const copy=new DatabaseSync(backup,{readOnly:true});integrity(copy);copy.close()
  console.log('Verified workspace backup',backup)
 }
 db.exec('BEGIN IMMEDIATE')
 if(db.prepare('PRAGMA user_version').get()!.user_version!==13)throw Error('Unexpected schema')
 const only=process.argv.includes('--business-only')
 const numberingOnly=process.argv.includes('--numbering-only')
 if(!only){
  for(let period=2017;period<=2026;period++){
   const bases=seriesBases(reader.read(period,'SALES1').map(r=>[r.TYPE,r.INVTYPE,r.INVNO].join('/')))
   saveBases(db,period,bases)
   if(period===2026)console.log('Last legacy references',bases)
  }
 }
 if(!numberingOnly){
 const year=Number(db.prepare('SELECT active FROM profile').get()?.active||2026)
 const {shop,extra,...fields}=reader.business(year)
 const {address,gstin,phone}=business.parse(fields)
 const before=profile(db)
 if(before.gstin&&before.gstin!==gstin)throw Error('Existing GSTIN differs. Check the business identity.')
 if(!only&&(before.address||before.phone||before.gstin))throw Error('Existing business details found. Review before importing.')
 db.prepare('UPDATE workspace SET shop=? WHERE id=1').run(shop)
 db.prepare('UPDATE profile SET address=?,gstin=?,phone=? WHERE id=1').run(address,gstin,phone)
 writeDetails(db,extra)
 const after=profile(db)
 if(after.gstin!==gstin||after.address!==address||after.phone!==phone||after.legacyProfile?.year!==year||db.prepare('SELECT shop FROM workspace').get()?.shop!==shop)throw Error('Profile verification failed')
 db.prepare('INSERT INTO audit(actor,action) VALUES(?,?)').run('ShopDesk','Imported business details from legacy SETUP FY '+year)
 console.log('Verified business details',year,gstin.slice(0,2)+'…'+gstin.slice(-3))
 if(!only){
 for(const t of ['parties','products','lots','moves','sales','purchase_docs','master_records','master_details'])if(db.prepare('SELECT 1 FROM '+t).get())throw Error('Existing '+t+' found. Stopped without replacing any data.')
 const putPerson=db.prepare('INSERT INTO parties VALUES(NULL,?,?,?,?,?,?,?,?,NULL)')
 const product=db.prepare('INSERT INTO products VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?)')
 const lot=db.prepare('INSERT INTO lots VALUES(NULL,?,?,?,?)')
 const move=db.prepare('INSERT INTO moves VALUES(NULL,?,?,?,?,?,?,?)')
 const detail=db.prepare('INSERT INTO master_details VALUES(?,?,?)')
 const master=db.prepare('INSERT OR IGNORE INTO master_records VALUES(?,?,?)')
 const codes=new Set<string>(),skus=new Set<string>(),links=new Set<string>()
 function unique(base:string,used:Set<string>,max:number){
  let k=base.slice(0,max),i=1
  while(used.has(k)){const suffix='-'+(++i);k=base.slice(0,max-suffix.length)+suffix}
  used.add(k);return k
 }
 for(let year=2026;year>=2017;year--){
  const read=(t:string)=>reader.read(year,t),suffix=year===2026?'':'-'+year
  db.prepare('INSERT OR IGNORE INTO years VALUES(?)').run(year)
  const tech=new Map<string,Record<string,string>>()
  for(const [table,kind,c,n] of [['TECH','Technical','TECHCODE','TECHNAME'],['PLACE','Place','PLACE_CD','NAME'],['REP','Broker','REPCODE','REPNAME']]){
   for(const r of read(table)){
    const code=r[c].toUpperCase(),name=r[n]
    if(kind==='Technical')tech.set(code,r)
    if(year!==2026||!code||!name||!/^[A-Z0-9][A-Z0-9._/-]{0,31}$/.test(code))continue
    master.run(kind,code,JSON.stringify({kind,code,name,active:true,hsn:validHsn(r.HSNCODE||'')}))
    links.add(kind+':'+code)
   }
  }
  let people=0
  for(const t of ['MASTER','PARTY'])for(const r of read(t)){
   const farmer=t==='PARTY'
   const kind=farmer?'Farmer':r.TYPE.toLowerCase()==='supplier'?'Supplier':r.TYPE.toLowerCase()==='customer'?'Customer':''
   if(!kind)continue
   const raw=farmer?'LGF'+year+'-P'+r.row:r.CODE.toUpperCase()
   const code=unique((/^[A-Z0-9][A-Z0-9._/-]*$/.test(raw)?raw:'ACCOUNT-'+r.row)+(farmer?'':suffix),codes,32)
   const phone=(r.PHONENO||r.MOBILENO||r.PHONE1||'').replace(/\D/g,'')
   const gst=[r.TINNO,r.APGST,r.CST].find(g=>g&&/^\d{2}[A-Z0-9]{13}$/.test(g))||''
   const id=Number(putPerson.run(code,(r.PARNAME||r.DESC||'[Unnamed '+code+']').slice(0,120),kind,/^\d{6,15}$/.test(phone)?phone:'',r.CITY||'',r.MANDAL||'',[r.ADD1,r.ADD2,r.ADD3].filter(Boolean).join(', ').slice(0,300),gst).lastInsertRowid)
   const data:Record<string,string>={father:r.FATHERNAME||'',city:r.CITY||''}
   if(year===2026)for(const [field,col] of [['Place','PLACE_CD'],['Broker','REPCODE']])if(links.has(field+':'+r[col]))data[field]=r[col]
   detail.run('party',id,JSON.stringify({kind:'party',id,period:year,data}))
   people++
  }
  const products=new Map<string,{id:number,stock:number,sum:number,labels:Set<string>}>()
  for(const r of read('ITEM')){
   const raw=r.ITEMCODE.toUpperCase(),sku=unique((raw||'ITEM-'+r.row)+suffix,skus,48)
   const t=tech.get(r.TECHCODE),hsn=validHsn(r.HSNCODE||'')||validHsn(t?.HSNCODE||'')
   const id=Number(product.run(sku,r.DESC||'[Unnamed '+sku+']',category(r.ITEMGROUP),t?.TECHNAME||'','',hsn,unit(r.UOM),'',0,Math.max(0,Math.round(Number(r.ITEMRATE||0)*1000)),0).lastInsertRowid)
   const data:Record<string,string>={packing:r.PACKING||'',lf:r.LFNO||'',group:r.ITEMGROUP||''}
   if(year===2026&&links.has('Technical:'+r.TECHCODE))data.Technical=r.TECHCODE
   if(r.STAXPER&&Number(r.STAXPER)<=100&&Number(r.STAXPER)>=0)data.gst=Number(r.STAXPER).toFixed(2)
   if(r.MRP&&Number(r.MRP)>0)data.mrp=String(Number(r.MRP))
   detail.run('product',id,JSON.stringify({kind:'product',id,period:year,data}))
   products.set(raw,{id,stock:scale(r.STOCK),sum:0,labels:new Set()})
  }
  let batches=0,unallocated=0,positive=0
  const record=(id:number,n:number,reason:string)=>{if(n)move.run(id,year,n>0?'Opening':'Decrease',Math.abs(n),'DBF closing '+reason,now,randomUUID())}
  for(const r of read('BATCH')){
   const p=products.get(r.ITEMCODE.toUpperCase())
   if(!p){console.log('Unlinked batch',year,r.row);continue}
   const number=unique(r.BATCHNO.toUpperCase()||'UNNUMBERED-'+r.row,p.labels,48)
   const made=date(r.MFGDATE1),expiry=date(r.EXPDATE1)
   const bad=!!(made&&expiry&&made>expiry||r.MFGDATE1&&!made||r.EXPDATE1&&!expiry)
   const id=Number(lot.run(p.id,bad?'[CHECK] '+number:number,bad?'':made,expiry).lastInsertRowid)
   if(bad)console.log('Dates held for review',year,r.row)
   const n=scale(r.STOCKQTY)
   record(id,n,'BATCH row '+r.row)
   batches++;p.sum+=n;if(n>0)positive++
  }
  for(const p of products.values())if(p.stock!==p.sum){
   const id=Number(lot.run(p.id,'[UNALLOCATED]','','').lastInsertRowid)
   record(id,p.stock-p.sum,'ITEM less batches · unavailable for sale')
   unallocated++
  }
  console.log({year,people,products:products.size,batches,positive,unallocated})
 }
 supplement(db,reader)
 applyHsn(db,hsnChanges(db,reader))
 const result=[stockSchema.safeParse(stock(db,true)),bookSchema.safeParse(book(db,true)),masterSchema.safeParse(masters(db))]
 for(const r of result)if(!r.success){console.log(r.error.issues.slice(0,4).map(x=>[x.code,x.path]));throw Error('Validation failed')}
 integrity(db)
 db.prepare('INSERT INTO audit(actor,action) VALUES(?,?)').run('ShopDesk','Imported year-specific original masters and signed closing stock, FY 2017–2026')
 }
 }
 integrity(db)
 db.exec(apply?'COMMIT':'ROLLBACK')
 console.log(apply?'Imported':'Validated dry run')
}finally{if(db.isTransaction)db.exec('ROLLBACK');reader.close();db.close()}
