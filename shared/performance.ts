import type {View} from './types'
import {report,estimate,savedCost} from './reports'
import {units,followUps,saleIndex,returnedEarlier} from './settlement'

export function percent(n:bigint,d:bigint){
 if(d<=0n)return '—'
 const value=((n<0n?-n:n)*10000n+d/2n)/d
 return (n<0n&&value?'-':'')+value/100n+'.'+String(value%100n).padStart(2,'0')+'%'
}
type Product={sku:string,name:string,unit:string,category:string,quantity:bigint,base:bigint,cost:bigint,missing:number,archive:bigint,archiveQty:number,local:boolean}
type Village={name:string,sales:bigint,credits:bigint,count:number,customers:Set<number>,archive:bigint,net:bigint}
export function performanceData(v:View,month=''){
 const year=v.profile!.active!
 const local=report({...v,originals:[]},true),combined=report(v,true)
 const expenses=new Map<string,bigint>()
 for(const c of v.cash||[])if((c.undoes||c.kind)==='Expense'&&c.period===year){
  const key=c.date.slice(0,7)
  expenses.set(key,(expenses.get(key)||0n)+BigInt(c.amount)*(c.undoes?-1n:1n))
 }
 const months=Array.from({length:12},(_,i)=>{
  const dt=new Date(year,i+3,1),ym=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')
  const a=combined.periods.find(([m])=>m===ym)?.[1],b=local.periods.find(([m])=>m===ym)?.[1]
  const profit=b?estimate(b):0n,expense=expenses.get(ym)||0n
  return {ym,label:dt.toLocaleDateString('en-IN',{month:'short',year:'numeric'}),
   sales:a?a.sales-a.credits:0n,purchases:a?a.bills-a.returns:0n,credits:a?.credits||0n,
   collected:b?b.received-b.refund:0n,base:b?.base||0n,profit,expense,result:profit===null?null:profit-expense}
 })
 const inRange=(date:string)=>!month||date.slice(0,7)===month
 const people=new Map(v.book!.people.map(p=>[p.id,p]))
 const codes=new Map(v.book!.people.map(p=>[p.code,p.id]))
 const imported=new Set(v.masters?.details.filter(d=>d.kind==='party'&&d.period===year).map(d=>d.id))
 const villages=new Map<string,Village>()
 function village(id:number|null|undefined,amount:bigint,credit:boolean,archive=false){
  const person=people.get(id||0)
  const name=person?.village?.trim().replace(/\s+/g,' ').toUpperCase()||(!archive&&!id?'Walk-in':'Unassigned')
  const x=villages.get(name)||{name,sales:0n,credits:0n,count:0,customers:new Set<number>(),archive:0n,net:0n}
  if(credit)x.credits+=amount
  else{x.sales+=amount;x.count++;if(person)x.customers.add(person.id)}
  if(archive)x.archive+=credit?-amount:amount
  x.net=x.sales-x.credits
  villages.set(name,x)
 }
 const catalog=new Map(v.inventory!.products.map(p=>[p.sku,p]))
 const products=new Map<string,Product>()
 function product(sku:string,name:string,unit:string){
  const p=catalog.get(sku)
  const x=products.get(sku)||{sku,name:p?.name||name,unit:p?.unit||unit,category:p?.category||'Other',quantity:0n,base:0n,cost:0n,missing:0,archive:0n,archiveQty:0,local:false}
  products.set(sku,x)
  return x
 }
 const bills=saleIndex(v)
 const returned=returnedEarlier(v)
 for(const s of v.sales!)if(inRange(s.draft.date)){
  village(s.draft.party,BigInt(s.result.total),false)
  s.draft.lines.forEach((l,i)=>{
   const d=s.details[i],x=product(d.sku,d.name,d.unit),q=units(l.quantity)
   x.local=true;x.quantity+=BigInt(q);x.base+=BigInt(s.result.lines[i].base)
   const cost=savedCost(d.costRate,l.gst,q)
   if(cost===undefined)x.missing++
   else x.cost+=cost
  })
 }
 for(const e of followUps(v))if(e.input.kind==='Return'||e.input.kind==='Cancel'){
  const s=bills.get(e.input.invoice)!
  const include=inRange(e.input.date)
  if(include)village(s.draft.party,BigInt(e.value),true)
  for(const part of e.parts){
   const i=part.index,key=s.number+'/'+i,before=returned.get(key)||0
   returned.set(key,before+part.units)
   if(!include)continue
   const d=s.details[i],x=product(d.sku,d.name,d.unit),gst=s.draft.lines[i].gst
   x.local=true;x.quantity-=BigInt(part.units);x.base-=BigInt(part.base)
   const a=savedCost(d.costRate,gst,before),b=savedCost(d.costRate,gst,before+part.units)
   if(a===undefined||b===undefined)x.missing++
   else x.cost-=b-a
  }
 }
 for(const d of v.originals||[])if(inRange(d.date)&&(d.type==='SV'||d.type==='SR')){
  const id=codes.get(d.accountCode||''),sign=d.type==='SV'?1n:-1n
  village(id&&imported.has(id)?id:undefined,d.amount,sign<0n,true)
  for(const l of d.details){
   const x=product(l.sku||'','Unassigned SKU','')
   x.archive+=sign*l.amount
   if(l.sku&&Number.isFinite(+l.qty))x.archiveQty+=Number(sign)*Math.round(Math.abs(+l.qty)*1000)
  }
 }
 const selected=months.filter(m=>!month||m.ym===month)
 const sum=(key:'sales'|'purchases'|'base'|'collected'|'credits'|'expense')=>selected.reduce((n,m)=>n+m[key],0n)
 const profit=selected.some(m=>m.profit===null)?null:selected.reduce((n,m)=>n+(m.profit||0n),0n)
 const expense=sum('expense')
 return {months,products:[...products.values()].sort((a,b)=>Number(b.base-a.base)||Number(b.archive-a.archive)),
  villages:[...villages.values()].sort((a,b)=>Number(b.net-a.net)),sales:sum('sales'),purchases:sum('purchases'),credits:sum('credits'),
  collected:sum('collected'),base:sum('base'),profit,expense,result:profit===null?null:profit-expense}
}
