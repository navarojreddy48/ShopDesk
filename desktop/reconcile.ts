import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {originalReader,windowsVault} from './legacy'
import {stock,stockSchema} from './inventory'
import {masters,masterSchema} from './master'
import {integrity} from './recovery'
import {z} from 'zod'

type Row=Record<string,string>
const iso=(raw:string)=>{
 if(!raw)return ''
 const d=raw.slice(0,4)+'-'+raw.slice(4,6)+'-'+raw.slice(6)
 return z.iso.date().safeParse(d).success?d:''
}
export function supplement(db:DatabaseSync,reader:ReturnType<typeof originalReader>){
 if(db.isTransaction===false)throw Error('Transaction required')
 const product=db.prepare("SELECT p.id FROM products p JOIN master_details d ON d.id=p.id AND d.kind='product' WHERE p.sku=? AND json_extract(d.snapshot,'$.period')=?")
 const find=db.prepare("SELECT * FROM lots WHERE product=? AND (number=? OR number='[CHECK] '||?)")
 const add=db.prepare('INSERT INTO lots VALUES(NULL,?,?,?,?)')
 const initial=stock(db,true)
 const report=[]
 for(let year=2017;year<=2026;year++){
  const items=reader.read(year,'ITEM'),batches=reader.read(year,'BATCH'),lines=reader.read(year,'SALES2')
  const sku=(r:Row)=>r.ITEMCODE.toUpperCase()+(year===2026?'':'-'+year)
  const stats={year,items:items.length,batches:batches.length,unmatched:0,recovered:0,dates:0,conflicts:0}
  for(const r of items)if(!product.get(sku(r),year))throw Error('Check item mapping for '+year)
  for(const b of batches){
   if(product.get(sku(b),year))continue
   // No parent in this year's ITEM file. Keep visible for review, never infer stock.
   const id=Number(db.prepare("INSERT INTO products VALUES(NULL,?,?,'Other','','','','unit','',0,0,0)").run(sku(b),'[CHECK] '+b.ITEMCODE+' · missing legacy product').lastInsertRowid)
   db.prepare("INSERT INTO master_details VALUES('product',?,?)").run(id,JSON.stringify({kind:'product',id,period:year,data:{}}))
   const no=b.BATCHNO.toUpperCase()||'UNNUMBERED-'+b.row
   add.run(id,'[CHECK] '+no,iso(b.MFGDATE1),iso(b.EXPDATE1))
   stats.unmatched++
  }
  const groups=new Map<string,Row[]>()
  for(const r of [...batches,...lines]){
   if(!r.BATCHNO||!r.ITEMCODE)continue
   const key=JSON.stringify([sku(r),r.BATCHNO.toUpperCase()])
   if(!groups.has(key))groups.set(key,[])
   groups.get(key)!.push(r)
  }
  for(const [key,rows] of groups){
   const [code,no]=JSON.parse(key)
   const id=product.get(code,year)?.id
   if(!id)throw Error('Unknown batch parent')
   const old=find.get(id,no,no)
   if(String(old?.number).startsWith('[CHECK]'))continue
   const get=(field:string)=>[...new Set(rows.map(r=>iso(r[field])).filter(Boolean))]
   const m=get('MFGDATE1'),e=get('EXPDATE1')
   let made=String(old?.made||m[0]||''),expiry=String(old?.expiry||e[0]||'')
   if(m.length>1||e.length>1||made&&expiry&&made>expiry||old?.made&&m.length&&old.made!==m[0]||old?.expiry&&e.length&&old.expiry!==e[0]){
    stats.conflicts++
    if(old)continue
    made=expiry=''
   }
   if(!old){add.run(id,no,made,expiry);stats.recovered++}
   else if(old.made!==made||old.expiry!==expiry){
    db.prepare('UPDATE lots SET made=?,expiry=? WHERE id=?').run(made,expiry,old.id);stats.dates++
   }
  }
  report.push(stats)
 }
 const after=stockSchema.parse(stock(db,true))
 masterSchema.parse(masters(db))
 if(JSON.stringify(initial.moves)!==JSON.stringify(after.moves))throw Error('Stock movement mismatch')
 integrity(db)
 const count=report.reduce((s,r)=>s+r.recovered+r.unmatched+r.dates,0)
 if(count)db.prepare('INSERT INTO audit(actor,action) VALUES(?,?)').run('ShopDesk','Reconciled legacy batches by year · '+count+' changes, no movement changes')
 return report
}
if(require.main===module){
 const home=join(process.env.APPDATA!,'shopdesk')
 const apply=process.argv.includes('--apply')
 const live=new DatabaseSync(join(home,'workspace.sqlite'),{readOnly:true})
 const path=join(home,'before-batch-sync-'+Date.now()+'.sqlite')
 live.prepare('VACUUM INTO ?').run(path)
 live.close()
 const db=new DatabaseSync(path)
 db.exec('PRAGMA foreign_keys=ON')
 integrity(db)
 console.log('Verified backup',path)
 const reader=originalReader(join(home,'legacy.sqlite'),String(db.prepare('SELECT identity FROM profile').get()!.identity),windowsVault)
 function run(d:DatabaseSync,commit=false){
  d.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
  try{
   const result=supplement(d,reader)
   const again=supplement(d,reader)
   if(again.some(r=>r.recovered||r.dates||r.unmatched))throw Error('Not repeatable')
   d.exec(commit?'COMMIT':'ROLLBACK')
   return result
  }finally{d.close()}
 }
 try{
  const report=run(db)
  console.log(JSON.stringify(report))
  if(apply){
   const target=new DatabaseSync(join(home,'workspace.sqlite'))
   console.log('Applied',JSON.stringify(run(target,true)))
  }
 }finally{reader.close()}
}