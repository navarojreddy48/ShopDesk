import {collectionPlan} from '../shared/collection'
import type {View} from '../shared/types'
import {writeEvent} from './settlement'
import {postCash,cashEntries} from './cash'
import {partyChange} from '../shared/cash'
import {lastNumber} from './settings'
import {profile} from './profile'
import {validGST} from '../shared/invoiceChecks'
import {showDate} from '../shared/dates'
import {printedBatch,noBatch} from '../shared/stockFlow'
import {phoneKey} from '../shared/customer'
import {inYear} from './yearFilter'
import {writeBook} from './parties'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {supplyIssue,calculate,seriesFor,type Invoice,type Draft} from '../shared/sales'
import {Notice,writeStock} from './inventory'
import {lateReturns} from './settlement'
import {licenceFor,officialSaleIssue} from '../shared/official'
import {isDeepStrictEqual} from 'node:util'
const id=z.number().int().positive()
const decimal=z.string().max(14)
const draft=z.strictObject({hamali:decimal.optional(),freight:decimal.optional(),otherCharges:decimal.optional(),allowShortage:z.boolean().optional(),period:id,date:z.iso.date(),series:z.string().regex(/^[FPSO][RW]$/),party:id.nullable(),tax:z.enum(['None','Local','Interstate']),inclusive:z.boolean(),place:z.string().trim().max(80),round:z.boolean(),discount:decimal,cash:decimal,upi:decimal,card:decimal,request:z.string().uuid(),lines:z.array(z.strictObject({lot:id,quantity:decimal,rate:decimal,discount:decimal,gst:decimal})).min(1).max(100)})
const text=z.string().max(600)
const n=z.number().int()
const result=z.strictObject({lines:z.array(z.strictObject({gross:n,cut:n,share:n,base:n,cg:n,sg:n,ig:n,total:n})),gross:n,discount:n,base:n,cg:n,sg:n,ig:n,before:n,rounding:n,total:n,cash:n,upi:n,card:n,due:n})
export const salesSchema=z.array(z.strictObject({rule:z.literal(2).optional(),official:z.literal(true).optional(),licence:z.string().max(120).optional(),versions:z.array(z.string()).optional(),number:text,seq:id,draft,shop:text,address:text,gstin:text,customer:text,customerAddress:text,customerGST:text,details:z.array(z.strictObject({costRate:z.string().regex(/^\d{1,12}(\.\d{1,6})?$/).optional(),sku:text,name:text,brand:text.optional(),batch:text,made:text.optional(),expiry:text,unit:text,hsn:text,movement:id})),result}))
export function migrateSales(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{db.exec(`
 CREATE TABLE sales(number TEXT PRIMARY KEY,period INTEGER NOT NULL REFERENCES years(start),series TEXT NOT NULL,seq INTEGER NOT NULL,party INTEGER REFERENCES parties(id),request TEXT UNIQUE NOT NULL,due INTEGER NOT NULL CHECK(due>=0),snapshot TEXT NOT NULL,UNIQUE(period,series,seq)) STRICT;
 CREATE TABLE sale_moves(number TEXT NOT NULL REFERENCES sales(number),movement INTEGER PRIMARY KEY REFERENCES moves(id)) STRICT;
 CREATE INDEX sales_party ON sales(period,party);
 PRAGMA user_version=7; COMMIT;`)}catch(e){db.exec('ROLLBACK');throw e}
}
export function sales(db:DatabaseSync,all=false,year?:number):Invoice[]{
 const query=db.prepare('SELECT snapshot FROM sales '+(year?'WHERE period=?':all?'':'WHERE period=(SELECT active FROM profile)')+' ORDER BY rowid DESC')
 return (year?query.all(year):query.all()).map(r=>JSON.parse(String(r.snapshot)))
}
const serial=(d:Draft,seq:number)=>d.series+'/'+d.period+'/'+String(seq).padStart(6,'0')
function insert(db:DatabaseSync,s:Invoice){
 const d=s.draft
 if(s.number!==serial(d,s.seq)||s.number.length>16||s.details.length!==d.lines.length||!isDeepStrictEqual(s.result,calculate(d,s.rule??1)))throw new Notice('Invalid invoice snapshot.')
 db.prepare('INSERT INTO sales VALUES(?,?,?,?,?,?,?,?)').run(s.number,d.period,d.series,s.seq,d.party,d.request,s.result.due,JSON.stringify(s))
 s.details.forEach((detail,i)=>{
  const l=d.lines[i]
  const [a,b='']=l.quantity.split('.')
  if(!db.prepare("SELECT 1 FROM moves WHERE id=? AND kind='Decrease' AND lot=? AND period=? AND quantity=? AND reason=?").get(detail.movement,l.lot,d.period,Number(a+b.padEnd(3,'0')),'Sale '+s.number))throw new Notice('Invoice stock link failed.')
  db.prepare('INSERT INTO sale_moves VALUES(?,?)').run(s.number,detail.movement)
 })
}
export function restoreSales(db:DatabaseSync,rows:Invoice[]){for(const s of [...rows].reverse())insert(db,s)}
const entry=draft.extend({
 collection:z.strictObject({amount:z.number().int().positive().max(999999999999),method:z.enum(['Cash','UPI','Card','Bank']),
  parts:z.array(z.strictObject({invoice:z.string(),revision:z.number().int(),value:z.number().int().positive()}))}).optional(),
 lines:z.array(draft.shape.lines.element.extend({lot:z.number().int().refine(n=>n!==0)})).min(1).max(100),
 revision:z.number().int().nonnegative().optional(),
 invoiceHsn:z.record(z.string(),z.string().regex(/^[0-9]{4}([0-9]{2}){0,2}$/)).optional(),
 newCustomer:z.strictObject({name:z.string().trim().min(1).max(120),phone:z.union([z.literal(""),z.string().max(24).transform(phoneKey).refine(Boolean)]).default(""),village:z.string().trim().max(100)}).optional(),
 missingVillage:z.string().trim().max(100).optional()
})
export function postSale(db:DatabaseSync,input:unknown,view:()=>View,now=new Date(),official=false){
 const {collection,revision,invoiceHsn,newCustomer,missingVillage,...d}=entry.parse(input)
 for(const line of d.lines)if(line.lot<0){
  if(!d.allowShortage)throw new Notice('Enable sale before receipt first.')
  const product=-line.lot
  const find=db.prepare('SELECT id FROM lots WHERE product=? AND number=?')
  if(!find.get(product,noBatch))writeStock(db,'lot',{product,number:noBatch,made:'',expiry:''})
  line.lot=Number(find.get(product,noBatch)!.id)
 }
 if(newCustomer&&d.party)throw new Notice('Choose an existing customer or a new customer.')
 const code='C'+(revision===undefined?d.request:randomUUID()).replaceAll('-','').slice(0,24).toUpperCase()
 const prior=db.prepare('SELECT snapshot FROM sales WHERE request=?').get(d.request)
 let previous:Invoice|undefined
 if(revision!==undefined){
  if(!prior||!d.series.endsWith('R'))throw new Notice('Retail bill unavailable.')
  const old:Invoice=JSON.parse(String(prior.snapshot))
  if(old.draft.period!==d.period||old.draft.series!==d.series||(old.versions?.length||0)!==revision)throw new Notice('Bill changed. Reopen the bill.')
  if(old.official)throw new Notice('This official bill has been issued and cannot be changed. Cancel it or add a return, then make a new bill.')
  if(db.prepare('SELECT 1 FROM sale_events WHERE invoice=?').get(old.number))throw new Notice('This bill has linked payments, returns or a cancellation.')
  previous=old
  db.prepare('DELETE FROM sale_moves WHERE number=?').run(old.number)
  db.prepare('DELETE FROM sales WHERE number=?').run(old.number)
  for(const detail of old.details)db.prepare('DELETE FROM moves WHERE id=?').run(detail.movement)
 }else if(prior){
  if(newCustomer){
   const person=db.prepare('SELECT id,name,phone,village FROM parties WHERE code=?').get(code)
   if(!person||person.name!==newCustomer.name||person.phone!==newCustomer.phone||person.village!==newCustomer.village)throw new Notice('This sale request has already been used.')
   d.party=Number(person.id)
  }
  if(isDeepStrictEqual(JSON.parse(String(prior.snapshot)).draft,d))return ''
  throw new Notice('This sale request has already been used.')
 }
 if(d.tax==='None'||!d.inclusive)throw new Notice('Use GST-inclusive rates and choose local or interstate GST.')
 const p=db.prepare('SELECT * FROM profile').get()!,w=db.prepare('SELECT shop FROM workspace').get()!
 if(p.active!==d.period||d.date<d.period+'-04-01'||d.date>(d.period+1)+'-03-31')throw new Notice('Check the invoice date and active financial year.')
 if(newCustomer){
  const candidates=db.prepare("SELECT p.phone FROM parties p LEFT JOIN master_details m ON m.kind='party' AND m.id=p.id WHERE "+inYear).all(d.period,d.period,d.period,d.period)
  if(newCustomer.phone&&candidates.some(row=>phoneKey(String(row.phone))===newCustomer.phone))throw new Notice('This phone is already registered. Select the matching account or update its type in Customers or Suppliers.')
  writeBook(db,'party',{...newCustomer,code,kind:'Customer',address:'',mandal:'',credit:'',gstin:''})
  d.party=Number(db.prepare('SELECT last_insert_rowid() id').get()!.id)
 }
 if(missingVillage!==undefined&&d.party)db.prepare("UPDATE parties SET village=? WHERE id=?").run(missingVillage,d.party)
 const buyer=d.party?db.prepare("SELECT * FROM parties WHERE id=? AND kind<>'Supplier'").get(d.party):undefined
 if(d.party&&!buyer)throw new Notice('Select a customer or farmer.')
 let result:ReturnType<typeof calculate>
 try{result=calculate(d)}catch(e){throw new Notice((e as Error).message)}
 if(result.due<0)throw new Notice('Received payments exceed the invoice total.')
 if(result.due&&!buyer)throw new Notice('Credit requires a named customer.')
 if(collection){
  if(!buyer||!d.party||previous||newCustomer)throw new Notice('Collect against an existing customer on a new sale.')
  const {amount,method,parts}=collection
  const plan=collectionPlan(view(),d.party,d.date,amount)
  if(amount>plan.limit||!isDeepStrictEqual(parts,plan.parts))throw new Notice('Previous balance changed. Review the collection again.')
  const note='Sales entry '+d.request+' / '+method
  for(const part of parts){
   if(part.invoice)writeEvent(db,{invoice:part.invoice,request:randomUUID(),revision:part.revision,kind:'Collect',date:d.date,note,method,amount:(part.value/100).toFixed(2),quantities:[]})
   else postCash(db,{request:randomUUID(),customer:d.party,period:d.period,date:d.date,kind:'Other receipt',account:method==='Cash'?'Cash':'Bank',amount:part.value,note:'Opening balance / '+note,payment:null},false,true)
  }
 }
 if(result.due&&buyer&&buyer.credit!==null){
  const opening=db.prepare('SELECT side,amount FROM openings WHERE party=? AND period=? ORDER BY revision DESC LIMIT 1').get(buyer.id,d.period)
  const owed=db.prepare('SELECT due FROM sales WHERE party=? AND period=?').all(buyer.id,d.period).reduce((a,r)=>a+BigInt(Number(r.due)),0n)
  const start=opening?BigInt(Number(opening.amount))*(opening.side==='Debit'?1n:-1n):0n
  const openingPaid=cashEntries(db).reduce((n,c)=>c.customer===d.party?n-partyChange(c)!.change:n,0n)
  const credited=lateReturns(db,d.period),mine=new Set(credited.sales.filter(x=>x.sale.draft.party===d.party).map(x=>x.sale.number))
  const lateCredit=credited.entries.reduce((n,e)=>mine.has(e.input.invoice)?n+BigInt(e.value)*(e.input.kind==='Refund'?-1n:1n):n,0n)
  if(owed+start-openingPaid-lateCredit+BigInt(result.due)>BigInt(Number(buyer.credit)))throw new Notice('Credit limit exceeded. Record more payment or review the customer limit.')
 }
 {
  if(!p.gstin||!p.address||!/^\d{2} .+/.test(d.place))throw new Notice('Enter shop GSTIN and address in Business, and supply state as code and name.')
  const issue=supplyIssue(String(p.gstin),d.tax,d.place)
  if(issue)throw new Notice(issue)
 }
 if(new Set(d.lines.map(l=>l.lot)).size!==d.lines.length)throw new Notice('Combine repeated batches into one line.')
 const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
 if(official&&!validGST(String(p.gstin)))throw new Notice('Check the business GSTIN before official billing.')
 if(official&&buyer?.gstin&&!String(buyer.address).trim())throw new Notice('Add the full address of '+buyer.name+' in Customers. Official bills to a GSTIN holder need it.')
 if(official&&result.total>=5000000&&!(buyer&&(buyer.address||buyer.village)))throw new Notice('Official bills of ₹50,000 or more need the customer’s name and address.')
 const licence=licenceFor(d.series,profile(db).legacyProfile)
 if(official&&!previous){
  const problem=officialSaleIssue({series:d.series,licence,buyer:buyer?{name:String(buyer.name),place:[buyer.address,buyer.village,buyer.mandal].join(' '),gstin:String(buyer.gstin)}:undefined,rates:d.lines.map(l=>l.gst)})
  if(problem)throw new Notice(problem)
 }
 const seq=previous?.seq??lastNumber(db,d.period+'/'+d.series)+1
 const number=serial(d,seq)
 const prices=new Map<number,number>()
 const wholesale=d.series.endsWith('W')
 const details=d.lines.map(l=>{
  const row=db.prepare('SELECT p.*,l.number,l.expiry,l.made FROM lots l JOIN products p ON p.id=l.product WHERE l.id=?').get(l.lot)
  if(row&&/^\[(UNALLOCATED|CHECK)\]/.test(String(row.number)))throw new Notice('Review this balance before selling.')
  if(!row||seriesFor(String(row.category))!==d.series[0])throw new Notice('All products must match the invoice category.')
  // Expired today means it cannot leave the shop today, even on a backdated bill. Corrections keep lines already sold.
  if(row.expiry&&String(row.expiry)<today&&!previous?.draft.lines.some(x=>x.lot===l.lot))throw new Notice(row.name+' batch '+printedBatch(String(row.number))+' expired on '+showDate(String(row.expiry))+'. Expired stock cannot be sold.')
  if(row.expiry&&String(row.expiry)<d.date||row.made&&String(row.made)>d.date)throw new Notice('Batch outside its usable dates.')
  const saved=db.prepare("SELECT json_extract(snapshot,'$.data.gst') AS gst FROM master_details WHERE kind='product' AND id=?").get(row.id)?.gst
  if(!saved||Number(saved)!==Number(l.gst))throw new Notice('GST must match the current product rate. Check Products and select the item again.')
  const [whole,fraction='']=l.rate.split('.')
  const price=Number(whole+fraction.padEnd(3,'0'))
  const priorLine=previous?.draft.lines.find(x=>x.lot===l.lot)
  if(!priorLine||Number(priorLine.rate)!==Number(l.rate))prices.set(Number(row.id),price)
  const hsn=row.hsn||invoiceHsn?.[String(row.id)]
  if(!hsn)throw new Notice('Add HSN to each taxable product first.')
  if(official&&!/^[0-9]{4}([0-9]{2}){0,2}$/.test(String(hsn)))throw new Notice('Check the HSN of '+row.name+'. Official bills need 4, 6 or 8 digits.')
  const total=db.prepare("SELECT coalesce(sum(CASE WHEN m.kind='Decrease' THEN -m.quantity ELSE m.quantity END),0) AS qty FROM moves m JOIN lots l ON l.id=m.lot WHERE l.product=? AND m.period=?").get(row.id,d.period)!
  if(!d.allowShortage&&Math.round(Number(l.quantity)*1000)>Number(total.qty))throw new Notice('Quantity exceeds the product balance across batches. Check imported differences.')
  const request=randomUUID()
  writeStock(db,'move',{period:d.period,lot:l.lot,quantity:l.quantity,kind:'Decrease',request,reason:'Sale '+number},d.allowShortage)
  const original=previous?.draft.lines.findIndex(x=>x.lot===l.lot)??-1
  const exact=db.prepare("SELECT json_extract(snapshot,'$.exactBuy') AS rate FROM master_details WHERE kind='product' AND id=?").get(row.id)?.rate
  const costRate=original>=0?previous!.details[original].costRate:String(exact??Number(row.buy)/1000)
  return {costRate,sku:String(row.sku),name:String(row.name),...(d.series[0]==='F'&&row.manufacturer?{brand:String(row.manufacturer)}:{}),batch:printedBatch(String(row.number)),made:String(row.made),expiry:String(row.expiry),unit:String(row.unit),hsn:String(hsn),movement:Number(db.prepare('SELECT id FROM moves WHERE request=?').get(request)!.id)}
 })
 // Compare sale dates first and the original series sequence for same-day edits.
 const newer=db.prepare(`SELECT 1 FROM lots b JOIN moves m ON m.lot=b.id
  JOIN sale_moves link ON link.movement=m.id JOIN sales s ON s.number=link.number
  WHERE b.product=? AND m.period>=? AND s.series=?
  AND (m.period>? OR json_extract(s.snapshot,'$.draft.date')>?
       OR (json_extract(s.snapshot,'$.draft.date')=? AND s.seq>?)) LIMIT 1`)
 for(const [product,price] of prices){
  if(newer.get(product,d.period,d.series,d.period,d.date,d.date,seq))continue
  if(wholesale){
   const row=db.prepare("SELECT snapshot FROM master_details WHERE kind='product' AND id=?").get(product)!
   const saved=JSON.parse(String(row.snapshot))
   const current=saved.data.wholesale||Number(db.prepare('SELECT sell FROM products WHERE id=?').get(product)!.sell)/1000
   if(Number(current)!==price/1000)db.prepare("UPDATE master_details SET snapshot=json_set(snapshot,'$.data.wholesale',?) WHERE kind='product' AND id=?").run(String(price/1000),product)
  }else db.prepare('UPDATE products SET sell=? WHERE id=? AND sell<>?').run(price,product,price)
 }
 const versions=previous?[...(previous.versions||[]),JSON.stringify({...previous,versions:undefined})]:undefined
 insert(db,{versions,rule:2,...((previous?previous.official:official)?{official:true}:{}),...(licence?{licence}:{}),number,seq,draft:d,shop:String(w.shop),address:String(p.address),gstin:String(p.gstin),customer:String(buyer?.name??'Walk-in'),customerAddress:buyer?[buyer.address,buyer.village,buyer.mandal].filter(Boolean).join(', '):'',customerGST:String(buyer?.gstin||''),details,result})
 return (previous?'Updated sale ':'Posted sale ')+number+(collection?' · Collected '+(collection.amount/100).toFixed(2)+' via '+collection.method:'')
}
