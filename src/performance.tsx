import {useMemo,useState} from 'react'
import {ArrowUpRight,ChartColumn,MapPin,Package,TrendingUp} from 'lucide-react'
import {money} from '../shared/payables'
import {performanceData,percent} from '../shared/performance'
import {journal} from '../shared/cash'
import type {View} from '../shared/types'

export const analysisTabs=['Product profitability','Village sales','Monthly comparison','Financial performance']
type Data=ReturnType<typeof performanceData>
const amount=(n:bigint|null)=>n===null?'Cost missing':money(n)
const margin=(n:bigint|null,d:bigint)=>n===null?'—':percent(n,d)
const variation=(n:bigint,previous?:bigint)=>previous===undefined||previous<=0n?'—':(n>previous?'+':'')+percent(n-previous,previous)
function Table({heads,rows}:{heads:string[],rows:string[][]}){
 return rows.length?<div className="stocktable analysisGrid"><table><thead><tr>{heads.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>
 {rows.map((r,i)=><tr key={i}>{r.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>:<p>No matching activity for this period.</p>
}
function Period({data,month,change}:{data:Data,month:string,change:(m:string)=>void}){
 return <select aria-label="Analysis period" value={month} onChange={e=>change(e.target.value)}><option value="">Full financial year</option>{data.months.map(m=><option key={m.ym} value={m.ym}>{m.label}</option>)}</select>
}
function Compare({months,initial}:{months:Data['months'],initial:string}){
 const current=new Date(),now=current.getFullYear()+'-'+String(current.getMonth()+1).padStart(2,'0')
 const index=months.findIndex(x=>x.ym===(initial||now))
 const last=months.reduce((i,m,k)=>m.sales||m.purchases||m.credits||m.expense||m.collected?k:i,11)
 const [left,first]=useState(Math.max(0,(index<0?last:index)-1)),[right,second]=useState(index<0?last:index)
 const a=months[left],b=months[right]
 const choose=(label:string,n:number,set:(i:number)=>void)=><label>{label}<select aria-label={label} value={n} onChange={e=>set(Number(e.target.value))}>{months.map((m,i)=><option key={m.ym} value={i}>{m.label}</option>)}</select></label>
 return <>
 <div className="actions outputTools">{choose('Base month',left,first)}{choose('Comparison month',right,second)}</div>
 <h3>{a.label} compared with {b.label}</h3>
 <Table heads={['Measure',a.label,b.label,'Difference','Change']} rows={([['Net sales','sales'],['Net purchases','purchases'],['Net collections','collected'],['Gross profit','profit'],['Expenses','expense'],['After expenses','result']] as const).map(([name,k])=>{
  const l=a[k],r=b[k]
  return [name,amount(l),amount(r),l===null||r===null?'—':money(r-l),l===null||r===null?'—':variation(r,l)]
 })}/>
 <h3>Financial year trend</h3>
 <p>Monthly changes compare consecutive months. Current and future months show only posted amounts. A dash means no positive comparison base.</p>
 </>
}
export function Analysis({v,index,initialMonth}:{v:View,index:number,initialMonth:string}){
 const [period,change]=useState(initialMonth),[query,search]=useState(''),[category,filter]=useState(''),[sort,order]=useState('Sales')
 const month=index===2?'':period
 const a=useMemo(()=>performanceData(v,month),[v,month])
 const match=(s:string)=>s.toLowerCase().includes(query.trim().toLowerCase())
 const products=a.products.filter(p=>match(p.name+' '+p.sku)&&(!category||p.category===category))
 const profit=(p:Data['products'][number])=>!p.local||p.missing?null:p.base-p.cost
 if(sort!=='Sales')products.sort((x,y)=>{
  const l=profit(x),r=profit(y)
  return l===null?Number(r!==null):r===null?-1:Number(l-r)*(sort==='Profit'?-1:1)
 })
 const totals=products.reduce((x,p)=>({base:x.base+p.base,cost:x.cost+p.cost,missing:x.missing+p.missing,archive:x.archive+p.archive}),{base:0n,cost:0n,missing:0,archive:0n})
 const villages=a.villages.filter(x=>match(x.name))
 const title=a.months.find(m=>m.ym===month)?.label||'Full financial year'
 return <section className="advancedReport">
 <div className="actions outputTools">
 {index!==2&&<Period data={a} month={month} change={change}/>}
 {index<2&&<input type="search" placeholder={index?'Find village':'Product or SKU'} value={query} onChange={e=>search(e.target.value)}/>}
 {index===0&&<><select value={category} aria-label="Product category" onChange={e=>filter(e.target.value)}><option value="">All categories</option>{['Fertilizer','Pesticide','Seed','Other'].map(c=><option key={c}>{c}</option>)}</select>
 <select aria-label="Order products" value={sort} onChange={e=>order(e.target.value)}><option value="Sales">Highest sales</option><option value="Profit">Highest profit</option><option value="Loss">Lowest profit</option></select></>}
 </div>
 <h3>{analysisTabs[index]} · {title}{category&&' · '+category}{query&&' · '+query}</h3>
 {index===0&&<>
 <div className="counts"><section>ShopDesk sales before GST<b>{money(totals.base)}</b></section><section>Estimated gross profit<b>{totals.missing?'Cost missing':products.some(p=>p.local)?money(totals.base-totals.cost):'—'}</b></section><section>Original line amounts<b>{money(totals.archive)}</b></section></div>
 <p>ShopDesk figures exclude GST and use saved purchase rates. Quantities and costs reverse on the return date. Original line amounts are separate and may exclude bill adjustments.</p>
 <Table heads={['Product / SKU','Net quantity','Sales before GST','Cost','Gross profit','Margin','Original quantity','Original amount']} rows={products.map(p=>[
 p.name+' / '+p.sku,p.local?String(Number(p.quantity)/1000)+' '+p.unit:'—',p.local?money(p.base):'—',
 p.local?amount(p.missing?null:p.cost):'—',p.local?amount(profit(p)):'—',margin(profit(p),p.base),
 p.archiveQty?p.archiveQty/1000+' '+p.unit:'—',money(p.archive)])}/>
 </>}
 {index===1&&<>
 <p>Uses the current village on each linked account. Unlinked archive documents are unassigned. Sales include GST and rounding.</p>
 <Table heads={['Village','Customers','Bills','Invoiced','Returns / voids','Net sales','Of which original','Share']} rows={villages.map(x=>[x.name,String(x.customers.size),String(x.count),money(x.sales),money(x.credits),money(x.net),money(x.archive),percent(x.net,a.sales)])}/>
 <h3>Selected village sales · {money(villages.reduce((sum,x)=>sum+x.net,0n))}</h3></>}
 {index===2&&<>
 <Compare months={a.months} initial={initialMonth}/>
 <p>Sales and purchases include originals. Collections are net of refunds.</p>
 <Table heads={['Month','Net sales','Sales change','Net purchases','Purchase change','Collected','Expenses','Gross profit','After expenses']} rows={a.months.map((m,i)=>[m.label,money(m.sales),variation(m.sales,a.months[i-1]?.sales),money(m.purchases),variation(m.purchases,a.months[i-1]?.purchases),money(m.collected),money(m.expense),amount(m.profit),amount(m.result)])}/></>}
 {index>=2&&<p>Profit and collections cover ShopDesk entries only. Missing purchase costs prevent an estimate. Expenses include posted expense vouchers only.</p>}
 {index===3&&<>
 <div className="counts"><section>Net sales incl. originals<b>{money(a.sales)}</b></section><section>ShopDesk gross profit<b>{amount(a.profit)}</b></section><section>After expenses<b>{amount(a.result)}</b></section></div>
 <Table heads={['Measure','Value']} rows={[
 ['Sales before returns, including GST',money(a.sales+a.credits)],['Returns and cancellations',money(a.credits)],['Net purchases including originals',money(a.purchases)],
 ['ShopDesk collections less refunds',money(a.collected)],['ShopDesk net sales before GST',money(a.base)],['Estimated cost of goods sold',amount(a.profit===null?null:a.base-a.profit)],
 ['Gross margin',margin(a.profit,a.base)],['Recorded expenses',money(a.expense)],['Margin after recorded expenses',margin(a.result,a.base)]]}/>
 <p>The estimate after expenses is for management review. It excludes unrecorded costs, tax adjustments and archive-only profit.</p></>}
 </section>
}

export function Highlights({v,day,open}:{v:View,day:string,open:(i:number,month:string)=>void}){
 const year=v.profile!.active!,end=(year+1)+'-03-31'
 const [month,change]=useState(day>=year+'-04-01'&&day<=end?day.slice(0,7):'')
 const a=useMemo(()=>performanceData(v,month),[v,month])
 const i=a.months.findIndex(m=>m.ym===month),prev=a.months[i-1]
 const best=a.months.filter(m=>m.sales>0n).sort((x,y)=>Number(y.sales-x.sales))[0]
 const closingDate=month?new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10):end
 const through=closingDate<day?closingDate:day<year+'-04-01'?year+'-04-01':day
 const cash=useMemo(()=>journal(v,through),[v,through])
 const icons=[Package,MapPin,ChartColumn,TrendingUp]
 const lead=a.products.find(p=>p.local&&p.base>0n)
 const archived=lead?undefined:a.products.find(p=>p.archive>0n)
 const village=a.villages.find(x=>x.net>0n&&!['Unassigned','Walk-in'].includes(x.name))
 return <section className="businessPulse">
 <div className="pulseHeader"><div><small>BUSINESS PERFORMANCE</small><h3>{i<0?'Financial year':a.months[i].label} · {money(a.sales)} net sales</h3></div><Period data={a} month={month} change={change}/></div>
 <div className="pulseGrid">{analysisTabs.map((t,k)=>{
 const Icon=icons[k]
 const labels=[lead?.name||archived?.name||'No sales',village?.name||'No linked village',i<0?best?.label||'No sales':variation(a.sales,prev?.sales),money(cash.closing)]
 const detail=[lead?money(lead.base)+' before GST':archived?money(archived.archive)+' original lines':'ShopDesk products',village?money(village.net)+' net sales':'Village sales',i<0?'Highest net sales':prev?'Sales vs '+prev.label:'First month of FY','Cash through '+through]
 return <button aria-label={t} key={t} onClick={()=>open(k,month)}><span><Icon size={16}/>{t}<ArrowUpRight size={15}/></span><strong title={labels[k]}>{labels[k]}</strong><small>{detail[k]}</small></button>
 })}</div>{!!cash.pending.length&&<p>Cash is provisional until supplier payment methods are assigned.</p>}
 </section>
}
