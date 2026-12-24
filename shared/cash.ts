import type {View} from './types'
import {saleIndex} from './settlement'
type Entry=NonNullable<View['cash']>[number]
// What a cash voucher does to a customer or supplier balance. Positive means the shop is owed more.
export function partyChange(c:Entry):{party:number,change:bigint}|undefined{
 if(c.customer)return {party:c.customer,change:BigInt(c.amount)*(c.kind==='Reversal'?1n:-1n)}
 if(c.supplier)return {party:c.supplier,change:-BigInt(c.amount)}
}
type Line={source?:string,date:string,label:string,cash:bigint,bank:bigint,party:number|null,change:bigint,expense:bigint,link?:string}
export function journal(v:View,date:string){
 const lines:Line[]=[]
 function add(day:string,label:string,cash=0n,bank=0n,party:number|null=null,change=0n,expense=0n,link?:string,source?:string){
  lines.push({date:day,label,cash,bank,party,change,expense,link,source})
 }
 const docs=v.purchases!.docs
 const methods=new Map<number,string>()
 let cash=0n,bank=0n
 const counts=[]
 for(const a of v.cash!){
  if(a.kind==='Bank review')continue
  if(a.kind==='Supplier method'){methods.set(a.payment!,a.account);continue}
  const n=BigInt(a.amount)
  if(a.kind==='Opening'){
   if(a.account==='Cash')cash=n
   else bank=n
   continue
  }
  if(a.kind==='Count'){if(a.date===date)counts.push(a);continue}
  const kind=a.undoes||a.kind,back=a.undoes?-1n:1n,moved=partyChange(a)
  const x=(['Expense','Other payment','Deposit','Supplier payment'].includes(kind)?-n:n)*back
  const transfer=kind==='Deposit'||kind==='Withdrawal'
  add(a.date,(a.undoes?'Reversal of '+a.undoes:a.kind)+' / '+a.note,a.account==='Cash'?x:0n,transfer?-x:a.account==='Bank'?x:0n,moved?.party??null,moved?.change??0n,kind==='Expense'?n*back:0n,a.customer?'opening':a.supplier?'purchase'+a.payment:undefined,a.request)
 }
 const buyers=new Map<string,number|null>()
 for(const s of v.sales!){
  const r=s.result,d=s.draft
  buyers.set(s.number,d.party)
  add(d.date,'Sale '+s.number,0n,0n,d.party,BigInt(r.total),0n,s.number)
  if(r.total!==r.due)add(d.date,'Checkout '+s.number,BigInt(r.cash),BigInt(r.card)+BigInt(r.upi),d.party,BigInt(r.due-r.total),0n,s.number,d.request)
 }
 for(const e of v.settlements!){
  const a=e.input,n=BigInt(e.value)*(a.kind==='Refund'?-1n:1n)
  add(a.date,a.kind+' '+e.number+' / '+a.invoice,a.method==='Cash'?n:0n,a.method&&a.method!=='Cash'?n:0n,buyers.get(a.invoice),-n,0n,a.invoice,a.request)
 }
 const earlier=saleIndex({late:v.late})
 for(const e of v.late?.entries||[]){
  const a=e.input,n=BigInt(e.value)*(a.kind==='Refund'?-1n:1n)
  add(a.date,a.kind+' '+e.number+' / '+a.invoice,a.method==='Cash'?n:0n,a.method&&a.method!=='Cash'?n:0n,earlier.get(a.invoice)?.draft.party??null,-n,0n,undefined,a.request)
 }
 const totals=new Map<number,bigint>()
 for(const l of v.purchases!.lines)totals.set(l.document,(totals.get(l.document)||0n)+BigInt(l.amount))
 const payments=[]
 for(const d of docs){
  if(d.kind==='Receipt')continue
  const n=totals.get(d.id)||0n,method=methods.get(d.id)
  if(d.kind==='Payment')payments.push({...d,method,n})
  add(d.date,'Supplier '+d.kind+' / '+d.ref,method==='Cash'?-n:0n,method==='Bank'?-n:0n,d.party,d.kind==='Bill'?-n:n,0n,'purchase'+d.id,d.request)
  const split=d.adjustments?.payment
  if(split)for(const k of ['cash','upi','card'] as const){
   const paid=BigInt(split[k])
   if(paid)add(d.date,'Supplier '+k.toUpperCase()+' / '+d.ref,k==='cash'?-paid:0n,k==='cash'?0n:-paid,d.party,paid,0n,'purchase'+d.id,d.request+'-'+k)
  }
 }
 lines.sort((a,b)=>a.date.localeCompare(b.date))
 const today=lines.filter(l=>l.date===date)
 for(const l of lines)if(l.date<date){cash+=l.cash;bank+=l.bank}
 const closing=cash+today.reduce((n,l)=>n+l.cash,0n)
 const bankEnd=bank+today.reduce((n,l)=>n+l.bank,0n)
 const expenses=today.reduce((n,l)=>n+l.expense,0n)
 const pending=payments.filter(p=>!p.method&&p.date<=date)
 return {lines,today,cash,bank,closing,bankEnd,counts,expenses,payments,pending}
}
export function ledger(v:View,lines:Line[],id:number){
 const opening=v.book!.entries.filter(a=>a.party===id).at(-1)
 const initial=opening?BigInt(opening.amount)*(opening.side==='Debit'?1n:-1n):0n
 let net=initial
 const rows=lines.filter(l=>l.party===id).map(l=>({...l,balance:net+=l.change}))
 return {initial,rows,net}
}
