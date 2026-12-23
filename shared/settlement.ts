import type {Invoice} from './sales'
export type Kind='Return'|'Cancel'|'Collect'|'Refund'
export type EntryInput={invoice:string,request:string,revision:number,kind:Kind,date:string,note:string,method:string,amount:string,quantities:string[]}
export type CreditLine={index:number,units:number,base:number,cg:number,sg:number,ig:number}
export type Entry={number:string,input:EntryInput,value:number,parts:CreditLine[],movements:number[],rounding:number}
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
 let net=s.result.due,credited=0
 for(const e of history){
  net+=e.input.kind==='Refund'?e.value:-e.value
  if(e.parts.length)credited+=e.value
  for(const p of e.parts)returned[p.index]+=p.units
 }
 const left=s.draft.lines.map((l,i)=>units(l.quantity)-returned[i])
 const cancelled=history.some(e=>e.input.kind==='Cancel')
 const status=cancelled?'Cancelled':left.every(x=>!x)?'Returned':returned.some(x=>x>0)?'Part returned':net>0?'Unpaid':'Paid'
 return {history,net,credited,returned,left,cancelled,status}
}
export function plan(s:Invoice,events:Entry[],a:EntryInput){
 const b=account(s,events),parts:CreditLine[]=[]
 if(a.invoice!==s.number||a.revision!==b.history.length)throw Error('Invoice changed. Review the current balance.')
 if(a.date<(b.history.at(-1)?.input.date||s.draft.date)||a.date>(s.draft.period+1)+'-03-31')throw Error('Choose a date from the latest entry through the end of this year.')
 if(!a.note.trim())throw Error('Enter a reason or payment reference.')
 if(a.kind==='Collect'||a.kind==='Refund'){
  if(!['Cash','UPI','Card','Bank'].includes(a.method)||a.quantities.length||!/^\d{1,12}(\.\d{1,2})?$/.test(a.amount))throw Error('Enter a valid payment method and amount.')
  const [whole,d='']=a.amount.split('.'),value=Number(whole+d.padEnd(2,'0'))
  if(!value||value>(a.kind==='Collect'?b.net:-b.net))throw Error('Amount exceeds the available balance or is zero.')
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
  const part=(x:number)=>portion(x,q+old,sold)-portion(x,old,sold)
  const p={index:i,units:q,base:part(l.base),cg:part(l.cg),sg:part(l.sg),ig:part(l.ig)}
  parts.push(p);raw+=p.base+p.cg+p.sg+p.ig
 }
 if(!parts.length||a.kind==='Cancel'&&!complete)throw Error('Select quantities to return. Cancellation requires the entire sale.')
 const remaining=s.result.total-b.credited
 const value=complete?remaining:Math.min(raw,remaining)
 return {value,parts,rounding:value-raw}
}
