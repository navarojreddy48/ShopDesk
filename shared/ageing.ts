import type {View} from './types'
import {journal} from './cash'

// Group linked payments with their bill, then offset unassigned credits oldest first.
export function ageing(v:View,asOf:string,annualBps=0,grace=0){
 const start=v.profile!.active+'-04-01'
 const groups=new Map<number,Map<string,{day:string,n:bigint}>>()
 function add(id:number,key:string,day:string,n:bigint){
  if(!groups.has(id))groups.set(id,new Map())
  const lines=groups.get(id)!,old=lines.get(key)
  lines.set(key,{day:old?.day||day,n:(old?.n||0n)+n})
 }
 const opening=new Map(v.book!.entries.map(e=>[e.party,e]))
 for(const [id,e] of opening){
  // A carried opening keeps the dates of the bills behind it.
  const carried=v.openingItems?.[id]
  if(carried?.items.length&&carried.revision===e.revision)carried.items.forEach(([day,n],i)=>add(id,'opening'+i,day,BigInt(n)))
  else add(id,'opening',start,BigInt(e.amount)*(e.side==='Debit'?1n:-1n))
 }
 let i=0
 for(const row of journal(v,asOf).lines){
  if(!row.party||row.date>asOf||!row.change)continue
  add(row.party,row.link||'row'+i++,row.date,row.change)
 }
 return v.book!.people.flatMap(p=>{
  const lines=Array.from(groups.get(p.id)?.values()||[]).sort((a,b)=>b.day.localeCompare(a.day))
  const net=lines.reduce((n,l)=>n+l.n,0n)
  if(!net)return []
  const sign=net>0n?1n:-1n,buckets=[0n,0n,0n,0n]
  let left=net*sign,weighted=0n
  const items:[string,bigint][]=[]
  for(const l of lines){
   if(l.n*sign<=0n||!left)continue
   const n=l.n*sign<left?l.n*sign:left
   const days=Math.max(0,Math.floor((Date.parse(asOf)-Date.parse(l.day))/86400000))
   buckets[days<=30?0:days<=60?1:days<=90?2:3]+=n
   if(sign>0n)weighted+=n*BigInt(Math.max(0,days-grace))
   items.push([l.day,n*sign]);left-=n
  }
  return [{p,net,items,buckets,interest:(weighted*BigInt(annualBps)+1825000n)/3650000n}]
 })
}
