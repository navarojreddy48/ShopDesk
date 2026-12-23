import {createHash,randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {ageing} from '../shared/ageing'
import {journal} from '../shared/cash'
import type {View} from '../shared/types'
import {yearName,type YearPlan,type StockCarry,type DueCarry,type CashCarry} from '../shared/yearOpening'
import {cashEntries,postCash} from './cash'
import {carries,openingItems,yearBooks,type Carry} from './yearBooks'
import {Notice,writeStock} from './inventory'
import {inYear} from './yearFilter'
import {writeBook} from './parties'

const n=z.number().int(),id=n.positive(),year=n.min(1900).max(2199)
function closingBalances(books:View,end:string){
 const out=new Map<number,bigint>(),book=journal(books,end)
 for(const e of books.book!.entries)out.set(e.party,BigInt(e.amount)*(e.side==='Debit'?1n:-1n))
 for(const row of book.lines)if(row.party)out.set(row.party,(out.get(row.party)||0n)+row.change)
 return {out,book}
}
const localDay=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')

export function yearPlan(db:DatabaseSync,to:number,now:Date,loaded?:View):YearPlan|undefined{
 const from=to-1,opens=to+'-04-01'
 if(!db.prepare('SELECT 1 FROM years WHERE start=?').get(from))return
 // Imported years have their own masters and stock.
 if(db.prepare("SELECT 1 FROM master_details WHERE json_extract(snapshot,'$.period')=?").get(to))return
 const history=carries(db,to),books=loaded||yearBooks(db,from),{out,book}=closingBalances(books,opens.replace(/04-01$/,'03-31'))
 const available=(kind:'product'|'party',active:number)=>new Set(db.prepare(`SELECT t.id FROM ${kind==='product'?'products':'parties'} t LEFT JOIN master_details m ON m.kind=? AND m.id=t.id WHERE ${inYear}`)
  .all(kind,active,active,active,active).map(r=>Number(r.id)))
 const items=available('product',from),people=available('party',from)
 const missing=(ids:Set<number>,kind:'product'|'party')=>{const next=available(kind,to);return [...ids].filter(x=>!next.has(x)).length}

 const carried=new Map<number,number>()
 for(const c of history)for(const l of c.lots)carried.set(l.lot,(carried.get(l.lot)||0)+l.quantity)
 const linked=new Set(history.flatMap(c=>c.lots.map(l=>l.movement)))
 const typed=new Map(db.prepare("SELECT id,lot,quantity FROM moves WHERE period=? AND kind='Opening'").all(to).filter(m=>!linked.has(Number(m.id))).map(m=>[Number(m.lot),Number(m.quantity)]))
 const balance=(period:number)=>new Map(db.prepare(`SELECT m.lot,l.product,SUM(CASE WHEN m.kind='Decrease' THEN -m.quantity ELSE m.quantity END) AS qty FROM moves m JOIN lots l ON l.id=m.lot WHERE m.period=? GROUP BY m.lot`)
  .all(period).map(r=>[Number(r.lot),{product:Number(r.product),qty:Number(r.qty)}]))
 const closing=balance(from),current=balance(to),stock:StockCarry[]=[]
 let batches=0,shortages=0
 for(const lot of new Set([...closing.keys(),...carried.keys()])){
  const c=closing.get(lot)
  if(c&&!items.has(c.product))continue
  const qty=c?.qty||0,entered=carried.has(lot)?undefined:typed.get(lot)
  if(qty)batches++
  if(qty<0)shortages++
  const change=qty-(carried.get(lot)||0)-(typed.get(lot)||0)
  if(change)stock.push({lot,closing:qty,change,result:(current.get(lot)?.qty||0)+change,...(entered===undefined?{}:{entered})})
 }

 const latest=new Map(db.prepare('SELECT party,revision,side,amount FROM openings WHERE period=? ORDER BY revision').all(to).map(e=>[Number(e.party),e]))
 const tracked=openingItems(db,to),dues:DueCarry[]=[]
 let receivable=0n,payable=0n
 for(const [party,value] of out){
  if(!people.has(party))continue
  if(value>0n)receivable+=value;else payable-=value
  const old=latest.get(party),now=old?BigInt(Number(old.amount))*(old.side==='Debit'?1n:-1n):null
  if((now??0n)===value)continue
  dues.push({party,closing:String(value),current:now===null?null:String(now),entered:!!old&&tracked[party]?.revision!==Number(old.revision)})
 }

 const target=cashEntries(db,true).filter(c=>c.period===to&&c.kind==='Opening')
 const cash:CashCarry[]=(['Cash','Bank'] as const).map(account=>{
  const old=target.filter(c=>c.account===account).at(-1),own=history.flatMap(c=>c.cash).find(c=>c.request===old?.request)
  return {account,closing:String(account==='Cash'?book.closing:book.bankEnd),current:old?.amount??null,entered:!!old&&!own,counted:!!own?.counted,
   missing:!books.cash!.some(c=>c.kind==='Opening'&&c.account===account)}
 })
 const plan={to,revision:history.length,opens,open:localDay(now)>=opens,
  products:missing(items,'product'),parties:missing(people,'party'),stock,dues,cash,
  totals:{batches,shortages,receivable:String(receivable),payable:String(payable)},
  drafts:Number(db.prepare('SELECT count(*) AS n FROM entry_drafts WHERE scope LIKE ?').get(from+'/%')!.n),pending:book.pending.length}
 const {drafts,open,...reviewed}=plan
 return {...plan,fingerprint:createHash('sha256').update(JSON.stringify(reviewed)).digest('hex')}
}

const amount=n.min(-999999999999).max(999999999999)
const form=z.strictObject({
 to:year,request:z.string().uuid(),fingerprint:z.string().length(64),shortages:z.boolean(),
 lots:z.array(id).max(100000),parties:z.array(id).max(100000),accounts:z.array(z.enum(['Cash','Bank'])).max(2),
 counted:z.strictObject({Cash:amount.nonnegative().optional(),Bank:amount.optional()})
})
const rupee=(value:number|bigint)=>{const v=BigInt(value),a=v<0n?-v:v;return (v<0n?'-':'')+a/100n+'.'+String(a%100n).padStart(2,'0')}
export function openYear(db:DatabaseSync,input:unknown,now:Date,backup:()=>void){
 const a=form.parse(input),from=a.to-1
 if(db.prepare('SELECT 1 FROM year_carry WHERE request=?').get(a.request))return ''
 if(db.prepare('SELECT active FROM profile').get()?.active!==a.to)throw new Notice('Select the new financial year first.')
 const plan=yearPlan(db,a.to,now)
 if(!plan)throw new Notice('There is no earlier year to carry forward.')
 if(!plan.open)throw new Notice('The year opening can be confirmed from 1 April '+a.to+'.')
 if(plan.fingerprint!==a.fingerprint)throw new Notice('Balances changed after your review. Check the year opening again.')
 const stock=plan.stock.filter(x=>x.entered===undefined||a.lots.includes(x.lot))
 if(!a.shortages&&stock.some(x=>x.change<0&&x.result<0))throw new Notice('Confirm that batches below zero can carry forward.')
 backup()
 db.prepare(`UPDATE master_details SET snapshot=json_set(snapshot,'$.through',?) WHERE json_extract(snapshot,'$.period')<=?
  AND COALESCE(json_extract(snapshot,'$.through'),json_extract(snapshot,'$.period'))=?`).run(a.to,from,from)
 const saved:Carry={period:a.to,revision:plan.revision+1,request:a.request,created:now.toISOString(),lots:[],parties:[],cash:[]}
 const used=new Set(db.prepare('SELECT DISTINCT lot FROM moves WHERE period=?').all(a.to).map(r=>Number(r.lot)))
 const find=db.prepare('SELECT id FROM moves WHERE request=?'),label='FY '+yearName(from)
 for(const x of stock){
  const request=randomUUID()
  writeStock(db,'move',{lot:x.lot,period:a.to,kind:x.change<0?'Decrease':used.has(x.lot)?'Increase':'Opening',quantity:(Math.abs(x.change)/1000).toFixed(3),
   reason:(used.has(x.lot)?'Opening update from ':'Opening from ')+label,request},true)
  saved.lots.push({lot:x.lot,closing:x.closing,movement:Number(find.get(request)!.id),quantity:x.change})
 }
 const end=a.to+'-03-31',ages=new Map(ageing(yearBooks(db,from),end).map(r=>[r.p.id,r.items]))
 for(const x of plan.dues){
  if(x.entered&&!a.parties.includes(x.party))continue
  const value=BigInt(x.closing),size=value<0n?-value:value
  if(size>999999999999n)throw new Notice('An account balance exceeds the supported amount.')
  const revision=Number(db.prepare('SELECT COALESCE(MAX(revision),0)+1 AS n FROM openings WHERE party=? AND period=?').get(x.party,a.to)!.n)
  writeBook(db,'opening',{party:x.party,period:a.to,revision,side:value<0n?'Credit':'Debit',amount:rupee(size),reason:'Closing on 31 March '+a.to})
  saved.parties.push({party:x.party,closing:x.closing,revision,items:(ages.get(x.party)||[]).map(([day,v])=>[day,String(v)])})
 }
 for(const x of plan.cash){
  const counted=a.counted[x.account]
  if(counted===undefined&&(x.entered&&!a.accounts.includes(x.account)||x.counted||String(x.current??0)===x.closing))continue
  const value=counted??Number(x.closing)
  if(!Number.isSafeInteger(value)||Math.abs(value)>999999999999)throw new Notice('The '+x.account.toLowerCase()+' balance exceeds the supported amount.')
  if(x.account==='Cash'&&value<0)throw new Notice('Closing cash is below zero. Enter the counted cash.')
  if(counted!==undefined&&x.counted&&counted===x.current)continue
  const request=randomUUID()
  postCash(db,{request,period:a.to,date:plan.opens,kind:'Opening',account:x.account,amount:value,payment:null,
   note:'Closing on 31 March '+a.to+' · Book '+rupee(BigInt(x.closing))+(counted===undefined?'':' · '+(x.account==='Cash'?'Counted ':'Statement ')+rupee(value))})
  saved.cash.push({account:x.account,closing:x.closing,request,counted:counted!==undefined})
 }
 insert(db,saved)
 // Check the posted result against the March closing before saving anything.
 const after=yearPlan(db,a.to,now)!
 if(after.products||after.parties||after.stock.some(x=>x.entered===undefined)||after.dues.some(x=>!x.entered)||
  after.cash.some(x=>!x.entered&&!x.counted&&String(x.current??0)!==x.closing))throw Error('Year opening does not match the closing balances')
 return (plan.revision?'Updated opening of FY ':'Opened FY ')+yearName(a.to)+' · '+saved.lots.length+' batches · '+saved.parties.length+' accounts · '+saved.cash.length+' cash and bank balances'
}
function insert(db:DatabaseSync,c:Carry){
 db.prepare('INSERT INTO year_carry VALUES(?,?,?,?)').run(c.period,c.revision,c.request,JSON.stringify(c))
}
export function restoreCarries(db:DatabaseSync,rows:Carry[]){
 const next=new Map<number,number>()
 const move=db.prepare('SELECT lot,period,kind,quantity FROM moves WHERE id=?'),due=db.prepare('SELECT side,amount FROM openings WHERE party=? AND period=? AND revision=?')
 const cash=db.prepare('SELECT snapshot FROM cash_entries WHERE request=? AND period=?')
 for(const c of rows){
  if(c.revision!==(next.get(c.period)||0)+1)throw Error('Incomplete year opening history')
  next.set(c.period,c.revision)
  for(const l of c.lots){
   const m=move.get(l.movement)
   if(!m||m.lot!==l.lot||m.period!==c.period||(m.kind==='Decrease'?-1:1)*Number(m.quantity)!==l.quantity)throw Error('Year opening stock link failed')
  }
  for(const p of c.parties){
   const e=due.get(p.party,c.period,p.revision)
   if(!e||String((e.side==='Debit'?1n:-1n)*BigInt(Number(e.amount)))!==p.closing)throw Error('Year opening balance link failed')
  }
  for(const x of c.cash){
   const row=cash.get(x.request,c.period),saved=row&&JSON.parse(String(row.snapshot))
   if(!saved||saved.kind!=='Opening'||saved.account!==x.account||!x.counted&&String(saved.amount)!==x.closing)throw Error('Year opening cash link failed')
  }
  insert(db,c)
 }
}
