import {yearName} from '../shared/yearOpening'
import {useRecordScroll} from './scroll'
import {showDate,showMonth} from '../shared/dates'
import {issues,validGST} from '../shared/invoiceChecks'
import {useState} from 'react'
import {Heading} from './output'
import {Grid} from './table'
import {gstReport,keys,values,plus,zero} from '../shared/tax'
import {money} from '../shared/payables'
import {rateReview} from '../shared/rateReview'
import type {Command,View} from '../shared/types'
type Props={v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
const labels=['Base','CGST','SGST','IGST']
const tabs=['Sales register','Purchase register','HSN summary','Credits & cancellations','Reconciliation','GST verification','HSN & rates']
const fmt=(a:bigint[]|null)=>a?a.map(money):labels.map(()=>'—')
function quantity(q:bigint){
 const n=q<0n?-q:q
 return (q<0n?'-':'')+String(n/1000n)+'.'+String(n%1000n).padStart(3,'0')
}
function Editor({v,p,busy,send,close}:Props&{p:ReturnType<typeof gstReport>['purchases'][number],close:()=>void}){
 const [compare,toggle]=useState(!!p.review?.portal)
 const history=v.tax!.filter(x=>x.document===p.d.id)
 const fields=(section:'books'|'portal')=><div className="fields">{keys.map((k,i)=>{
  const n=p.review?.[section]?.[k]
  return <label key={k}>{labels[i]} (₹)<input name={section+k} required inputMode="decimal" pattern="[0-9]{1,12}([.][0-9]{1,2})?" defaultValue={n===undefined?'':(n/100).toFixed(2)}/></label>
 })}</div>
 return <article><h3>{p.person.name} / {p.d.ref} / {money(p.total)}</h3>
 <p>Enter positive amounts from this document, including zero for unused taxes. Returns are subtracted automatically. Base plus taxes must equal the absolute total. Leave unsupported charges pending.</p>
 <form onSubmit={async e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  const read=(prefix:string)=>Object.fromEntries(keys.map(k=>{
   const [a,b='']=String(f.get(prefix+k)).split('.')
   return [k,Number(a+b.padEnd(2,'0'))]
  }))
  if(await send('tax',{document:p.d.id,period:p.d.period,revision:history.length,request:crypto.randomUUID(),gstin:f.get('supplierGST'),books:read('books'),portal:compare?read('portal'):null,note:f.get('taxNote')}))close()
 }}>
 <fieldset disabled={busy}><label>Supplier GSTIN on document<input name="supplierGST" required={compare} maxLength={15} pattern="[0-9]{2}[a-zA-Z0-9]{13}" defaultValue={p.review?.gstin??p.person.gstin}/></label>
 <h3>Supplier document</h3>{fields('books')}
 <label className="checkline"><input type="checkbox" checked={compare} onChange={e=>toggle(e.target.checked)}/>Compare with GSTR-2B</label>
 {compare&&<><p>Verify the supplier, reference and date yourself. Enter the corresponding GSTR-2B amounts.</p>{fields('portal')}</>}
 <label>Source or correction reason<input name="taxNote" required maxLength={140}/></label>
 <div className="actions"><button>Save tax review</button><button type="button" className="secondary" onClick={close}>Back to register</button></div></fieldset></form>
 {history.map(x=><p key={x.request}>Revision {x.revision+1} / {x.note} / {x.gstin} / {fmt(values(x.books)).join(' / ')} / 2B {x.portal?fmt(values(x.portal)).join(' / '):'unchecked'}</p>)}</article>
}
export function TaxDesk(props:Props){
 return props.v.profile?.active?<Tax {...props} year={props.v.profile.active}/>:<article>Select a financial year in Business.</article>
}
function Tax({year,...props}:Props&{year:number}){
 const {v}=props
 const [month,period]=useState(''),[tab,set]=useState(0),[id,edit]=useState(0)
 const {sales,purchases,hsn,output,input,difference}=gstReport(v,month)
 const selected=purchases.find(p=>p.d.id===id)
 useRecordScroll(!!selected)
 if(selected)return <div className="reports"><Editor {...props} p={selected} close={()=>edit(0)}/></div>
 const docs=tab===3?sales.filter(s=>s.original):sales
 const pending=purchases.filter(p=>!p.amounts).length
 const matched=purchases.filter(p=>p.diff)
 return <div className="reports saleCopy taxReport">
 <Heading title={v.shop+' / '+tabs[tab]+' / '+(month?showMonth(month):yearName(year))}/>
 <article><label>Reporting period<select name="gstMonth" value={month} onChange={e=>period(e.target.value)}><option value="">Full financial year</option>
 {Array.from({length:12},(_,i)=>new Date(Date.UTC(year,i+3,1)).toISOString().slice(0,7)).map(m=><option key={m} value={m}>{showMonth(m)}</option>)}</select></label>
 <div className="actions tabs" role="group" aria-label="GST report">{tabs.map((x,i)=><button key={x} aria-pressed={tab===i} className={tab===i?'':'secondary'} onClick={()=>set(i)}>{x}</button>)}</div>
 {props.v.preferences?.official&&(v.sales||[]).some(s=>!s.official&&s.draft.date.startsWith(month))&&<p className="warn">Bills in this period saved before official billing started: {(v.sales||[]).filter(s=>!s.official&&s.draft.date.startsWith(month)).length}. Cancel any that were only trials before using these totals.</p>}
 <p>Internal review only. No filing or input credit determination. Dates follow the document, including credits and cancellations.</p>
 {(tab===0||tab===3)&&<>
 <Grid heads={['Date / Reference','Customer / GSTIN',...labels,'Round','Total']} rows={docs.map(s=>[[showDate(s.date),s.kind,s.ref,s.original,s.mode].filter(Boolean).join(' / '),s.party,...fmt(s.amounts),money(s.round),money(s.total)])}/>
 <h3>Register totals</h3><Grid heads={['Documents',...labels,'Total']} rows={[[String(docs.length),...fmt(docs.reduce((n,s)=>plus(n,s.amounts),zero())),money(docs.reduce((n,s)=>n+s.total,0n))]]}/></>}
 {tab===1&&<>
 <p>{pending} document(s) awaiting tax details. Bill and return totals include pending documents. Tax subtotal covers reviewed documents only.</p>
 <Grid heads={['Date / Reference','Supplier / GSTIN',...labels,'Total','Status']} rows={purchases.map(p=>[showDate(p.d.date)+' / '+p.d.kind+' / '+p.d.ref,p.person.name+' / '+(p.review?.gstin||'—'),...fmt(p.amounts),money(p.total),p.state])} action={i=>{const p=purchases[i];return <button className="secondary" aria-label={'Review '+p.d.ref+' / '+p.person.name} onClick={()=>edit(p.d.id)}>Review</button>}}/>
 <Grid heads={['Reviewed',...labels,'All totals']} rows={[[String(purchases.length-pending),...fmt(input),money(purchases.reduce((n,p)=>n+p.total,0n))]]}/></>}
 {tab===2&&<><p>Net outward quantities by HSN, customer GSTIN presence, tax mode, rate and unit. Missing codes need review.</p>
 <Grid heads={['HSN / Customer','Mode / Rate','Quantity',...labels]} rows={hsn.map(g=>[g.labels.slice(0,2).join(' / '),g.labels.slice(2,4).join(' / '),quantity(g.qty)+' '+g.labels[4],...fmt(g.amounts)])}/></>}
 {tab===5&&(()=>{
 const bills=(v.sales||[]).filter(s=>s.draft.period===year&&s.draft.date.startsWith(month))
 const seen=new Set<string>()
 const rows=bills.flatMap(s=>{
  const warnings=issues(s)
  if(seen.has(s.number))warnings.push('Duplicate reference')
  seen.add(s.number)
  return warnings.map(msg=>[showDate(s.draft.date),s.number,s.customer,msg])
 })
 for(const p of purchases)if(!p.review?.gstin||!validGST(p.review.gstin))rows.push([showDate(p.d.date),p.d.ref,p.person.name,p.review?.gstin?'Check supplier GSTIN':'No reviewed GSTIN · confirm registration if applicable'])
 return <><h3>GST verification · {rows.length} flags</h3>
 <p>{bills.length} ShopDesk sales · {purchases.length} purchase documents. Offline checks cover standard GSTIN format and checksum, sales HSN length, supply treatment, duplicate sale numbers and recalculated amounts. Confirm registration on the GST portal. Archive copies excluded.</p>
 {rows.length>0&&<Grid heads={['Date','Reference','Party','Review']} rows={rows}/>}</>
 })()}
 {tab===6&&(()=>{
 const rows=rateReview(v),flagged=rows.filter(x=>x.notes.length).length
 return <><h3>HSN and GST rates · {flagged} of {rows.length} to check</h3>
 <p>Save this list as Excel and send it to your accountant. Notes compare each product with common rates and may be wrong for a particular item. ShopDesk never changes a rate. Correct products in Item Master.</p>
 <Grid heads={['Product','Code','Category','HSN','GST rate','To check']} rows={rows.map(({p,gst,notes})=>[p.name,p.sku,p.category,p.hsn||'—',gst.trim()?gst+'%':'—',notes.join('. ')])} empty="Add products first."/></>
 })()}
 {tab===4&&<>
 <h3>Sales and HSN cross-check</h3>
 <Grid heads={['Measure',...labels]} rows={[['Net sales',...fmt(output)],['Sales less HSN',...fmt(difference)],['Reviewed purchases',...fmt(input)]]}/>
 <h3>Purchase documents against GSTR-2B</h3>
 <p>{pending} tax pending · {purchases.length-pending-matched.length} unchecked · {matched.filter(p=>p.state==='Difference').length} differences. Differences are books less manually entered GSTR-2B. Only amounts are compared.</p>
 <Grid heads={['Supplier / Document','Source',...labels]} rows={purchases.flatMap(p=>{
 const ref=[p.person.name,p.review?.gstin,showDate(p.d.date),p.d.kind,p.d.ref].filter(Boolean).join(' / ')
 return [[ref,'Books',...fmt(p.amounts)],[p.d.ref,'GSTR-2B',...fmt(p.portal)],[p.d.ref,p.state,...fmt(p.diff)]]
 })}/>
 <Grid heads={['Compared documents',...labels]} rows={[[String(matched.length)+' / Net difference',...fmt(matched.reduce((n,p)=>plus(n,p.diff!),zero()))]]}/>
 </>}
 </article></div>
}
