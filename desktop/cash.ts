import {bankLines,noteTotal,notes} from '../shared/closingReview'
import {journal} from '../shared/cash'
import type {View} from '../shared/types'
import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {Notice} from './inventory'

const voucher=z.strictObject({
 closing:z.strictObject({expected:z.number().int(),counts:z.array(z.number().int().min(0).max(9999999)).length(notes.length),loose:z.number().int().min(0).max(999999999999)}).optional(),
 statement:z.strictObject({expected:z.number().int(),matched:z.array(z.string().max(150)),pending:z.number().int(),lineCount:z.number().int().nonnegative()}).optional(),
 customer:z.number().int().positive().optional(),request:z.string().uuid(),period:z.number().int().min(1900).max(2199),date:z.iso.date(),
 kind:z.enum(['Opening','Expense','Deposit','Withdrawal','Other receipt','Other payment','Count','Supplier method','Bank review']),
 account:z.enum(['Cash','Bank']),amount:z.number().int().min(-999999999999).max(999999999999),
 note:z.string().trim().min(1).max(160),payment:z.number().int().positive().nullable()
}).refine(a=>a.amount>=0||a.kind==='Bank review'||a.kind==='Opening'&&a.account==='Bank')
export const cashSchema=z.array(voucher)
export type Voucher=z.infer<typeof voucher>
export function migrateCash(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{db.exec(`CREATE TABLE cash_entries(request TEXT PRIMARY KEY,period INTEGER NOT NULL REFERENCES years(start),snapshot TEXT NOT NULL) STRICT;
 PRAGMA user_version=9; COMMIT`)}catch(e){db.exec('ROLLBACK');throw e}
}
export function cashEntries(db:DatabaseSync,all=false):Voucher[]{
 return db.prepare('SELECT snapshot FROM cash_entries '+(all?'':'WHERE period=(SELECT active FROM profile)')+' ORDER BY rowid').all().map(r=>voucher.parse(JSON.parse(String(r.snapshot))))
}
export function postCash(db:DatabaseSync,input:unknown,restore=false,collection=false,view?:View){
 const a=voucher.parse(input),start=a.period+'-04-01',end=(a.period+1)+'-03-31'
 if((!restore&&a.period!==db.prepare('SELECT active FROM profile').get()?.active)||a.date<start||a.date>end)throw new Notice('Choose a date within the selected year.')
 if(a.customer!==undefined&&(!(collection||restore)||a.kind!=='Other receipt'||!db.prepare('SELECT 1 FROM parties WHERE id=?').get(a.customer)))throw new Notice('Invalid opening balance collection.')
 const old=db.prepare('SELECT snapshot FROM cash_entries WHERE request=?').get(a.request)
 if(old){
  if(!restore&&old.snapshot===JSON.stringify(a))return
  throw new Notice('Duplicate voucher reference.')
 }
 if((a.kind==='Bank review')!==!!a.statement||a.closing&&a.kind!=='Count')throw new Notice('Invalid reconciliation details.')
 if(a.closing||a.statement){
  if(a.closing&&noteTotal(a.closing.counts,a.closing.loose)!==a.amount)throw new Notice('Check counted cash.')
  if(a.statement&&a.account!=='Bank')throw new Notice('Choose bank for reconciliation.')
  if(!restore){
   if(!view)throw new Notice('Review the day book first.')
   const j=journal(view,a.date)
   if(j.pending.length)throw new Notice('Assign a method to outstanding supplier payments first.')
   if(a.closing&&BigInt(a.closing.expected)!==j.closing)throw new Notice('Cash balance changed. Review the count again.')
   if(a.statement){
    const lines=bankLines(view,a.date,j),keys=new Set(a.statement.matched)
    const pending=lines.filter(l=>!keys.has(l.key)).reduce((n,l)=>n+l.amount,0n)
    if(lines.length!==a.statement.lineCount||j.bankEnd!==BigInt(a.statement.expected)||pending!==BigInt(a.statement.pending)||
      keys.size!==a.statement.matched.length||lines.filter(l=>keys.has(l.key)).length!==keys.size)
     throw new Notice('Bank activity changed. Review the matches again.')
   }
  }
 }
 if(a.kind==='Supplier method'){
  if(!a.payment||a.amount||!db.prepare("SELECT 1 FROM purchase_docs WHERE id=? AND period=? AND date=? AND kind='Payment'").get(a.payment,a.period,a.date))throw new Notice('Choose an existing supplier payment.')
 }else if(a.payment!==null||(!a.amount&&!['Opening','Count','Bank review'].includes(a.kind)))throw new Notice('Check the voucher amount and reference.')
 if(a.kind==='Opening'&&a.date!==start)throw new Notice('Opening balances belong on the first day of the year.')
 if(['Deposit','Withdrawal','Count'].includes(a.kind)&&a.account!=='Cash')throw new Notice('Invalid cash account.')
 db.prepare('INSERT INTO cash_entries VALUES(?,?,?)').run(a.request,a.period,JSON.stringify(a))
 return a.kind+' recorded for '+a.date
}
