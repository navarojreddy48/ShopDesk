import {showDate} from '../shared/dates'
import {printedBatch} from '../shared/stockFlow'
import {Output} from './output'
import {useContext,useState,type ReactNode} from 'react'
import {account,plan,fiscalYear,type Entry,type EntryInput,type Kind} from '../shared/settlement'
import {rupees,type Invoice} from '../shared/sales'
import type {Command,View} from '../shared/types'
import {yearName} from '../shared/yearOpening'
import {isExempt,partRate} from '../shared/invoiceFormat'
import {Office,TrialLabel} from './office'
import {placeText,stateText} from '../shared/states'
import {amountInWords} from '../shared/words'

const labels={Return:'Return items',Cancel:'Cancel invoice',Collect:'Collect payment',Refund:'Record refund'}
const documents={Return:'Credit note',Cancel:'Cancellation record',Collect:'Payment receipt',Refund:'Refund receipt'}
export const balanceText=(value:number)=>value<0?'Refund due '+rupees(-value):value?'Due '+rupees(value):'Settled'
// Printed with the same heading, tax columns and signature as the bill it belongs to.
function Slip({s,e,history}:{s:Invoice,e:Entry,history:Entry[]}){
 const {invoice:{logo},contacts=[]}=useContext(Office),a=e.input,d=s.draft,goods=e.parts.length>0,local=d.tax!=='Interstate'
 const name=documents[a.kind],taxed=e.parts.some(p=>!isExempt(s,p.index)),earlier=history.slice(0,history.indexOf(e)),sum=(k:'base'|'cg'|'sg'|'ig')=>e.parts.reduce((n,p)=>n+p[k],0)
 // Dues at 31 March move to the next opening, so a bill has its own balance only within its year.
 const after=fiscalYear(a.date)===d.period?account(s,[...earlier,e]).net:undefined
 const before=account(s,earlier).net,owed=(x:number):[string,string]=>[x<0?'refund due':'balance',rupees(Math.abs(x))]
 const credits=a.kind==='Refund'&&!a.reverses?earlier.filter(x=>x.parts.length).map(x=>x.number):[]
 const totals:[string,string][]=goods?[[taxed?'Taxable value':'Exempt value',rupees(sum('base'))],...(!taxed?[]:local?[['CGST',rupees(sum('cg'))],['SGST',rupees(sum('sg'))]]:[['IGST',rupees(sum('ig'))]]) as [string,string][],...(e.rounding?[['Round-off',rupees(e.rounding)]]:[]) as [string,string][]]:
  [['Invoice total',rupees(s.result.total)],...(after===undefined?[]:[['Before this entry, '+owed(before)[0],owed(before)[1]],['After this entry, '+owed(after)[0],owed(after)[1]]]) as [string,string][]]
 return <article className="saleCopy billSheet">
 <div className="row"><Output title={e.number} official={!!s.official}/></div>
 <div className="billBody"><div className="billTitle"><h3>{a.reverses?'Reversal of '+a.reverses:name}</h3><TrialLabel official={!!s.official}/><span>{a.kind==='Cancel'?'Invoice cancelled in full':''}</span></div>
 <header className="billBrand">{logo&&<img alt="" src={logo}/>}<div><h2>{s.shop}</h2><p>{s.address}</p>{s.gstin&&<p>GSTIN {s.gstin}{stateText(s.gstin.slice(0,2))&&' · State '+stateText(s.gstin.slice(0,2))}</p>}{(s.licence||contacts.length>0)&&<p>{[s.licence&&'Licence no. '+s.licence,contacts.length&&'Contact: '+contacts.join(' | ')].filter(Boolean).join(' · ')}</p>}</div>
 <div><h3>{name} no. {e.number}</h3><p>Date {showDate(a.date)}</p></div></header>
 <b className="identity">{a.reverses?'Customer':a.kind==='Collect'?'Received from':a.kind==='Refund'?'Paid to':'Issued to'} · {s.customer}</b>
 <p>{[s.customerAddress,s.customerGST&&'GSTIN '+s.customerGST,d.place&&'Place of supply '+placeText(d.place)].filter(Boolean).join(' · ')}</p>
 <p>Against invoice <b>{s.number}</b> dated {showDate(d.date)}{credits.length>0&&' · Credit note '+credits.join(', ')}</p>
 <p>{goods||a.reverses?'Reason':a.method==='Cash'?'Note':'Payment reference'} · {a.note}</p>{a.method&&<p>Method · {a.method}</p>}{a.kind==='Cancel'&&e.at&&<p>Authorised by the owner and recorded on {new Date(e.at).toLocaleDateString('en-GB').replaceAll('/','-')} at {new Date(e.at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</p>}
 {goods&&<table className={taxed?'taxed':'untaxed'}><thead><tr>{['Product / HSN / Batch','Qty',taxed&&d.inclusive?'Rate (incl. GST)':'Rate',...(taxed?['Taxable',local?'CGST / SGST':'IGST']:[]),'Amount'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
 {e.parts.map(p=>{const x=s.details[p.index];return <tr key={p.index}><td><b>{x.name}</b><br/>{[x.sku,x.hsn&&'HSN '+x.hsn,printedBatch(x.batch)].filter(Boolean).join(' · ')}</td><td>{p.units/1000} {x.unit}</td><td>{d.lines[p.index].rate}</td>{taxed&&<><td>{rupees(p.base)}</td><td>{isExempt(s,p.index)?'Exempt':local?<>{partRate(s,p.index)} {rupees(p.cg)}<br/>{partRate(s,p.index)} {rupees(p.sg)}</>:<>{partRate(s,p.index)} {rupees(p.ig)}</>}</td></>}<td>{rupees(p.base+p.cg+p.sg+p.ig)}</td></tr>})}
 </tbody></table>}
 <div className="invoiceTotals">{totals.map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}<div className="billGrand"><span>{a.reverses?'Amount reversed':{Return:'Total credit',Cancel:'Total cancelled',Collect:'Amount received',Refund:'Amount paid back'}[a.kind]}</span><b>{rupees(e.value)}</b></div></div>
 <p className="billWords">{amountInWords(e.value)}</p>
 <div className="billSign">{a.kind==='Refund'&&!a.reverses&&<p>Received by<br/><br/>Customer signature</p>}<p>For {s.shop}<br/><br/>Authorised signature</p></div></div>
 </article>
}
type Props={s:Invoice,v:View,busy:boolean,send:(c:Command,d?:unknown)=>Promise<boolean>,children:ReactNode,late?:number}
export function FollowUp({s,v,busy,send,children,late}:Props){
 const b=account(s,[...v.settlements!,...(v.later||[])])
 const crossed=!late&&!!v.later?.some(e=>e.input.invoice===s.number)
 const [doc,open]=useState(''),[a,set]=useState<EntryInput>(),[review,show]=useState(false),[error,warn]=useState('')
 const e=b.history.find(x=>x.number===doc)
 if(e)return <><button className="secondary" onClick={()=>open('')}>Back to sale</button><Slip e={e} s={s} history={b.history}/></>
 const start=(kind:Kind,wrong?:Entry)=>{
  const cash=kind==='Collect'||kind==='Refund'
  const now=new Date()
  const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
  set({kind,invoice:s.number,revision:b.history.length,request:crypto.randomUUID(),date:today>=min&&today<=max?today:'',method:cash?'Cash':'',amount:cash?((wrong?.value??limit)/100).toFixed(2):'',note:'',quantities:cash?[]:b.left.map(q=>kind==='Cancel'?String(q/1000):'0'),...(wrong?{method:wrong.input.method,reverses:wrong.number}:{})})
  show(false);warn('')
 }
 const last=b.history.at(-1)?.input.date||s.draft.date,min=late&&last<late+'-04-01'?late+'-04-01':last,max=(late||s.draft.period)+1+'-03-31'
 const limit=late?b.late:Math.abs(b.net)
 const update=(change:Partial<EntryInput>)=>{if(a)set({...a,...change});warn('')}
 const reversal=a?.kind==='Return'||a?.kind==='Cancel'
 const actions:Kind[]=[]
 if(!crossed){
  if(b.left.some(Boolean))actions.push('Return')
  if(!late&&!b.returned.some(Boolean))actions.push('Cancel')
  if(!late&&b.net>0)actions.push('Collect')
  if(late?b.late>0:b.net<0)actions.push('Refund')
 }
 const calc=review&&a&&a.revision===b.history.length?plan(s,b.history,a,!!late):null
 return <>
 <article key={b.history.length} className="follow">
 <small>{s.number} · {s.customer}</small>
 <h3>{late?(b.returned.some(Boolean)?b.status:'Previous year sale')+(b.late>0?' · Unrefunded credit '+rupees(b.late):''):b.status+' · '+balanceText(b.net)}</h3>
 {late&&<p>Sold in FY {yearName(s.draft.period)}. Returns are dated in FY {yearName(late)}, add stock there and reduce the customer’s current balance. Collect earlier dues from the customer ledger.</p>}
 {crossed&&<p>This sale has a return in FY {yearName(s.draft.period+1)}. Select that year to continue.</p>}
 {!a?<div className="actions">{actions.map(k=><button key={k} className={k==='Cancel'||k==='Return'?'secondary':''} onClick={()=>start(k)}>{labels[k]}</button>)}</div>:
 <form className="purchase-form" onSubmit={async ev=>{
  ev.preventDefault()
  try{
   plan(s,b.history,a,!!late)
   if(!review){show(true);return}
   if(await send('settle',{...a,invoice:s.internalNumber||s.number})){set(undefined);show(false)}
   else show(false)
  }catch(err){warn((err as Error).message)}
 }}>
 {late&&a.kind==='Return'&&a.date>late+'-11-30'&&s.draft.lines.some(l=>Number(l.gst)>0)&&<p className="warn">GST on this sale can usually be reduced only until {showDate(late+'-11-30')}. Ask your accountant before posting this return.</p>}
 <fieldset disabled={review||busy}>
 <h3>{a.reverses?'Reverse '+a.reverses:a.kind==='Return'?'Add Return Items':labels[a.kind]}</h3>
 <div className="fields"><label>Entry date<input name="entryDate" type="date" min={min} max={max} required value={a.date} onChange={ev=>update({date:ev.target.value})}/></label>
 <label>{reversal||a.reverses?'Reason':a.method==='Cash'?'Note':'Transaction or payment reference'}<input name="memo" maxLength={160} required value={a.note} onChange={ev=>update({note:ev.target.value})}/></label></div>
 {reversal?<><p>{a.kind==='Cancel'?'Cancelling restores the entire sale and retains its number.':'Only enter goods you are adding back to the original batches.'} Record any money paid back separately.</p>
 {a.kind==='Return'&&<button type="button" className="secondary" onClick={()=>update({quantities:b.left.map(q=>String(q/1000))})}>Return all remaining</button>}
 <div className="fields returnLines">{s.details.map((x,i)=>b.left[i]>0&&<label key={i}>{x.name}{printedBatch(x.batch)&&' · '+printedBatch(x.batch)} · {b.left[i]/1000} {x.unit} remaining
 <input name={'return'+i} type="number" readOnly={a.kind==='Cancel'} required step="0.001" min="0" max={b.left[i]/1000} value={a.quantities[i]} onChange={ev=>update({quantities:a.quantities.map((q,j)=>i===j?ev.target.value:q)})}/></label>)}</div></>:
 <><p>{a.reverses?'This cancels the wrong entry with an equal opposite one. Both stay in the books. Then record the correct payment.':'Record a payment already made. No money is transferred by ShopDesk.'}</p><div className="fields"><label>Method<select disabled={!!a.reverses} value={a.method} onChange={ev=>update({method:ev.target.value})}>{['Cash','UPI','Card','Bank'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Amount (₹)<input name="entryAmount" type="number" step="0.01" min="0.01" readOnly={!!a.reverses} max={a.reverses?undefined:limit/100} required value={a.amount} onChange={ev=>update({amount:ev.target.value})}/></label></div></>}
 </fieldset>
 {calc&&<section className="posting"><b>{a.reverses?'Reversal of '+a.reverses:documents[a.kind]} · {rupees(calc.value)}</b><p>After posting · {late?'Unrefunded credit '+rupees(b.late+(a.kind==='Refund'?-calc.value:calc.value)):balanceText(b.net+(a.kind==='Refund'?calc.value:-calc.value))}</p>Entries cannot be edited after confirmation.</section>}
 {error&&<p role="alert">{error}</p>}
 <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={()=>review?show(false):set(undefined)}>{review?'Edit entry':'Discard'}</button>
 <button disabled={busy}>{review?'Confirm entry':'Review entry'}</button></div>
 </form>}
 {b.history.map(e=><div className="row" key={e.number}><span>{showDate(e.input.date)} · {e.input.reverses?'Reversal of '+e.input.reverses:documents[e.input.kind]} {e.number}{b.history.some(x=>x.input.reverses===e.number)&&' · Reversed'}</span><b>{rupees(e.value)}</b>{!a&&!late&&!crossed&&['Collect','Refund'].includes(e.input.kind)&&!e.input.reverses&&!b.history.some(x=>x.input.reverses===e.number)&&fiscalYear(e.input.date)===s.draft.period&&<button className="secondary" onClick={()=>start(e.input.kind==='Collect'?'Refund':'Collect',e)}>Reverse</button>}<button className="secondary" onClick={()=>open(e.number)}>View document</button></div>)}
 </article>{children}</>
}
