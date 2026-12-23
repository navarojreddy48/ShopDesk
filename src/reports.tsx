import {analysisTabs,Analysis} from './performance'
import {Heading} from './output'
import {useState,useMemo} from 'react'
import type {View} from '../shared/types'
import {report,estimate} from '../shared/reports'
import {money} from '../shared/payables'
import {balances,expiry} from './inventory'

const tabs=['Sales','Purchase summary','Stock & expiry','Outstanding','Gross profit',...analysisTabs]
export function Grid({heads,rows}:{heads:string[],rows:string[][]}){
 return rows.length?<div className="stocktable"><table><thead><tr>{heads.map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>:<p>No records to show.</p>
}
export function Reports({v,compact=false,initial=0,initialMonth=''}:{v:View,compact?:boolean,initial?:number,initialMonth?:string}){
 const [tab,set]=useState(initial),[monthly,group]=useState(true),[urgent,filter]=useState(false)
 const year=v.profile?.active
 const data=useMemo(()=>year?report(v,monthly):null,[year,v,monthly])
 if(!data)return compact?null:<article>Choose a financial year in Business to view reports.</article>
 const {total:t,periods,walkIn}=data
 const cards=[['Net sales',t.sales-t.credits],['Net purchases',t.bills-t.returns],['Estimated gross profit',estimate(t)]] as const
 const overview=<article><h3>Financial year {year} / {year!+1}</h3><div className="counts">{cards.map(([label,value])=><section key={label}>{label}<b>{value===null?'Cost missing':money(value)}</b></section>)}</div>
 <p>Sales include tax and rounding. Profit uses purchase rates saved when sales were posted and excludes sales tax and operating expenses.</p></article>
 if(compact)return overview
 const period=monthly?'Month':'Day'
 const grid=(labels:string[],values:(r:typeof t)=>string[])=><Grid heads={[period,...labels]} rows={[...periods.filter(([,r])=>values(r).some(x=>x!==money(0n))).map(([key,r])=>[key,...values(r)]),['Year total',...values(t)]]}/>
 const profit=(r:typeof t)=>{
  const result=estimate(r)
  return [money(r.base),result===null?'Unavailable':money(r.base-result),result===null?'Unavailable':money(result)]
 }
 const stock=v.inventory!,{lots,items}=balances(stock)
 const products=new Map(stock.products.map(p=>[p.id,p]))
 return <div className="reports saleCopy"><Heading title={v.shop+' / '+tabs[tab]+' / '+year+'-'+(year!+1)+(tab===2&&urgent?' / Expired or due in 30 days':'')}/>{tab<5&&overview}
 {tab<5&&!!v.originals?.length&&<p>Sales include original invoices. Purchase receipts without bills have no purchase value. Payment and outstanding figures cover ShopDesk activity only. Historical tax and cost splits are excluded.</p>}
 <article><div className="actions">{tabs.map((name,i)=><button key={name} aria-pressed={tab===i} className={tab===i?'':'secondary'} onClick={()=>set(i)}>{name}</button>)}</div>
 {tab>=5&&<Analysis key={tab} v={v} index={tab-5} initialMonth={initialMonth}/>}
 {[0,1,4].includes(tab)&&<div className="actions"><h3>{tabs[tab]} by {period.toLowerCase()}</h3><button className="secondary" onClick={()=>group(!monthly)}>{monthly?'Show daily':'Show monthly'}</button></div>}
 {tab===0&&<>{grid(['Invoiced','Credits & voids','Net sales','Received','Refunded'],r=>[r.sales,r.credits,r.sales-r.credits,r.received,r.refund].map(money))}
 <p>Received includes payments at checkout and later collections. Credits and payments appear on their own entry dates.</p></>}
 {tab===1&&<>{grid(['Bills','Returns','Net purchases','Payments'],r=>[r.bills,r.returns,r.bills-r.returns,r.paid].map(money))}<p>Goods receipts affect stock. Purchases count when billed.</p></>}
 {tab===2&&<><div className="actions"><h3>Batch stock</h3><button className="secondary" onClick={()=>filter(!urgent)}>{urgent?'Show all batches':'Expired or due in 30 days'}</button></div>
 <Grid heads={['Product','Batch','On hand','Expiry','Status']} rows={stock.lots.filter(b=>!urgent||((lots.get(b.id)||0)>0&&['Expired','Due within 30 days'].includes(expiry(b.expiry)))).sort((a,b)=>(a.expiry||'Z').localeCompare(b.expiry||'Z')).map(b=>{
 const p=products.get(b.product)!
 return [p.sku+' / '+p.name,b.number,(lots.get(b.id)||0)/1000+' '+p.unit,b.expiry||'—',expiry(b.expiry)]
 })}/>
 <h3>At or below minimum stock</h3><Grid heads={['Product','On hand','Minimum']} rows={stock.products.filter(p=>(items.get(p.id)||0)<=p.minimum).map(p=>[p.sku+' / '+p.name,(items.get(p.id)||0)/1000+' '+p.unit,p.minimum/1000+' '+p.unit])}/></>}
 {tab===3&&<><p>Positive amounts are owed to the shop. Negative amounts are owed by the shop. Combined accounts use one opening balance.</p>
 {['Customers and farmers','Supplier balances','Combined accounts'].map((name,i)=>{
 const list=data.balances.filter(a=>a.net!==0n&&(['Both','FarmerSupplier'].includes(a.p.kind)?2:a.p.kind==='Supplier'?1:0)===i)
 const sum=list.reduce((n,a)=>n+a.net,0n)
 return <section key={name}><h3>{name} · {money(sum)}</h3><Grid heads={['Account','Opening','Sales balance','Purchase effect','Net']} rows={list.map(a=>[a.p.code+' / '+a.p.name,money(a.opening),money(a.sales),money(-a.purchases),money(a.net)])}/></section>
 })}
 {walkIn!==0n&&<p>Walk-in balance {money(walkIn)}</p>}</>}
 {tab===4&&<>{grid(['Net sales before tax','Estimated cost','Estimated gross profit'],profit)}<p>Cost excludes GST and uses the purchase rate saved on each sale line. Returns reverse the original cost. Missing costs and archive-only sales make the affected estimate unavailable.</p></>}
 </article></div>
}
