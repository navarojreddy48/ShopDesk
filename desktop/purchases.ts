import {rememberBuy} from './master'
import {inYear} from './yearFilter'
import {priceBill,purchaseAmount} from '../shared/billCharges'
import {noBatch} from '../shared/stockFlow'
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomUUID} from 'node:crypto'
import type {PriorSource} from '../shared/types'
import {yearName} from '../shared/yearOpening'
import {z} from 'zod'
import {Notice,writeStock} from './inventory'
const id=z.number().int().positive()
const ref=z.string().trim().min(1).max(60).toUpperCase()
const amountText=z.string().max(13)
const paidAmount=z.number().int().nonnegative().max(99999999999999)
const sellingRate=z.union([z.literal(''),z.string().regex(/^\d{1,9}(\.\d{1,3})?$/).refine(x=>Number(x)>0)])
const charges=z.strictObject({sellingRates:z.array(sellingRate).max(100).optional(),rates:z.array(z.string().max(20)).max(100).optional(),payment:z.strictObject({cash:paidAmount,upi:paidAmount,card:paidAmount,credit:paidAmount}).optional(),hamali:amountText,freight:amountText,otherCharges:amountText,discount:amountText,round:z.boolean(),amounts:z.array(amountText).max(100),discounts:z.array(amountText).max(100)})
const doc=z.strictObject({adjustments:charges.optional(),id,period:id,party:id,kind:z.enum(['Receipt','Bill','Return','Payment']),ref,date:z.iso.date(),request:z.string().uuid(),fingerprint:z.string().regex(/^[a-f0-9]{64}$/),note:z.string().trim().max(160)})
const integer=z.number().int().min(0).max(999999999999)
const line=z.strictObject({id,document:id,lot:id.nullable(),source:id.nullable(),movement:id.nullable(),quantity:integer,amount:integer})
export const purchaseSchema=z.strictObject({docs:z.array(doc),lines:z.array(line)})
export type Purchases=z.infer<typeof purchaseSchema>
export function migratePurchases(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{db.exec(`
 CREATE TABLE purchase_docs(id INTEGER PRIMARY KEY,period INTEGER NOT NULL REFERENCES years(start),party INTEGER NOT NULL REFERENCES parties(id),
 kind TEXT NOT NULL CHECK(kind IN ('Receipt','Bill','Return','Payment')),ref TEXT NOT NULL,date TEXT NOT NULL,request TEXT UNIQUE NOT NULL,
 fingerprint TEXT NOT NULL,note TEXT NOT NULL,UNIQUE(period,party,kind,ref)) STRICT;
 CREATE TABLE purchase_lines(id INTEGER PRIMARY KEY,document INTEGER NOT NULL REFERENCES purchase_docs(id),
 lot INTEGER REFERENCES lots(id),source INTEGER REFERENCES purchase_lines(id),movement INTEGER UNIQUE REFERENCES moves(id),
 quantity INTEGER NOT NULL CHECK(quantity>=0),amount INTEGER NOT NULL CHECK(amount>=0),UNIQUE(document,source)) STRICT;
 CREATE INDEX purchase_sources ON purchase_lines(source);
 CREATE INDEX purchase_doc_lines ON purchase_lines(document);
 PRAGMA user_version=6; COMMIT;`)}catch(e){db.exec('ROLLBACK');throw e}
}
export function purchases(db:DatabaseSync,all=false):Purchases{
 const filter=all?'':' WHERE period=(SELECT active FROM profile)'
 const extras=new Map(db.prepare('SELECT * FROM purchase_adjustments').all().map(x=>[x.document,JSON.parse(String(x.data))]))
 return {docs:db.prepare('SELECT * FROM purchase_docs'+filter+' ORDER BY id').all().map(d=>extras.has(d.id)?{...d,adjustments:extras.get(d.id)}:d),
 lines:db.prepare('SELECT * FROM purchase_lines WHERE document IN (SELECT id FROM purchase_docs'+filter+') ORDER BY id').all()} as unknown as Purchases
}
// Quantities of this year's lines that were billed or returned next year.
export function sourceUse(db:DatabaseSync,year:number):Record<number,number>{
 return Object.fromEntries(db.prepare('SELECT l.source,sum(l.quantity) AS used FROM purchase_lines l JOIN purchase_docs d ON d.id=l.document JOIN purchase_lines s ON s.id=l.source JOIN purchase_docs o ON o.id=s.document WHERE d.period=? AND o.period=? GROUP BY l.source').all(year+1,year).map(r=>[Number(r.source),Number(r.used)]))
}
export function sourceRefs(db:DatabaseSync,year:number):Record<number,string>{
 return Object.fromEntries(db.prepare('SELECT DISTINCT l.source,o.kind,o.ref,o.period FROM purchase_lines l JOIN purchase_docs d ON d.id=l.document JOIN purchase_lines s ON s.id=l.source JOIN purchase_docs o ON o.id=s.document WHERE d.period=? AND o.period<>d.period').all(year).map(r=>[Number(r.source),r.kind+' '+r.ref+' (FY '+yearName(Number(r.period))+')']))
}
// Last year's receipts and bills with quantity left after that year's own entries.
export function openSources(db:DatabaseSync,year:number){
 return db.prepare(`SELECT l.id,l.document,d.party,d.kind,d.ref,d.date,l.lot,l.quantity,l.quantity-COALESCE((SELECT sum(c.quantity) FROM purchase_lines c JOIN purchase_docs x ON x.id=c.document WHERE c.source=l.id AND x.period=d.period),0) AS left
  FROM purchase_lines l JOIN purchase_docs d ON d.id=l.document WHERE d.period=? AND d.kind IN ('Receipt','Bill') ORDER BY l.id`).all(year).filter(r=>Number(r.left)>0) as unknown as PriorSource[]
}
const fields=doc.omit({id:true,fingerprint:true}).extend({lines:z.array(z.strictObject({unbatched:id.optional(),lot:id.nullable(),source:id.nullable(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/),amount:z.string().regex(/^\d{1,10}(\.\d{1,2})?$/)})).min(1).max(100)})
function scale(s:string,digits:number){
 const [a,b='']=s.split('.')
 return Number(a+b.padEnd(digits,'0'))
}
function addDoc(db:DatabaseSync,d:Omit<z.infer<typeof doc>,'id'>,key:number|null){
 if(d.date<d.period+'-04-01'||d.date>(d.period+1)+'-03-31')throw new Notice('Document date is outside the selected year.')
 if(db.prepare('SELECT 1 FROM purchase_docs WHERE period=? AND party=? AND kind=? AND ref=?').get(d.period,d.party,d.kind,d.ref))throw new Notice('This supplier reference is already posted for that document type and year.')
 return Number(db.prepare('INSERT INTO purchase_docs VALUES(?,?,?,?,?,?,?,?,?)').run(key,d.period,d.party,d.kind,d.ref,d.date,d.request,d.fingerprint,d.note).lastInsertRowid)
}
function validateLine(db:DatabaseSync,d:Omit<z.infer<typeof doc>,'id'>,l:Pick<z.infer<typeof line>,'lot'|'quantity'|'amount'|'source'>){
 if(d.kind==='Payment'){
  if(l.lot||l.source||l.quantity||!l.amount)throw new Notice('Enter a positive supplier payment.')
  return
 }
 if(!l.lot||!l.quantity||!db.prepare('SELECT 1 FROM lots WHERE id=?').get(l.lot))throw new Notice('Choose a batch and a positive quantity.')
 if(d.kind==='Receipt'){
  if(l.source||l.amount)throw new Notice('A DC records quantities only.')
  return
 }
 if(d.kind==='Bill'&&!l.source){
  if(!l.amount)throw new Notice('Enter the invoiced line total.')
  return
 }
 if(!l.source)throw new Notice('Select a source line.')
 const src=db.prepare(`SELECT l.lot,l.quantity,l.amount,d.party,d.period,d.kind,d.date,
 COALESCE((SELECT sum(quantity) FROM purchase_lines WHERE source=l.id),0) used,
 COALESCE((SELECT sum(amount) FROM purchase_lines WHERE source=l.id),0) credited
 FROM purchase_lines l JOIN purchase_docs d ON d.id=l.document WHERE l.id=?`).get(l.source)
 if(!src||src.lot!==l.lot||src.party!==d.party||(src.period!==d.period&&src.period!==d.period-1)||
 !(src.kind==='Receipt'||(src.kind==='Bill'&&d.kind==='Return')))throw new Notice('Select a matching supplier, batch and source document.')
 if(d.date<String(src.date))throw new Notice('The date precedes the source document.')
 if(l.quantity>Number(src.quantity)-Number(src.used))throw new Notice('Quantity exceeds the remaining source quantity.')
 if(d.kind==='Bill'&&!l.amount)throw new Notice('Enter the invoiced line total.')
 if(d.kind==='Return'){
  if(src.kind==='Receipt'&&l.amount)throw new Notice('Unbilled goods cannot generate a supplier credit.')
  if(src.kind==='Bill'&&l.amount>Number(src.amount)-Number(src.credited))throw new Notice('Credit exceeds the remaining billed amount.')
 }
}
function addLine(db:DatabaseSync,l:Omit<z.infer<typeof line>,'id'>,key:number|null){
 db.prepare('INSERT INTO purchase_lines VALUES(?,?,?,?,?,?,?)').run(key,l.document,l.lot,l.source,l.movement,l.quantity,l.amount)
}
function verifyCharges(d:Pick<z.infer<typeof doc>,'adjustments'|'kind'>,amounts:number[],quantities:string[]){
 const a=d.adjustments
 if(!a)return
 if(d.kind!=='Bill'||(a.sellingRates&&a.sellingRates.length!==amounts.length)||a.amounts.length!==amounts.length||a.discounts.length!==amounts.length)throw new Notice('Check purchase bill adjustments.')
 try{
  if(a.rates&&(a.rates.length!==amounts.length||a.rates.some((rate,i)=>rate!==''&&purchaseAmount(quantities[i],rate)!==a.amounts[i])))throw Error('Check purchase quantity, rate and amount.')
  const priced=priceBill(a)
  if(a.payment&&Object.values(a.payment).reduce((sum,x)=>sum+BigInt(x),0n)!==priced.total)throw Error('Payment and credit must equal the purchase bill total.')
  if(amounts.some((n,i)=>BigInt(n)!==priced.lines[i]))throw Error('Bill amounts do not match adjustments.')
 }catch(e){throw new Notice((e as Error).message)}
}
function saveCharges(db:DatabaseSync,key:number,a?:z.infer<typeof charges>){
 db.prepare('DELETE FROM purchase_adjustments WHERE document=?').run(key)
 if(a)db.prepare('INSERT INTO purchase_adjustments VALUES(?,?)').run(key,JSON.stringify(a))
}
export function postPurchase(db:DatabaseSync,input:unknown){
 const {lines,previous,directBill,...d}=fields.extend({directBill:z.boolean().optional(),previous:z.string().regex(/^[a-f0-9]{64}$/).optional()}).parse(input)
 if(directBill&&d.kind!=='Bill'||d.kind==='Bill'&&lines.some(l=>(l.source===null)!==!!directBill))throw new Notice('Choose direct purchase or match every line to a receipt.')
 verifyCharges(d,lines.map(l=>scale(l.amount,2)),lines.map(l=>l.quantity))
 const fingerprint=createHash('sha256').update(JSON.stringify({d,lines})).digest('hex')
 const prior=db.prepare('SELECT * FROM purchase_docs WHERE request=?').get(d.request)
 const oldSelling=new Map<number,number>()
 if(prior){
  if(prior.fingerprint===fingerprint)return ''
  if(!previous||prior.fingerprint!==previous||prior.kind!==d.kind||prior.period!==d.period||prior.party!==d.party||prior.ref!==d.ref||!['Bill','Receipt'].includes(d.kind))
   throw new Notice('This request has already been used.')
  if(d.kind==='Bill'&&!!directBill!==!!db.prepare('SELECT 1 FROM purchase_lines WHERE document=? AND source IS NULL').get(prior.id))throw new Notice('The stock posting method cannot change on a saved bill.')
  if(db.prepare('SELECT 1 FROM tax_reviews WHERE document=?').get(prior.id))throw new Notice('A GST review is linked to this bill.')
  if(db.prepare('SELECT 1 FROM purchase_lines child JOIN purchase_lines parent ON child.source=parent.id WHERE parent.document=?').get(prior.id))
   throw new Notice('This entry has linked bills or returns.')
  const moves=db.prepare('SELECT movement,lot FROM purchase_lines WHERE document=? AND movement IS NOT NULL').all(prior.id)
  for(const m of moves)if(db.prepare('SELECT 1 FROM moves WHERE period=? AND lot=? AND id>?').get(d.period,m.lot,m.movement))
   throw new Notice('This entry has later stock movements. Check Inventory.')
  const previousData=db.prepare('SELECT data FROM purchase_adjustments WHERE document=?').get(prior.id)
  if(previousData){
   const rates=charges.parse(JSON.parse(String(previousData.data))).sellingRates
   if(rates)db.prepare('SELECT b.product FROM purchase_lines l JOIN lots b ON b.id=l.lot WHERE l.document=? ORDER BY l.id').all(prior.id).forEach((row,i)=>{
    if(rates[i])oldSelling.set(Number(row.product),scale(rates[i],3))
   })
  }
  db.prepare('DELETE FROM purchase_lines WHERE document=?').run(prior.id)
  for(const m of moves)db.prepare('DELETE FROM moves WHERE id=?').run(m.movement)
  db.prepare('UPDATE purchase_docs SET date=?,note=?,fingerprint=? WHERE id=?').run(d.date,d.note,fingerprint,prior.id)
 }else if(previous)throw new Notice('Reopen the purchase entry before editing.')
 if(d.date<d.period+'-04-01'||d.date>(d.period+1)+'-03-31')throw new Notice('Document date is outside the selected year.')
 if(db.prepare('SELECT active FROM profile').get()?.active!==d.period)throw new Notice('Review the active financial year.')
 if(!db.prepare("SELECT 1 FROM parties WHERE id=? AND kind IN ('Supplier','Both','FarmerSupplier')").get(d.party))throw new Notice('Choose a supplier.')
 if(d.kind==='Payment'&&lines.length!==1)throw new Notice('Enter one payment at a time.')
 if(d.kind==='Return'&&!d.note)throw new Notice('Enter a reason for this return.')
 const data={...d,fingerprint},document=prior?Number(prior.id):addDoc(db,data,null)
 saveCharges(db,document,d.adjustments)
 const seen=new Set<number>()
 const newRates=new Map<number,string>(),selling=new Map<number,number>()
 for(const [index,inputLine] of lines.entries()){
  const {unbatched,...row}=inputLine
  if(unbatched){
   if((d.kind!=='Receipt'&&!directBill)||row.lot!==null||row.source!==null)throw new Notice('Choose a direct purchase or receipt for unnumbered stock.')
   const item=db.prepare("SELECT p.id FROM products p LEFT JOIN master_details m ON m.kind='product' AND m.id=p.id WHERE p.id=? AND "+inYear).get(unbatched,d.period,d.period,d.period,d.period)
   if(!item)throw new Notice('Choose a product in the active financial year.')
   const find=db.prepare('SELECT id FROM lots WHERE product=? AND number=?')
   if(!find.get(unbatched,noBatch))writeStock(db,'lot',{product:unbatched,number:noBatch,made:'',expiry:''})
   row.lot=Number(find.get(unbatched,noBatch)!.id)
  }
  const key=row.source??row.lot
  if(key&&seen.has(key))throw new Notice('Combine repeated source lines or batches.')
  if(key)seen.add(key)
  const l={...row,quantity:scale(row.quantity,3),amount:scale(row.amount,2)}
  validateLine(db,data,l)
  if(l.source&&!db.prepare('SELECT 1 FROM purchase_lines l JOIN purchase_docs s ON s.id=l.document WHERE l.id=? AND (s.period=? OR EXISTS(SELECT 1 FROM year_carry WHERE period=?))').get(l.source,d.period,d.period))
   throw new Notice('Complete the year opening before using last year’s receipts or bills.')
  let movement=null
  if(d.kind==='Receipt'||d.kind==='Return'||d.kind==='Bill'&&!l.source){
   const request=randomUUID()
   writeStock(db,'move',{period:d.period,lot:l.lot,quantity:row.quantity,kind:d.kind==='Return'?'Decrease':'Increase',request,reason:d.kind+' · '+d.ref})
   movement=Number(db.prepare('SELECT id FROM moves WHERE request=?').get(request)!.id)
  }
  addLine(db,{...l,document,movement},null)
  const rate=d.adjustments?.rates?.[index]
  const saleRate=d.adjustments?.sellingRates?.[index]
  if(d.kind==='Bill'&&(rate||saleRate)&&l.lot){
   const product=Number(db.prepare('SELECT product FROM lots WHERE id=?').get(l.lot)!.product)
   if(rate)newRates.set(product,rate)
   if(saleRate){
    const price=scale(saleRate,3)
    if(selling.has(product)&&selling.get(product)!==price)throw new Notice('Use one selling rate per product across batches.')
    selling.set(product,price)
   }
  }
 }
 if(newRates.size||selling.size){
  const later=db.prepare(`SELECT 1 FROM purchase_lines pl JOIN lots b ON pl.lot=b.id
   JOIN purchase_docs pd ON pd.id=pl.document WHERE b.product=? AND pd.kind='Bill'
   AND (pd.date>? OR (pd.date=? AND pd.id>?)) LIMIT 1`)
  for(const [product,rate] of newRates)if(!later.get(product,d.date,d.date,document))rememberBuy(db,product,rate)
  if(selling.size){
   const laterRetail=db.prepare(`SELECT 1 FROM lots b JOIN moves m ON m.lot=b.id
    JOIN sale_moves sm ON sm.movement=m.id JOIN sales s ON s.number=sm.number
    WHERE b.product=? AND m.period>=? AND s.series LIKE '%R' AND json_extract(s.snapshot,'$.draft.date')>? LIMIT 1`)
   for(const [product,price] of selling){
    if(oldSelling.get(product)===price)continue
    if(later.get(product,d.date,d.date,document)||laterRetail.get(product,d.period,d.date))continue
    db.prepare('UPDATE products SET sell=? WHERE id=?').run(price,product)
   }
  }
 }
 return (prior?'Updated purchase ':'Purchase ')+d.kind+' · '+d.ref
}
export function restorePurchases(db:DatabaseSync,b:Purchases){
 const docs=new Map(b.docs.map(d=>[d.id,d]))
 const covered=new Set<number>()
 for(const d of b.docs){
  if(d.adjustments){
   const own=b.lines.filter(l=>l.document===d.id)
   verifyCharges(d,own.map(l=>l.amount),own.map(l=>String(l.quantity/1000)))
  }
  addDoc(db,d,d.id)
  if(d.adjustments)saveCharges(db,d.id,d.adjustments)
 }
 for(const l of b.lines){
  const d=docs.get(l.document)
  if(!d||d.kind==='Payment'&&covered.has(l.document))throw Error('Invalid purchase document')
  validateLine(db,d,l)
  if(d.kind==='Receipt'||d.kind==='Return'||d.kind==='Bill'&&!l.source){
   if(!l.movement||!db.prepare('SELECT 1 FROM moves WHERE id=? AND lot=? AND period=? AND quantity=? AND kind=?').get(l.movement,l.lot,d.period,l.quantity,d.kind==='Return'?'Decrease':'Increase'))throw Error('Unmatched stock event')
  }else if(l.movement)throw Error('Unexpected stock event')
  addLine(db,l,l.id);covered.add(l.document)
 }
 if(covered.size!==docs.size)throw Error('Empty purchase document')
}
