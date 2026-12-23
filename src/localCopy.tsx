import {batchDates} from './batchDates'
import {useState} from 'react'
import type {Command,View} from '../shared/types'
type Props={v:View,busy:boolean,send:(c:Command,d?:unknown)=>Promise<boolean>}
export function LocalCopy({original,v,busy,send}:{original:NonNullable<View['originals']>[number]}&Pick<Props,'v'|'busy'|'send'>){
 const period=v.profile!.active!
 const [c,set]=useState(()=>v.copies?.find(x=>x.id===original.id&&x.ref===original.ref&&x.period===period)??{
  period,id:original.id,ref:original.ref,party:original.party,date:original.date,
  lines:original.details.map(d=>({item:d.item,qty:d.qty,rate:d.source,amount:(Number(d.amount)/100).toFixed(2)}))
 })
 const [saved,mark]=useState(false)
 const total=c.lines.reduce((sum,l)=>sum+Math.round(Number(l.amount)*100),0)
 return <form className="register" onChange={()=>mark(false)} onSubmit={async e=>{e.preventDefault();mark(await send('billCopy',c))}}>
 <fieldset disabled={busy}><article><h3>Edit local copy · {c.ref}</h3>
 <p>Only this copy changes. The archive, stock, payments and balances stay unchanged.</p>
 <div className="entryGrid"><label>{original.type==='SV'?'Customer':'Supplier'}<input required name="copyParty"  value={c.party} onChange={e=>set({...c,party:e.target.value})}/></label>
 <label>Date<input required type="date" min={period+'-04-01'} max={(period+1)+'-03-31'} value={c.date} onChange={e=>set({...c,date:e.target.value})}/></label></div></article>
 <article><h3>Invoice Items</h3><p>Changing quantity or rate recalculates the line amount. Adjust the amount directly for discounts or rounding.</p>
 {c.lines.map((l,i)=><div className="entryGrid" key={i}>
 {(['item','qty','rate','amount'] as const).map(k=><label key={k}>{{item:'Item / Batch',qty:'Quantity',rate:'Rate',amount:'Amount'}[k]}
 <input required name={'copy'+k+i} type={k==='item'?'text':'number'} min={k==='qty'?0.001:0} step={k==='amount'?0.01:k==='qty'?0.001:'any'} value={l[k]} onChange={e=>{
  const line={...l,[k]:e.target.value}
  if(k==='qty'||k==='rate')line.amount=(Number(line.qty)*Number(line.rate)).toFixed(2)
  set({...c,lines:c.lines.map((x,j)=>i===j?line:x)})
 }}/></label>)}
 <small className="batchDates">{batchDates(original.details.filter(d=>d.item===l.item).length===1?{made:original.details.find(d=>d.item===l.item)?.made||'',expiry:original.details.find(d=>d.item===l.item)?.expiry||''}:{made:'',expiry:''})}</small>
 <button type="button" className="secondary" onClick={()=>{mark(false);set({...c,lines:c.lines.filter((_,j)=>i!==j)})}}>Remove item</button></div>)}
 <button type="button" className="secondary" onClick={()=>{mark(false);set({...c,lines:[...c.lines,{item:'',qty:'1',rate:'',amount:''}]})}}>Add item</button>
 <h3>Total ₹{(total/100).toFixed(2)}</h3><button disabled={!c.lines.length}>Save local copy</button>
 {saved&&<p role="status">Local copy saved</p>}</article></fieldset></form>
}
