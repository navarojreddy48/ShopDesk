import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import type {View} from '../shared/types'
import {collectionPlan} from '../shared/collection'
import {postCash} from './cash'
import {Notice} from './inventory'
import {writeEvent} from './settlement'

const inputSchema=z.strictObject({
 kind:z.literal('Collection'),request:z.string().uuid(),period:z.number().int(),customer:z.number().int().positive(),date:z.iso.date(),
 method:z.enum(['Cash','UPI','Card','Bank']),amount:z.number().int().positive().max(999999999999),
 parts:z.array(z.strictObject({invoice:z.string(),revision:z.number().int(),value:z.number().int().positive()})),
 note:z.string().trim().max(60)
})
export function collect(db:DatabaseSync,input:unknown,v:View){
 const a=inputSchema.parse(input)
 if(!db.isTransaction||a.period!==v.profile?.active||a.date<a.period+'-04-01'||a.date>(a.period+1)+'-03-31')throw new Notice('Check the selected year and payment date.')
 const p=v.book!.people.find(p=>p.id===a.customer&&p.kind!=='Supplier')
 if(!p)throw new Notice('Select a customer in this year.')
 if(db.prepare('SELECT request FROM cash_entries WHERE request=? UNION ALL SELECT request FROM sale_events WHERE request=?').get(a.request,a.request))throw new Notice('Collection already recorded.')
 const plan=collectionPlan(v,p.id,a.date,a.amount)
 if(a.amount>plan.limit||!isDeepStrictEqual(plan.parts,a.parts))throw new Notice('Balance changed. Review the payment again.')
 const note='Collection '+a.request+' / '+a.method+' '+a.note
 for(const [i,part] of plan.parts.entries()){
  const request=i?randomUUID():a.request
  if(part.invoice)writeEvent(db,{invoice:part.invoice,revision:part.revision,request,date:a.date,kind:'Collect',method:a.method,note,amount:(part.value/100).toFixed(2),quantities:[]})
  else postCash(db,{request,period:a.period,date:a.date,customer:p.id,kind:'Other receipt',account:a.method==='Cash'?'Cash':'Bank',amount:part.value,note,payment:null},false,true)
 }
 return 'Collection '+p.code+' · '+a.method+' · '+(a.amount/100).toFixed(2)+' · '+a.date
}
