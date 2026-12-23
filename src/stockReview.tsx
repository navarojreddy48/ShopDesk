import {showDate} from '../shared/dates'
import {useMemo,useState} from 'react'
import type {Command,View} from '../shared/types'
import {stockReview} from '../shared/stockReview'
import {Heading} from './output'
import {money} from '../shared/payables'

const tabs=['Stock management','Expiry alerts','Dead stock','Reorder suggestions','Physical count']
const qty=(n:number)=>String(n/1000)
type Count={actual:string,expected:number,request:string}
type Props={v:View,today:string,busy:boolean,send:(cmd:Command,input:unknown)=>Promise<boolean>,children:React.ReactNode}
export function StockReview({v,today,busy,send,children}:Props){
 const [tab,select]=useState(0),[query,search]=useState(''),[category,choose]=useState('')
 const [quiet,idle]=useState(90),[cover,plan]=useState(30),[band,filter]=useState('All alerts')
 const [counts,set]=useState<Record<number,Count>>({}),[review,confirm]=useState(false),[reason,note]=useState('')
 const [message,status]=useState('')
 const model=useMemo(()=>stockReview(v,today,quiet,cover),[v,today,quiet,cover])
 const {expiry,dead,reorder,batches,asOf,days}=model
 const matches=({p,batch=''}:{p:{name:string,sku:string,category:string,barcode:string},batch?:string})=>
  (!category||category===p.category)&&[p.name,p.sku,p.barcode,batch].join(' ').toLowerCase().includes(query.trim().toLowerCase())
 const group=(n:number)=>n<0?'Expired':n<=30?'0–30 days':n<=60?'31–60 days':'61–90 days'
 const alerts=expiry.filter(x=>matches(x)&&(band==='All alerts'||group(x.left!)===band))
 const slow=dead.filter(matches),orders=reorder.filter(matches)
 const eligible=batches.filter(x=>!x.blocked&&x.qty>=0)
 const entered=eligible.filter(x=>counts[x.b.id])
 const shown=review?entered:eligible.filter(matches)
 const data=Object.entries(counts).map(([id,c])=>({lot:+id,...c}))
 const invalid=data.some(c=>!/^\d{1,9}(\.\d{1,3})?$/.test(c.actual))
 const changed=data.filter(c=>Math.round(+c.actual*1000)!==c.expected).length
 const clear=()=>{set({});confirm(false);note('');status('')}
 const dates=(value:number,change:(n:number)=>void,label:string)=><label>{label}<select value={value} onChange={e=>change(+e.target.value)}>{[30,60,90].map(n=><option value={n} key={n}>{n} days</option>)}</select></label>
 const totals=['',expiry.length,dead.length,reorder.length,data.length]
 return <>
 <div className="actions tabs" role="group" aria-label="Stock section">{tabs.map((title,i)=><button type="button" key={title} disabled={busy} className={tab===i?'':'secondary'} aria-pressed={tab===i} onClick={()=>{select(i);search('');choose('');confirm(false);status('')}}>{title}{i>0?' · '+totals[i]:''}</button>)}</div>
 {tab===0?children:<article className="stockReview saleCopy">
 {tab!==4?<Heading title={tabs[tab]}/>:<h3>Physical stock verification</h3>}
 <p>FY {v.profile!.active}–{v.profile!.active!+1} · Stock on file · Analysis through {showDate(asOf)}</p>
 {v.originalError&&<p role="alert">Original bills unavailable. Sales history and suggestions may be incomplete.</p>}
 {!review&&<div className="entryGrid outputTools">
 <label>Find stock<input type="search" placeholder="Product, SKU or barcode" value={query} onChange={e=>search(e.target.value)}/></label>
 <label>Category<select value={category} onChange={e=>choose(e.target.value)}><option value="">All categories</option>{[...new Set(model.items.map(x=>x.p.category))].map(c=><option key={c}>{c}</option>)}</select></label>
 {tab===1&&<label>Expiry window<select value={band} onChange={e=>filter(e.target.value)}>{['All alerts','Expired','0–30 days','31–60 days','61–90 days'].map(b=><option key={b}>{b}</option>)}</select></label>}
 {tab===2&&dates(quiet,idle,'No sale or receipt for')}
 {tab===3&&dates(cover,plan,'Target coverage')}
 </div>}
 {(query||category)&&!review&&<p>Filtered by {[category,query].filter(Boolean).join(' · ')}</p>}
 {tab===1&&<><p>{band} · {alerts.length} stocked batches. {batches.filter(x=>matches(x)&&x.qty>0&&x.left===null).length} stocked batches have no expiry date.</p>
 {!!alerts.length&&<div className="stocktable"><table className="n4"><thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th>On hand</th><th>Alert</th></tr></thead><tbody>
 {alerts.map(x=><tr key={x.b.id}><td>{x.p.name} · {x.p.sku}</td><td>{x.batch}</td><td>{showDate(x.b.expiry)}</td><td>{qty(x.qty)} {x.p.unit}</td><td className={x.left!<=30?'warn':''}>{group(x.left!)} · {x.left===0?'today':Math.abs(x.left!)+' days '+(x.left!<0?'overdue':'left')}</td></tr>)}
 </tbody></table></div>}{!alerts.length&&<p>No matching expiry alerts.</p>}</>}
 {tab===2&&<><p>{days<quiet?'Only '+days+' days available in this year. Choose a shorter window.':slow.length+' stocked products without a recorded sale or receipt for '+quiet+' days. Confirm seasonal demand before removal.'}</p>
 {!!slow.length&&<div className="stocktable"><table className="n4 n5"><thead><tr><th>Product</th><th>Last sale</th><th>Last receipt</th><th>On hand</th><th>Value at current buy rate</th></tr></thead><tbody>
 {slow.map(x=><tr key={x.p.id}><td>{x.p.name} · {x.p.sku}</td><td>{showDate(x.last)||'No sale this year'}</td><td>{showDate(x.received)||'No receipt this year'}</td><td>{qty(x.stock)} {x.p.unit}</td><td>{x.p.buy?money((BigInt(x.stock)*BigInt(x.p.buy)+5000n)/10000n):'Cost missing'}</td></tr>)}
 </tbody></table></div>}</>}
 {tab===3&&<><p>{orders.length} suggestions · Target is the higher of the minimum and {cover} days of demand based on the last {Math.min(30,days)} days of net sales. Usable stock excludes expired, future-made and flagged positive balances. Shortages increase the quantity needed. No orders are placed.</p>
 {!!orders.length&&<div className="stocktable"><table className="n2 n3 n4 n5 n6 n7"><thead><tr><th>Product</th><th>On hand</th><th>Usable</th><th>Net sold</th><th>Minimum</th><th>Target</th><th>Order</th></tr></thead><tbody>
 {orders.map(x=><tr key={x.p.id}><td>{x.p.name} · {x.p.sku}</td>{[x.stock,x.usable,x.sold,x.p.minimum,x.target].map((n,i)=><td key={i}>{qty(n)}</td>)}<td><strong>{qty(x.order)} {x.p.unit}</strong></td></tr>)}
 </tbody></table></div>}</>}
 {tab===4&&<><p>Enter actual quantities by batch. Blank skips a batch. Zero removes its entire balance. Resolve shortages and flagged stock in Stock management first. Counts are temporary until confirmed.</p>
 <div className="actions"><strong>{data.length} counted · {changed} differences</strong>
 <input aria-label="Count reference" placeholder="Count reference or reason" disabled={busy||review} maxLength={90} value={reason} onChange={e=>note(e.target.value)}/>
 {review&&<button className="secondary" disabled={busy} onClick={()=>confirm(false)}>Edit count</button>}
 <button disabled={busy||!data.length||invalid||!reason.trim()||entered.length!==data.length} onClick={async()=>{
  if(!review){confirm(true);return}
  if(await send('move',{kind:'Count',period:v.profile!.active,reason,rows:data})){clear();status('Count verified · '+changed+' adjustments posted')}
 }}>{review?'Confirm stock count':'Review count'}</button>
 <button disabled={busy||!data.length} className="secondary" onClick={()=>{if(window.confirm('Discard all unposted counts?'))clear()}}>Discard count</button></div>
 {message&&<p role="status">{message}</p>}
 {invalid&&<p role="alert">Enter nonnegative quantities with up to three decimal places.</p>}
 {review&&<p>Review all counted batches across filters. Confirmation posts only the differences to stock.</p>}
 <div className="stocktable"><table className="n4 n6"><thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th>Recorded</th><th>Physical</th><th>Difference</th></tr></thead><tbody>
 {shown.map(x=>{
  const c=counts[x.b.id],delta=c?Math.round(+c.actual*1000)-c.expected:0
  return <tr key={x.b.id}><td>{x.p.name} · {x.p.sku}</td><td>{x.batch}</td><td>{showDate(x.b.expiry)}</td><td>{qty(c?.expected??x.qty)} {x.p.unit}</td>
  <td>{review?c.actual:<input aria-label={'Count '+x.p.sku+' '+x.batch} type="number" min="0" step="0.001" value={c?.actual??''} disabled={busy||!c&&data.length>=500} onChange={e=>{
   const next={...counts},actual=e.target.value
   if(!actual)delete next[x.b.id]
   else next[x.b.id]={actual,expected:c?.expected??x.qty,request:c?.request??crypto.randomUUID()}
   set(next);status('')
  }}/>}</td><td className={delta?'warn':''}>{c?(delta>0?'+':'')+qty(delta):''}</td></tr>
 })}</tbody></table></div>{!shown.length&&<p>No matching countable batches.</p>}</>}
 </article>}
 </>
}
