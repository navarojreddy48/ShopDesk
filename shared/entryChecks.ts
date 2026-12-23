import type {View} from './types'
import type {Draft} from './sales'
import {savedCost} from './reports'

// Gross margin is a percentage of selling price. Round upward to a whole paise.
export function suggestRate(amount:bigint|undefined,quantity:string,margin:string){
 if(!amount||amount<=0n||!/^\d{1,9}(\.\d{1,3})?$/.test(quantity)||!/^\d{1,2}(\.\d{1,2})?$/.test(margin))return ''
 const units=BigInt(Math.round(+quantity*1000))
 if(!units)return ''
 const denominator=units*(10000n-BigInt(Math.round(+margin*100)))
 const cents=(amount*10000000n+denominator-1n)/denominator
 return cents>99999999999n?'':(Number(cents)/100).toFixed(2)
}
export function belowCost(rate:string|undefined,quantity:string,gst:string,base:number){
 const cost=savedCost(rate,gst,Math.round(Number(quantity)*1000))
 return cost!==undefined&&cost>BigInt(base)
}

type Item={product:number,quantity:string}
function signature(items:Item[]){
 const totals=new Map<number,bigint>()
 for(const x of items){
  if(!x.product||!(+x.quantity>0)||!Number.isFinite(+x.quantity))return ''
  totals.set(x.product,(totals.get(x.product)||0n)+BigInt(Math.round(+x.quantity*1000)))
 }
 return Array.from(totals).sort(([a],[b])=>a-b).map(([p,q])=>p+'/'+q).join(',')
}
export function repeatSale(v:View,d:Draft,total:number){
 const lots=new Map(v.inventory!.lots.map(l=>[l.id,l.product]))
 const key=(bill:Draft)=>signature(bill.lines.map(l=>({product:lots.get(l.lot)||0,quantity:l.quantity})))
 const input=key(d)
 if(!input)return
 const cancelled=new Set(v.settlements?.filter(e=>e.input.kind==='Cancel').map(e=>e.input.invoice))
 return v.sales?.find(s=>s.draft.period===d.period&&s.draft.party===d.party&&s.draft.date===d.date&&
  s.draft.request!==d.request&&!cancelled.has(s.number)&&s.result.total===total&&key(s.draft)===input)?.number
}
export function purchaseMatch(v:View,party:number,period:number,date:string,ref:string,request:string,items:Item[],total:bigint){
 const bills=v.purchases!.docs.filter(b=>b.party===party&&b.period===period&&b.kind==='Bill'&&b.request!==request)
 const clean=(s:string)=>s.trim().toUpperCase()
 const exact=bills.find(b=>clean(b.ref)===clean(ref))
 if(exact)return {ref:exact.ref,exact:true}
 const compact=(s:string)=>clean(s).replace(/[\s./_-]/g,'')
 const similar=bills.find(b=>compact(ref)&&compact(b.ref)===compact(ref))
 if(similar)return {ref:similar.ref,exact:false}
 const input=signature(items)
 if(!input||!total)return
 const lots=new Map(v.inventory!.lots.map(l=>[l.id,l.product]))
 const grouped=new Map<number,NonNullable<View['purchases']>['lines']>()
 for(const line of v.purchases!.lines){
  if(!grouped.has(line.document))grouped.set(line.document,[])
  grouped.get(line.document)!.push(line)
 }
 for(const b of bills)if(b.date===date){
  const lines=grouped.get(b.id)||[]
  if(lines.reduce((sum,l)=>sum+BigInt(l.amount),0n)===total&&
    signature(lines.map(l=>({product:lots.get(l.lot!)||0,quantity:String(l.quantity/1000)})))===input)return {ref:b.ref,exact:false}
 }
}

export function futureDate(date:string,now=new Date()){
 const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
 return !!date&&date>today
}
