import {IndianRupee,Truck,Wallet,ArrowDownLeft,Eye,EyeOff,PauseCircle,Boxes,CalendarClock,ArrowUpRight} from 'lucide-react'
import {useMemo,useState} from 'react'
import type {View} from '../shared/types'
import {money} from '../shared/payables'
import {shortcuts} from '../shared/history'
import {report,estimate} from '../shared/reports'

import {balances} from './inventory'
import {printedBatch} from '../shared/stockFlow'

function profitPeriods(v:View,day:string){
 const sums=new Map<string,bigint|null>()
 const local={...v,originals:[]}
 const monthly=report(local,true)
 sums.set('year',estimate(monthly.total))
 for(const [key,row] of monthly.periods)sums.set(key,estimate(row))
 const today=report(local,false).periods.find(([key])=>key===day)
 if(today)sums.set(day,estimate(today[1]))
 return sums
}
function held(year:number){
 try{
  const raw=window.entryDraft?.(year+'/held','summary')
  if(!raw)return null
  return Object.entries(JSON.parse(raw) as Record<string,number>).map(([key,count])=>{
   const [,type]=key.split('/')
   const route=key.startsWith('purchase/')?(type==='all'?'Purchases':type+' Purchase'):
    Object.keys(shortcuts).find(x=>shortcuts[x]===type)||'Point of sale'
   return {route,count}
  })
 }catch{return null}
}
export function DashboardStats({v,day,active,months,payable,go,due,monthly,annual}:{annual:ReturnType<typeof report>['total'],due:bigint,monthly?:{s:bigint,p:bigint},v:View,day:string,active:boolean,months:{ym:string,name:string}[],payable:bigint,go:(route:string)=>void}){
 const year=v.profile!.active!
 const [visible,set]=useState(()=>{try{return localStorage.getItem('dashboardProfit')==='yes'}catch{return false}})
 const drafts=useMemo(()=>held(year),[year,v])
 const data=useMemo(()=>report(v,false).periods.find(([d])=>d===day)?.[1],[v,day])
 const amounts=useMemo(()=>visible?profitPeriods(v,day):new Map<string,bigint|null>(),[v,visible,day])
 const profit=amounts.get(active?day:'year')
 const [query,search]=useState('')
 const [filter,choose]=useState('All')
 const match=(text:string)=>text.toLowerCase().includes(query.toLowerCase().trim())
 const scale=Math.max(1,...months.map(m=>Math.abs(Number(amounts.get(m.ym)||0))))
 const stock=v.inventory!,{items,lots}=balances(stock)
 const low=stock.products.filter(p=>(items.get(p.id)||0)<=p.minimum)
 const cutoff=new Date(Date.parse(day)+30*86400000).toISOString().slice(0,10)
 const expiry=stock.lots.filter(b=>b.expiry&&b.expiry<=cutoff&&(lots.get(b.id)||0)>0).sort((a,b)=>a.expiry.localeCompare(b.expiry))
 const names=new Map(stock.products.map(p=>[p.id,p.name]))
 const filtered=low.filter(p=>match(p.name+' '+p.sku)&&
  (filter==='All'||(filter==='Zero stock'?(items.get(p.id)||0)===0:filter==='Negative'?(items.get(p.id)||0)<0:(items.get(p.id)||0)>0)))
 const cards=[
  {label:active?"Today's sales":"Net sales · FY",value:active?money((data?.sales||0n)-(data?.credits||0n)):money(annual.sales-annual.credits),icon:IndianRupee,detail:active?'This month':'Returns & credits',total:monthly?money(monthly.s):money(annual.credits)},
  {label:active?"Today's purchases":"Net purchases · FY",value:active?money((data?.bills||0n)-(data?.returns||0n)):money(annual.bills-annual.returns),icon:Truck,detail:active?'This month':'Returns',total:monthly?money(monthly.p):money(annual.returns)},
  {label:active?"Today's collections":"Collections · FY",value:active?money(data?.received||0n):money(annual.received),icon:ArrowDownLeft,detail:'Est. profit',total:!visible?'••••':profit===null?'Cost missing':money(profit||0n)},
  {label:'Receivables',value:money(due),icon:Wallet,detail:'Payables',total:money(payable)}
 ]
 return <section className="operations">
 <div className="metrics">{cards.map(({label,value,icon:Icon,detail,total},i)=><article key={label}>
 <div className="metricTitle"><Icon size={17}/>{label}</div><strong>{value}</strong>
 <div className="metricFoot">{detail}<b>{total}</b>{i===2&&<button aria-label={visible?'Hide profit':'Show profit'} title={visible?'Hide profit':'Show profit'} onClick={()=>{
  set(!visible);try{localStorage.setItem('dashboardProfit',visible?'no':'yes')}catch{}
 }}>{visible?<EyeOff size={16}/>:<Eye size={16}/>}</button>}</div></article>)}</div>
 <div className="workAlerts">
 <details name="queue"><summary><PauseCircle size={17}/>Held bills · {drafts?drafts.reduce((n,x)=>n+x.count,0):'Unavailable'}</summary>
 {drafts?.map(x=><button key={x.route} className="secondary" onClick={()=>go(x.route)}>{x.route} · {x.count}</button>)}
 <p>{drafts?.length?'Open the entry and choose Held bills.':'No held bills available.'}</p></details>
 <details name="queue"><summary><Boxes size={17}/>Low stock · {low.length}</summary>
 <div className="filterStock"><input type="search" aria-label="Search low stock" placeholder="Product or SKU" value={query} onChange={e=>search(e.target.value)}/>
 <select aria-label="Stock level" value={filter} onChange={e=>choose(e.target.value)}>{['All','Zero stock','Negative','Positive'].map(x=><option key={x}>{x}</option>)}</select></div>
 {!filtered.length&&<p>No matching products.</p>}{filtered.map(p=><div key={p.id}><b>{p.name}</b> · {p.sku}<br/>{(items.get(p.id)||0)/1000} {p.unit} on hand · Minimum {p.minimum/1000}</div>)}
 <button className="secondary" onClick={()=>go('Inventory')}>Open inventory</button></details>
 <details name="queue"><summary><CalendarClock size={17}/>Expired or due in 30 days · {expiry.length}</summary>{!expiry.length&&<p>No stocked batches due.</p>}{expiry.map(b=><div key={b.id}><b>{names.get(b.product)}</b> {printedBatch(b.number)}<br/>{b.expiry<day?'Expired':'Expires'} {b.expiry.split('-').reverse().join('-')}</div>)}<button className="secondary" onClick={()=>go('Inventory')}>Review 90-day alerts in Inventory</button></details>
 <button className="secondary" onClick={()=>go('Cash book')}>Accounts and collections <ArrowUpRight size={16}/></button>
 </div>
 <small>Collections include checkout payments and previous dues. Balances exclude archive-only bills.</small>
 {visible&&<article className="profitTrend"><h3>Monthly estimated gross profit</h3><small>ShopDesk sales only. Uses the purchase rate saved at sale. Earlier bills without a saved cost are marked Cost missing.</small>
 <div className="profitMonths">{months.map(m=>{
  const n=amounts.get(m.ym),value=n===null?'Missing cost':money(n||0n)
  return <div key={m.ym} title={m.ym+' · '+value}><div className="profitPlot"><i style={{height:Math.abs(Number(n||0))/scale*48+'%',...(Number(n)<0?{top:'50%',background:'#be3b36'}:{bottom:'50%'})}}/></div>
  <b>{m.name}</b><small>{value}</small></div>
 })}</div><small>ShopDesk sales less returns, excluding GST, at current purchase rates. Archive-only sales and operating expenses are excluded.</small></article>}
 </section>
}
