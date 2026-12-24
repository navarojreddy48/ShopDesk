import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {inYear} from './yearFilter'
import {noBatch,printedBatch,plainStock,batchLabel} from '../shared/stockFlow'
export class Notice extends Error{}
const id=z.number().int().positive()
const label=z.string().trim().min(1).max(100)
const code=z.string().trim().min(1).max(48).toUpperCase()
const date=z.union([z.literal(''),z.iso.date()])
const amount=z.number().int().min(0).max(999999999999)
const product=z.strictObject({
 id,sku:code,name:label,category:z.enum(['Fertilizer','Pesticide','Seed','Other']),
 technical:z.string().trim().max(120),manufacturer:z.string().trim().max(120),
 hsn:z.string().regex(/^(?:[0-9]{4}|[0-9]{6}|[0-9]{8})?$/),unit:z.enum(['bag','pack','kg','g','L','ml','unit','tonne']),
 barcode:z.string().trim().max(64),buy:amount,sell:amount,minimum:amount
})
const batch=z.strictObject({id,product:id,number:code,made:date,expiry:date})
const validDates=(b:{made:string,expiry:string})=>!b.expiry||!b.made||b.made<=b.expiry
const move=z.strictObject({id,lot:id,period:z.number().int().min(1900).max(2199),kind:z.enum(['Opening','Increase','Decrease']),quantity:amount.positive(),reason:z.string().trim().min(1).max(200),created:z.iso.datetime(),request:z.string().uuid()})
export const stockSchema=z.strictObject({products:z.array(product),lots:z.array(batch.refine(validDates)),moves:z.array(move)})
export type Stock=z.infer<typeof stockSchema>
export function migrateStock(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{
 db.exec(`
 CREATE TABLE products(id INTEGER PRIMARY KEY,sku TEXT UNIQUE NOT NULL,name TEXT NOT NULL,category TEXT NOT NULL,technical TEXT NOT NULL,manufacturer TEXT NOT NULL,hsn TEXT NOT NULL,unit TEXT NOT NULL,barcode TEXT NOT NULL,buy INTEGER NOT NULL CHECK(buy>=0),sell INTEGER NOT NULL CHECK(sell>=0),minimum INTEGER NOT NULL CHECK(minimum>=0)) STRICT;
 CREATE UNIQUE INDEX product_barcode ON products(barcode) WHERE barcode<>'';
 CREATE TABLE lots(id INTEGER PRIMARY KEY,product INTEGER NOT NULL REFERENCES products(id),number TEXT NOT NULL,made TEXT NOT NULL,expiry TEXT NOT NULL,CHECK(expiry='' OR made='' OR made<=expiry),UNIQUE(product,number)) STRICT;
 CREATE TABLE moves(id INTEGER PRIMARY KEY,lot INTEGER NOT NULL REFERENCES lots(id),period INTEGER NOT NULL REFERENCES years(start),kind TEXT NOT NULL CHECK(kind IN ('Opening','Increase','Decrease')),quantity INTEGER NOT NULL CHECK(quantity>0),reason TEXT NOT NULL,created TEXT NOT NULL,request TEXT UNIQUE NOT NULL) STRICT;
 CREATE UNIQUE INDEX one_opening ON moves(period,lot) WHERE kind='Opening';
 CREATE INDEX lot_history ON moves(period,lot,id);
 PRAGMA user_version=4; COMMIT;`)
 }catch(e){db.exec('ROLLBACK');throw e}
}
// Pricing and stock checks look up movements by batch across years.
export function indexMoves(db:DatabaseSync){db.exec('CREATE INDEX IF NOT EXISTS moves_by_lot ON moves(lot,period)')}
export function stock(db:DatabaseSync,all=false):Stock{
 return {
  products:db.prepare('SELECT * FROM products ORDER BY name COLLATE NOCASE').all(),
  lots:db.prepare('SELECT * FROM lots ORDER BY expiry,number').all(),
  moves:db.prepare('SELECT * FROM moves '+(all?'':'WHERE period=(SELECT active FROM profile)')+' ORDER BY id').all()
 } as unknown as Stock
}
export function importStock(db:DatabaseSync,data:Stock,approvedSales=new Set<number>()){
 const totals=new Map<string,number>()
 for(const m of data.moves){
  const key=m.period+'-'+m.lot
  if(m.kind==='Opening'&&totals.has(key))throw Error('Late opening')
  const next=(totals.get(key)||0)+(m.kind==='Decrease'?-m.quantity:m.quantity)
  if((next<0&&m.kind==='Decrease'&&!approvedSales.has(m.id)&&(totals.has(key)||!m.reason.startsWith('DBF closing ')))||!Number.isSafeInteger(next))throw Error('Invalid quantity')
  totals.set(key,next)
 }
 for(const name of ['products','lots','moves'] as const){
  const rows=data[name]
  if(!rows.length)continue
  const keys=Object.keys(rows[0])
  const insert=db.prepare('INSERT INTO '+name+' ('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')')
  for(const row of rows)insert.run(...Object.values(row))
 }
}
function scaled(digits:number){
 return z.string().trim().regex(new RegExp('^[0-9]{1,9}([.][0-9]{1,'+digits+'})?$')).transform(text=>{
  const [n,f='']=text.split('.')
  return Number(n+f.padEnd(digits,'0'))
 })
}
const productForm=product.extend({id:id.optional(),buy:scaled(3),sell:scaled(3),minimum:scaled(3)})
// The batch that holds a product's stock without a number or dates, created when first needed.
export function blankLot(db:DatabaseSync,product:number){
 const find=()=>(db.prepare('SELECT * FROM lots WHERE product=? ORDER BY number<>?,id').all(product,noBatch) as unknown as Stock['lots']).find(plainStock)
 if(!find())writeStock(db,'lot',{product,number:noBatch,made:'',expiry:''})
 return find()!.id
}
export function writeStock(db:DatabaseSync,cmd:'product'|'lot'|'move',input:unknown,allowShortage=false){
 if(cmd==='product'){
  const a=productForm.parse(input)
  const old=a.id?db.prepare('SELECT * FROM products WHERE id=?').get(a.id):undefined
  if(a.id&&!old)throw new Notice('Product unavailable.')
  if(old&&old.unit!==a.unit&&db.prepare('SELECT 1 FROM lots WHERE product=?').get(old.id))throw new Notice('A product with batches must retain its unit.')
  if(db.prepare("SELECT 1 FROM products WHERE id<>? AND (sku=? OR (barcode<>'' AND barcode=?))").get(a.id||0,a.sku,a.barcode))throw new Notice('SKU or barcode already in use.')
  const params=[a.sku,a.name,a.category,a.technical,a.manufacturer,a.hsn,a.unit,a.barcode,a.buy,a.sell,a.minimum]
  if(a.id)db.prepare('UPDATE products SET sku=?,name=?,category=?,technical=?,manufacturer=?,hsn=?,unit=?,barcode=?,buy=?,sell=?,minimum=? WHERE id=?').run(...params,a.id)
  else db.prepare('INSERT INTO products VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?)').run(...params)
  return (a.id?'Updated product ':'Created product ')+a.sku
 }
 if(cmd==='lot'){
  const a=batch.omit({id:true}).parse(input)
  if(!validDates(a))throw new Notice('Expiry must be on or after manufacture.')
  if(!db.prepare('SELECT 1 FROM products WHERE id=?').get(a.product))throw new Notice('Choose a product.')
  if(!printedBatch(a.number)){
   const blanks=(db.prepare('SELECT * FROM lots WHERE product=?').all(a.product) as unknown as Stock['lots']).filter(b=>!printedBatch(b.number))
   if(blanks.some(b=>b.made===a.made&&b.expiry===a.expiry))throw new Notice('Stock without a batch number and with the same dates is already recorded. Choose it from the list.')
   // Batches need distinct keys, so blank ones after the first get a hidden number, clear of those used by the import.
   a.number=blanks.length||a.made||a.expiry?'UNNUMBERED-'+(Math.max(1000000,...blanks.map(b=>Number(b.number.split('-')[1])||0))+1):noBatch
  }
  if(db.prepare('SELECT 1 FROM lots WHERE product=? AND number=?').get(a.product,a.number))throw new Notice('Batch already recorded for this product.')
  db.prepare('INSERT INTO lots VALUES(NULL,?,?,?,?)').run(a.product,a.number,a.made,a.expiry)
  return 'Added batch '+batchLabel(a.number)
 }
 if((input as {kind?:string})?.kind==='Count'){
  const count=z.strictObject({kind:z.literal('Count'),period:id,reason:z.string().trim().min(1).max(90),
   rows:z.array(z.strictObject({lot:id,expected:z.number().int(),actual:scaled(3),request:z.string().uuid()})).min(1).max(500)
  }).parse(input)
  if(!db.isTransaction||db.prepare('SELECT active FROM profile').get()?.active!==count.period)throw new Notice('Check the financial year before counting.')
  const seen=new Set<number>()
  const current=db.prepare(`SELECT l.number,(${inYear}) AS usable,
   COALESCE((SELECT SUM(CASE WHEN kind='Decrease' THEN -quantity ELSE quantity END) FROM moves WHERE lot=l.id AND period=?),0) AS balance
   FROM lots l LEFT JOIN master_details m ON m.id=l.product AND m.kind='product' WHERE l.id=?`)
  let changes=0
  for(const row of count.rows){
   const b=current.get(count.period,count.period,count.period,count.period,count.period,row.lot)
   if(!b||!b.usable||seen.has(row.lot)||/^\[(CHECK|UNALLOCATED)\]/.test(String(b.number)))throw new Notice('Choose each verified batch once.')
   seen.add(row.lot)
   if(b.balance!==row.expected)throw new Notice('Stock changed since counting. Discard this count and recount before posting.')
   if(row.expected<0)throw new Notice('Resolve batch shortages before counting.')
   const delta=row.actual-row.expected
   if(!delta)continue
   if(db.prepare('SELECT 1 FROM moves WHERE request=?').get(row.request))throw new Notice('This count was already applied.')
   writeStock(db,'move',{lot:row.lot,period:count.period,request:row.request,kind:delta>0?'Increase':'Decrease',
    quantity:String(Math.abs(delta)/1000),reason:'Physical count '+row.expected/1000+' → '+row.actual/1000+' · '+count.reason})
   changes++
  }
  return 'Physical count FY '+count.period+' · '+seen.size+' verified · '+changes+' adjusted · '+count.reason
 }
 if((input as {kind?:string})?.kind==='Match'){
  const m=z.strictObject({kind:z.literal('Match'),period:id,lot:id,source:id,quantity:scaled(3),request:z.string().uuid()}).parse(input)
  const target=db.prepare('SELECT * FROM lots WHERE id=?').get(m.lot)
  const source=db.prepare('SELECT * FROM lots WHERE id=?').get(m.source)
  if(!target||!source||target.product!==source.product||m.lot===m.source||/^\[(CHECK|UNALLOCATED)\]/.test(String(source.number)))throw new Notice('Select another batch of this product.')
  const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
  if(source.expiry&&String(source.expiry)<today||source.made&&String(source.made)>today)throw new Notice('Incoming batch is outside usable dates.')
  const debt=db.prepare("SELECT SUM(CASE WHEN kind='Decrease' THEN quantity ELSE -quantity END) AS qty FROM moves WHERE period=? AND lot=?").get(m.period,m.lot)!
  if(!m.quantity||m.quantity>Number(debt.qty)||db.prepare('SELECT id FROM moves WHERE request=?').get(m.request))throw new Notice('Check the remaining shortage and quantity.')
  const reason='Match shortage '+batchLabel(String(source.number))+' → '+batchLabel(String(target.number))
  const common={period:m.period,quantity:String(m.quantity/1000),reason}
  writeStock(db,'move',{...common,kind:'Decrease',lot:m.source,request:m.request})
  writeStock(db,'move',{...common,kind:'Increase',lot:m.lot,request:randomUUID()})
  return reason+' · '+common.quantity
 }
 const a=move.omit({id:true,created:true}).extend({quantity:scaled(3)}).parse(input)
 if(!a.quantity)throw new Notice('Enter a positive quantity.')
 if(db.prepare('SELECT active FROM profile').get()?.active!==a.period)throw new Notice('Check the selected financial year.')
 if(!db.prepare('SELECT 1 FROM lots WHERE id=?').get(a.lot))throw new Notice('Choose a batch.')
 const existing=db.prepare('SELECT * FROM moves WHERE request=?').get(a.request)
 if(existing){
  if(Object.entries(a).every(([k,v])=>existing[k]===v))return ''
  throw new Notice('The request has already been used.')
 }
 const state=db.prepare("SELECT COUNT(*) AS n,COALESCE(SUM(CASE WHEN kind='Decrease' THEN -quantity ELSE quantity END),0) AS balance FROM moves WHERE period=? AND lot=?").get(a.period,a.lot)!
 if(a.kind==='Opening'&&state.n)throw new Notice('Opening stock must be the first entry for this batch and year.')
 if(a.kind==='Decrease'&&a.quantity>Number(state.balance)&&!allowShortage)throw new Notice('Insufficient stock in this batch.')
 if(!Number.isSafeInteger(Number(state.balance)+a.quantity))throw new Notice('Balance exceeds supported precision.')
 db.prepare('INSERT INTO moves VALUES(NULL,?,?,?,?,?,?,?)').run(a.lot,a.period,a.kind,a.quantity,a.reason,new Date().toISOString(),a.request)
 return a.kind+' · batch ID '+a.lot+' · FY '+a.period
}
