import type {Invoice,TaxRule} from './sales'
export type Kind='Return'|'Cancel'|'Collect'|'Refund'
export type EntryInput={invoice:string,request:string,revision:number,kind:Kind,date:string,note:string,method:string,amount:string,quantities:string[],reverses?:string}
export type CreditLine={index:number,units:number,base:number,cg:number,sg:number,ig:number}
export type Entry={number:string,input:EntryInput,value:number,parts:CreditLine[],movements:number[],rounding:number,rule?:2,at?:string}
// Credit notes and refunds dated in the year after their invoice. Returned holds the units credited before that year.
export type Late={entries:Entry[],sales:{sale:Invoice,returned:number[]}[],billing?:Record<string,number>}
type Books={sales?:Invoice[],settlements?:Entry[],late?:Late}
export const followUps=(v:Books)=>[...(v.settlements||[]),...(v.late?.entries||[])]
export const saleIndex=(v:Books)=>new Map([...(v.sales||[]),...(v.late?.sales||[]).map(x=>x.sale)].map(s=>[s.number,s]))
export const returnedEarlier=(v:Books)=>new Map((v.late?.sales||[]).flatMap(x=>x.returned.map((q,i):[string,number]=>[x.sale.number+'/'+i,q])))
export const fiscalYear=(date:string)=>Number(date.slice(0,4))-(date.slice(5)<'04-01'?1:0)
export const units=(value:string)=>{
 if(!/^\d{1,9}(\.\d{1,3})?$/.test(value))throw Error('Use a positive quantity with up to three decimal places.')
 const [whole,d='']=value.split('.')
 return Number(whole+d.padEnd(3,'0'))
}
function portion(n:number,q:number,total:number){
 return Number((BigInt(n)*BigInt(q)*2n+BigInt(total))/(2n*BigInt(total)))
}
export function account(s:Invoice,entries:Entry[]){
 const history=entries.filter(e=>e.input.invoice===s.number)
 const returned=s.details.map(()=>0)
 const end=(s.draft.period+1)+'-03-31'
 let net=s.result.due,credited=0,march=net,late=0
 for(const e of history){
  net+=e.input.kind==='Refund'?e.value:-e.value
  if(e.parts.length)credited+=e.value
  if(e.input.date>end)late+=e.input.kind==='Refund'?-e.value:e.value
  else march=net
  for(const p of e.parts)returned[p.index]+=p.units
 }
 const left=s.draft.lines.map((l,i)=>units(l.quantity)-returned[i])
 const cancelled=history.some(e=>e.input.kind==='Cancel')
 const status=cancelled?'Cancelled':left.every(x=>!x)?'Returned':returned.some(x=>x>0)?'Part returned':net>0?(net<s.result.total?'Part paid':'Unpaid'):'Paid'
 // Credit that can still be refunded next year, including a refund already due on 31 March.
 late+=Math.max(0,-march)
 return {late,history,net,credited,returned,left,cancelled,status}
}
export function plan(s:Invoice,events:Entry[],a:EntryInput,nextYear=false,rule:TaxRule=2){
 const b=account(s,events),parts:CreditLine[]=[]
 if(a.invoice!==s.number||a.revision!==b.history.length)throw Error('Invoice changed. Review the current balance.')
 const after=fiscalYear(a.date)-s.draft.period
 if(a.date<(b.history.at(-1)?.input.date||s.draft.date)||after>(nextYear?1:0))throw Error('Choose a date from the latest entry through the end of this year.')
 // The unpaid balance moved into the next opening, so only goods and their credit can cross 31 March.
 if(after&&!['Return','Refund'].includes(a.kind))throw Error('Use the customer ledger for payments after 31 March. Return items to reverse this sale.')
 if(!a.note.trim())throw Error('Enter a reason or payment reference.')
 if(a.kind==='Collect'||a.kind==='Refund'){
  if(!['Cash','UPI','Card','Bank'].includes(a.method)||a.quantities.length||!/^\d{1,12}(\.\d{1,2})?$/.test(a.amount))throw Error('Enter a valid payment method and amount.')
  const [whole,d='']=a.amount.split('.'),value=Number(whole+d.padEnd(2,'0'))
  if(a.reverses){
   const wrong=b.history.find(e=>e.number===a.reverses)
   if(!wrong||after||fiscalYear(wrong.input.date)!==s.draft.period||wrong.input.reverses||!((wrong.input.kind==='Collect'&&a.kind==='Refund')||(wrong.input.kind==='Refund'&&a.kind==='Collect')))throw Error('Choose a payment or refund from this year to reverse.')
   if(b.history.some(e=>e.input.reverses===a.reverses))throw Error('This entry has already been reversed.')
   if(value!==wrong.value||a.method!==wrong.input.method)throw Error('The reversal must match the original amount and method.')
   return {value,parts,rounding:0}
  }
  if(!value||value>(after?b.late:a.kind==='Collect'?b.net:-b.net))throw Error('Amount exceeds the available balance or is zero.')
  return {value,parts,rounding:0}
 }
 if(a.method||a.amount||a.quantities.length!==s.details.length||b.cancelled)throw Error('Invalid reversal request.')
 if(a.kind==='Cancel'&&b.returned.some(Boolean))throw Error('An invoice with returns cannot be cancelled.')
 let raw=0,complete=true
 for(let i=0;i<s.details.length;i++){
  const q=units(a.quantities[i]),sold=units(s.draft.lines[i].quantity),old=b.returned[i]
  if(q>b.left[i])throw Error('Quantity exceeds the remaining sale.')
  if(q!==b.left[i])complete=false
  if(!q)continue
  const l=s.result.lines[i]
  // Rule 2 credits what was paid for these goods, less what earlier credit notes already gave back.
  // Rule 1 rounded value and tax separately, which could add a paisa.
  const before=b.history.flatMap(e=>e.parts).filter(p=>p.index===i)
  const part=(x:number,done:(p:CreditLine)=>number)=>portion(x,q+old,sold)-(rule===2?before.reduce((n,p)=>n+done(p),0):portion(x,old,sold))
  const cg=part(l.cg,p=>p.cg),sg=part(l.sg,p=>p.sg),ig=part(l.ig,p=>p.ig)
  const base=rule===2?part(l.base+l.cg+l.sg+l.ig,p=>p.base+p.cg+p.sg+p.ig)-cg-sg-ig:part(l.base,p=>p.base)
  if(Math.min(base,cg,sg,ig)<0)throw Error('This quantity is worth less than one paisa. Return more of it together.')
  const p={index:i,units:q,base,cg,sg,ig}
  parts.push(p);raw+=p.base+p.cg+p.sg+p.ig
 }
 if(!parts.length||a.kind==='Cancel'&&!complete)throw Error('Select quantities to return. Cancellation requires the entire sale.')
 const remaining=s.result.total-b.credited
 const value=complete?remaining:Math.min(raw,remaining)
 return {value,parts,rounding:value-raw}
}
