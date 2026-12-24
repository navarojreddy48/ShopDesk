import {showDate,showTime} from '../shared/dates'
import {useRecordScroll} from './scroll'
import {StockReview} from './stockReview'
import {batchLabel,noBatch} from '../shared/stockFlow'
import {Extras,withExtras} from './extras'
import {useState} from 'react'
import {Plus,PackageOpen,AlertTriangle} from 'lucide-react'
import type {View,Command} from '../shared/types'
import type {Stock} from '../desktop/inventory'
type Props={master?:boolean,v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
type Product=Stock['products'][number]
const fmt=(n:number)=>String(n/1000)
const price=(n:number)=>(n/1000).toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:3})
const today=(days=0)=>{const d=new Date();d.setDate(d.getDate()+days);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export const expiry=(date:string)=>!date?'No date':date<today()?'Expired':date<=today(30)?'Due within 30 days':'In date'
const sign=(m:Stock['moves'][number])=>m.kind==='Decrease'?-m.quantity:m.quantity
export function balances(s:Stock){
 const lots=new Map<number,number>(),items=new Map<number,number>()
 for(const m of s.moves)lots.set(m.lot,(lots.get(m.lot)||0)+sign(m))
 for(const b of s.lots)items.set(b.product,(items.get(b.product)||0)+(lots.get(b.id)||0))
 return {items,lots}
}
export function Summary({v}:{v:View}){
 const s=v.inventory!,{items,lots}=balances(s)
 const low=s.products.filter(p=>(items.get(p.id)||0)<=p.minimum)
 const due=s.lots.filter(b=>b.expiry&&b.expiry<=today(30)&&(lots.get(b.id)||0)>0)
 return <article><div className="counts"><section>Products<b>{s.products.length}</b></section><section>Low stock<b>{v.profile?.active?low.length:'—'}</b></section><section>Expired or due in 30 days<b>{v.profile?.active?due.length:'—'}</b></section></div>
 {v.profile?.active&&due.length>0&&<p className="warn">Check Inventory before using these batches: {due.slice(0,5).map(b=>s.products.find(p=>p.id===b.product)?.sku+' / '+b.number).join(', ')}{due.length>5?'…':''}</p>}</article>
}
const field=(title:string,key:string,value='',required=false,max=100)=><label>{title}<input name={key} defaultValue={value} required={required} maxLength={max}/></label>
const numberField=(title:string,key:string,value?:number)=><label>{title}<input name={key} type="number" inputMode="decimal" min={key==='quantity'?'0.001':'0'} step="0.001" max="999999999.999" defaultValue={value===undefined?'':fmt(value)} required/></label>
export function ProductForm({v,master,item,send,busy,close,category,initialName,onCreated,error}:{category?:string,initialName?:string,onCreated?:(sku:string)=>void,error?:string,item?:Product,close:()=>void}&Props){
 return <article><h3>{item?'Edit product':master?'Item Information':'New product'}</h3>
 <form className="fields" onSubmit={async e=>{
  e.preventDefault()
  const data=withExtras(e.currentTarget)
  const sku=String(new FormData(e.currentTarget).get('sku')).trim().toUpperCase()
  if(await send('product',{...data,id:item?.id})){
   if(onCreated)onCreated(sku)
   else close()
  }
 }}>
 {field('Product name','name',item?.name??initialName,true)}
 {field(master?'Item Code *':'SKU','sku',item?.sku,true,48)}
 <label>Category<select name="category" defaultValue={item?.category??category}>{(category?[category]:['Fertilizer','Pesticide','Seed','Other']).map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Stock unit<select name="unit" defaultValue={item?.unit}>{['bag','pack','kg','g','L','ml','unit','tonne'].map(x=><option key={x}>{x}</option>)}</select></label>
 {field('Technical name','technical',item?.technical,false,120)}
 {field('Manufacturer','manufacturer',item?.manufacturer,false,120)}
 <label>HSN (4, 6 or 8 digits)<input name="hsn" pattern="[0-9]{4}([0-9]{2}){0,2}" defaultValue={item?.hsn}/></label>
 {field('Barcode','barcode',item?.barcode,false,64)}
 <label>Purchase rate (₹)<input name="buy" type="number" inputMode="decimal" step="0.000001" min="0" max="999999999.999" required defaultValue={v.masters?.details.find(m=>m.kind==='product'&&m.id===item?.id)?.exactBuy??(item?fmt(item.buy):'')}/></label>
 {numberField('Selling rate (₹)','sell',item?.sell)}
 {numberField('Low-stock threshold','minimum',item?.minimum??0)}
 <Extras expanded={master} v={v} kind="product" id={item?.id}/>{error&&<p role="alert">{error}</p>}<div className="actions"><button disabled={busy}>Save product</button><button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button></div></form></article>
}
export function Catalogue(props:Props){
 const [revision,reset]=useState(0)
 const {v}=props,s=v.inventory!,active=v.profile?.active,{items}=balances(s)
 const [q,search]=useState(''),[low,filter]=useState(false),[edit,select]=useState<number|null>(null)
 const precise=new Map(v.masters?.details.filter(m=>m.kind==='product'&&m.exactBuy).map(m=>[m.id,m.exactBuy]))
 const rows=s.products.filter(p=>[p.sku,p.name,p.barcode,p.technical,p.manufacturer,p.hsn,p.category].join(' ').toLowerCase().includes(q.trim().toLowerCase())&&(!low||(items.get(p.id)||0)<=p.minimum))
 useRecordScroll(edit!==null)
 if(edit!==null)return <ProductForm {...props} item={s.products.find(p=>p.id===edit)} close={()=>select(null)}/>
 return <>{props.master&&<><ProductForm {...props} key={revision} close={()=>reset(x=>x+1)}/><h3>Products List</h3></>}<div className="actions catalogue"><input aria-label="Search products" placeholder="Search product, SKU, barcode or HSN" value={q} onChange={e=>search(e.target.value)}/>
 {active&&<button className="secondary" aria-pressed={low} onClick={()=>filter(!low)}>Low stock</button>}
 {!props.master&&<button onClick={()=>select(0)}><Plus size={16}/>Add product</button>}</div>
 <article className="stocktable">{!rows.length?<><PackageOpen/><h3>{s.products.length?'No matching products':'Start your catalogue'}</h3><p>{s.products.length?'Try a different search or filter.':'Add a product, then go to Inventory to enter a batch and its opening stock.'}</p></>:
 <table className="n2 n3 n4"><thead><tr><th>Product / SKU</th><th>Purchase</th><th>Sale</th><th>On hand</th><th><span className="srOnly">Actions</span></th></tr></thead><tbody>
 {rows.map(p=>{const n=items.get(p.id)||0;return <tr key={p.id}><td><b>{p.name}</b><div>{p.sku} · {p.category}</div></td><td data-label="Purchase">{precise.has(p.id)?'₹'+precise.get(p.id):price(p.buy)}</td><td data-label="Sale">{price(p.sell)}</td><td data-label="On hand">{active?<>{fmt(n)} {p.unit}{n<=p.minimum&&<div className="warn">Low stock</div>}</>:'Select year'}</td><td><button className="secondary" onClick={()=>select(p.id)}>Edit</button></td></tr>})}
 </tbody></table>}</article></>
}
export function StockRoom({v,busy,send}:Props){
 const s=v.inventory!,period=v.profile?.active
 const [selected,pick]=useState(0)
 const [query,search]=useState(''),[category,setCategory]=useState(''),[status,setStatus]=useState('')
 const {items,lots:byLot}=balances(s)
 const short=new Set(s.lots.filter(b=>(byLot.get(b.id)||0)<0).map(b=>b.product))
 const categories=Array.from(new Set(s.products.map(x=>x.category)))
 const stock=(x:Product)=>items.get(x.id)||0
 const list=s.products.filter(x=>(!category||category===x.category)&&[x.name,x.sku,x.barcode,x.hsn].join(' ').toLowerCase().includes(query.trim().toLowerCase())&&(!status||(status==='Short'?short.has(x.id):status==='Low'?stock(x)<=x.minimum:status==='Out'?stock(x)<=0:stock(x)>x.minimum)))
 const p=list.find(x=>x.id===selected)||list[0]
 if(!period)return <article>Choose a financial year in Business before entering stock.</article>
 return <StockReview key={period} v={v} today={today()} busy={busy} send={send}><div className="metrics"><section>Total Items<b>{list.length}</b></section><section>Value at purchase rate<b>{price(list.reduce((n,x)=>n+stock(x)*x.buy/1000,0))}</b></section><section>Low Stock Alert<b className={list.some(x=>stock(x)<=x.minimum)?'warn':''}>{list.filter(x=>stock(x)<=x.minimum).length}</b></section><section>Categories<b>{new Set(list.map(x=>x.category)).size}</b></section></div>
 <article><h3>Filters &amp; Search</h3><div className="entryGrid"><label>Search Items<input placeholder="Name, SKU, barcode or HSN" value={query} onChange={e=>search(e.target.value)}/></label>
 <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Stock Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All stock</option><option value="Short">Batch shortages ({short.size})</option><option value="Low">Low stock</option><option value="Out">Out of stock</option><option value="Available">Above minimum</option></select></label>
 <label>Product<select disabled={!p} value={p?.id||''} onChange={e=>pick(+e.target.value)}>{list.map(x=><option key={x.id} value={x.id}>{x.name} · {x.sku}</option>)}</select></label></div></article>
 {!p?<article>{s.products.length?'No matching products.':'Add a product first in Products.'}</article>:
 <Lots key={p.id} v={v} busy={busy} send={send} p={p} period={period}/>}</StockReview>
}
function Lots({v,busy,send,p,period}:Props&{p:Product,period:number}){
 const s=v.inventory!,{items,lots}=balances(s),batches=s.lots.filter(x=>x.product===p.id)
 const [add,show]=useState(!batches.length),[id,choose]=useState(0),[kind,setKind]=useState('')
 const lot=batches.find(b=>b.id===id)||batches[0],n=items.get(p.id)||0
 const shortage=-(lots.get(lot?.id)||0)
 const incoming=batches.filter(b=>(lots.get(b.id)||0)>0&&(!b.made||b.made<=today())&&(!b.expiry||b.expiry>=today())&&!/^\[(CHECK|UNALLOCATED)\]/.test(b.number))
 const history=s.moves.filter(m=>m.lot===lot?.id)
 const [request,renew]=useState(()=>crypto.randomUUID())
 return <>
 <div className="row"><div><small>ON HAND · ALL BATCHES</small><h3>{fmt(n)} {p.unit}</h3>{n<=p.minimum&&<span className="warn">Low stock · threshold {fmt(p.minimum)}</span>}</div>
 {!add&&<button onClick={()=>show(true)}><Plus size={16}/>Add batch</button>}</div>
 {add&&<article><h3>New batch</h3><form className="fields" onSubmit={async e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget))
  if(await send('lot',{...d,number:String(d.number).trim()||noBatch,product:p.id})){show(false);choose(Math.max(0,...s.lots.map(b=>b.id))+1);setKind('')}
 }}>
 {field('Batch number (optional)','number','',false,48)}
 <label>Mfg date (optional)<input name="made" type="date"/></label><label>Exp date (optional)<input name="expiry" type="date"/></label>
 <div className="actions"><button disabled={busy}>Save batch</button>{lot&&<button type="button" className="secondary" onClick={()=>show(false)}>Cancel</button>}</div></form></article>}
 {lot&&!add&&<>
 <article className="stocktable"><h3>Batches</h3><table className="n4"><thead><tr><th>Batch</th><th>Made</th><th>Expires</th><th>Balance</th></tr></thead><tbody>
 {batches.map(b=><tr key={b.id}><td><button aria-pressed={lot.id===b.id} className="secondary" onClick={()=>{choose(b.id);setKind('')}}>{batchLabel(b.number)}</button></td><td>{showDate(b.made)||'—'}</td><td>{showDate(b.expiry)||'—'}<div className={b.expiry&&b.expiry<=today(30)?'warn':''}>{expiry(b.expiry)}</div></td><td>{(lots.get(b.id)||0)<0?<strong className="warn">Shortage {fmt(-lots.get(b.id)!)}</strong>:fmt(lots.get(b.id)||0)} {p.unit}</td></tr>)}
 </tbody></table></article>
 {shortage>0&&<article><h3>Shortage · {fmt(shortage)} {p.unit}</h3>
 <p>A receipt in this batch reduces the shortage automatically. Match a different batch below only if it supplied this stock. The original invoice stays unchanged.</p>
 {incoming.length?<form className="fields" key={lot.id+'match'+shortage} onSubmit={async e=>{
  e.preventDefault()
  const data=new FormData(e.currentTarget)
  if(await send('move',{kind:'Match',source:Number(data.get('incoming')),quantity:data.get('matchQty'),period,lot:lot.id,request}))renew(crypto.randomUUID())
 }}>
 <label>Incoming batch<select name="incoming" required defaultValue=""><option value="">Choose batch</option>{incoming.map(b=><option key={b.id} value={b.id}>{batchLabel(b.number)} · Available stock {fmt(lots.get(b.id)!)} {p.unit}</option>)}</select></label>
 <label>Quantity<input type="number" name="matchQty" min="0.001" max={shortage/1000} step="0.001" required defaultValue={shortage/1000}/></label>
 <button disabled={busy}>Match shortage</button></form>:<p>Receive stock in Purchase Entry to match this shortage.</p>}</article>}
 <article><h3>Record stock · {batchLabel(lot.number)}</h3>
 {(lots.get(lot.id)||0)>0&&<div className="actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setKind('Decrease')}>Remove stock</button></div>}
 {kind==='Decrease'&&<p>Enter the quantity to remove and a reason. Available · {fmt(lots.get(lot.id)||0)} {p.unit}. The movement stays in history.</p>}
 {lot.expiry&&lot.expiry<today()&&<p className="warn"><AlertTriangle size={16}/>Expired batch. Record physical counts only.</p>}
 <form className="fields" key={lot.id+'-'+history.length+'-'+(kind==='Decrease')} onSubmit={async e=>{
  e.preventDefault()
  const d=Object.fromEntries(new FormData(e.currentTarget))
  if(await send('move',{...d,lot:lot.id,period,request})){renew(crypto.randomUUID());setKind('')}
 }}>
 <label>Entry type<select name="kind" required value={kind} onChange={e=>setKind(e.target.value)}><option value="">Choose an entry</option>{!history.length&&<option value="Opening">Opening stock</option>}<option value="Increase">Increase stock</option><option value="Decrease">Decrease stock</option></select></label>
 {numberField('Quantity ('+p.unit+')','quantity',kind==='Decrease'?lots.get(lot.id):undefined)}
 {field('Reason or reference','reason','',true,200)}
 <div className="actions"><button disabled={busy}>Record movement</button></div>
 </form></article>
 <article className="stocktable"><h3>Movement history · {batchLabel(lot.number)}</h3>
 {!history.length?<p>No entries for this batch in the selected year.</p>:<table className="n3"><thead><tr><th>Recorded</th><th>Type</th><th>Change</th><th>Reason</th></tr></thead><tbody>{history.reverse().map(m=><tr key={m.id}><td>{showTime(m.created)}</td><td>{m.kind}</td><td>{sign(m)>0?'+':''}{fmt(sign(m))} {p.unit}</td><td>{m.reason}</td></tr>)}</tbody></table>}</article></>}
 </>
}
