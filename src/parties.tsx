import {yearName} from '../shared/yearOpening'
import {showDate,showTime} from '../shared/dates'
import {useRecordScroll} from './scroll'
import {Extras,withExtras} from './extras'
import {account as saleAccount} from '../shared/settlement'
import {supplierAccount,money} from '../shared/payables'
import {useState} from 'react'
import {Plus,ChevronLeft,ContactRound} from 'lucide-react'
import type {View,Command} from '../shared/types'
import type {Book} from '../desktop/parties'
type Party=Book['people'][number]
type Entry=Book['entries'][number]
type Props={master?:boolean,all?:boolean,v:View,supplier:boolean,busy:boolean,send:(cmd:Command,input?:unknown)=>Promise<boolean>}
const labels={Farmer:'Farmer',Customer:'Customer',Supplier:'Supplier',Both:'Customer & supplier',FarmerSupplier:'Farmer & supplier'}
const rupees=(n:number)=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
function Balance({entry}:{entry?:Entry}){
 if(!entry)return <span className="muted">Not recorded</span>
 return <><strong>{rupees(entry.amount)}</strong>{entry.amount>0&&<div>{entry.side==='Debit'?'Owes shop':'Shop owes'}</div>}</>
}
function Editor({v,master,all,person,supplier,busy,send,exit}:Props&{person?:Party,exit:(saved:boolean)=>void}){
 const field=(key:'name'|'phone'|'village'|'mandal'|'address',label:string,length:number)=>
 <label>{label}<input name={key} defaultValue={person?.[key]} maxLength={length} required={key==='name'} type={key==='phone'?'tel':'text'} /></label>
 return <article><h3>{person?'Edit profile':master?(all?'Party Information':'Add Farmer Details'):supplier?'New supplier':'New customer or farmer'}</h3>
 <p>Use one account code per person or business. Select a combined type for a contact who buys and supplies.</p>
 <form className="fields" onSubmit={async e=>{
  e.preventDefault()
  const data=withExtras(e.currentTarget)
  if(await send('party',{...data,id:person?.id}))exit(true)
 }}>
 {field('name',master?(all?'A/c Name *':'Party Name *'):'Full name or business name',120)}
 <label>{master?'A/c Code *':'Account code'}<input required name="code" placeholder="e.g. C001" maxLength={32} readOnly={!!person} defaultValue={person?.code} pattern="[A-Za-z0-9][A-Za-z0-9._\/\-]{0,31}" title="Start with a letter or number. Dots, underscores, slash and hyphen are allowed."/></label>
 <label>Account type<select name="kind" defaultValue={person?.kind||(supplier?'Supplier':master&&!all?'Farmer':'Customer')}>
 {Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {field('phone',master?'Phone No':'Contact number',24)}
 {field('village','Village or town',100)}
 {field('mandal','Mandal',100)}
 {field('address','Address',300)}
 <label>GSTIN (optional)<input name="gstin" defaultValue={person?.gstin} pattern="[A-Za-z0-9]{15}" title="15 letters and digits" maxLength={15}/></label>
 <label>Credit limit (₹)<input name="credit" type="number" min={0} max="9999999999.99" step="0.01" placeholder="No limit recorded" defaultValue={person?.credit==null?'':(person.credit/100).toFixed(2)}/></label>
 <Extras farmer={master&&!all} expanded={master&&all} v={v} kind="party" id={person?.id}/><div className="actions"><button disabled={busy}>Save profile</button><button type="button" className="secondary" onClick={()=>exit(false)}>Cancel</button></div>
 </form></article>
}
function Ledger({p,v,busy,send,edit,back}:Props&{p:Party,edit:()=>void,back:()=>void}){
 const period=v.profile?.active
 const history=v.book!.entries.filter(x=>x.party===p.id).reverse()
 const latest=history[0]
 const prior=v.priorClosing?.[p.id]
 const closing=prior===undefined?undefined:BigInt(prior)
 const difference=closing===undefined?undefined:-supplierAccount(v,p.id).initial-closing
 const customerSales=v.sales!.filter(s=>s.draft.party===p.id).map(s=>({s,...saleAccount(s,v.settlements!)}))
 const unpaid=customerSales.reduce((a,x)=>a+BigInt(Math.max(0,x.net)),0n)
 const refund=customerSales.reduce((a,x)=>a+BigInt(Math.max(0,-x.net)),0n)
 const account=supplierAccount(v,p.id)
 const [change,setChange]=useState(false)
 return <>
 <div className="actions"><button className="secondary" onClick={back}><ChevronLeft size={16}/>Directory</button><button onClick={edit}>Edit profile</button></div>
 <article className="party"><small>{p.code} · {labels[p.kind]}</small><h3>{p.name}</h3>
 <p>{[p.phone,p.village,p.mandal,p.address].filter(Boolean).join(' · ')||'No contact details recorded'}</p>
 {p.gstin&&<p>GSTIN · {p.gstin}</p>}
 <div className="counts"><section>Credit limit<b>{p.credit===null?'Unset':rupees(p.credit)}</b></section>
 <section>Opening balance<div><Balance entry={latest}/></div></section>
 <section>Financial year<b>{period?yearName(period):'Unset'}</b></section></div>
 {period&&['Supplier','Both','FarmerSupplier'].includes(p.kind)&&<p><strong>{account.due<0n?'Supplier credit':'Shop owes'} · {money(account.due<0n?-account.due:account.due)}</strong> · Includes opening and posted purchases, returns and payments.</p>}
 {period&&p.kind!=='Supplier'&&<p>Unpaid sales this year · {money(unpaid)} (excluding opening balance)</p>}
 {p.credit!==null&&latest?.side==='Debit'&&latest.amount>p.credit&&<p className="warn">Opening receivable exceeds the credit limit.</p>}
 </article>
 {customerSales.length>0&&<article className="stocktable"><h3>Sales and collections</h3><p>Refunds due {money(refund)} · Open the invoice in Invoices to record a payment or return.</p>
 {customerSales.map(x=><details key={x.s.number}><summary>{x.s.number} · {showDate(x.s.draft.date)} · {x.status} · {x.net<0?'Refund':'Due'} {rupees(Math.abs(x.net))}</summary><p>Sale {rupees(x.s.result.total)} · Received at sale {rupees(x.s.result.total-x.s.result.due)}</p>
 {x.history.map(e=><p key={e.number}>{showDate(e.input.date)} · {e.number} · {e.input.kind} {e.input.method} · {rupees(e.value)} · {e.input.note}</p>)}</details>)}</article>}
 {!period?<article>Choose a financial year in Business to record a balance.</article>:<>
 <article><h3>Opening ledger · 1 April {period}</h3>
 <p>Record the amount outstanding at the start of this financial year. Use one net balance for a combined account.</p>
 {closing!==undefined&&<div className="previousBalance">
  <span>31 March {period} · ShopDesk closing · {closing<0n?'Payable':'Receivable'} {money(closing<0n?-closing:closing)}
  {latest&&(difference===0n?' · Opening matches':' · Opening difference '+money(difference!))}</span>
  {v.yearPlan&&difference!==0n&&<small>Use Year opening to carry this balance with its bill dates.</small>}
  {!v.yearPlan&&(!latest||difference!==0n)&&<button type="button" disabled={busy||closing>999999999999n||closing< -999999999999n}
   onClick={()=>{if(window.confirm('Replace the opening for '+p.name+' with the prior ShopDesk closing? Check archive-only dues separately.'))
    send('opening',{party:p.id,period,revision:(latest?.revision||0)+1,side:closing<0n?'Credit':'Debit',amount:(Number(closing<0n?-closing:closing)/100).toFixed(2),reason:'Closing on 31 March '+period,closing:prior})}}>Use prior closing</button>}
 </div>}
 <p>Only posted ShopDesk activity for this account carries forward. Verify archive-only dues separately.</p>
 {latest&&!change?<button className="secondary" onClick={()=>setChange(true)}>Correct opening</button>:
 <form className="fields" onSubmit={async e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.currentTarget))
  if(await send('opening',{...data,party:p.id,period,revision:(latest?.revision||0)+1}))setChange(false)
 }}>
 <label>Direction<select name="side" defaultValue={latest?.side||(p.kind==='Supplier'?'Credit':'Debit')}>
 <option value="Debit">They owe the shop (debit)</option><option value="Credit">The shop owes them (credit)</option></select></label>
 <label>Opening amount (₹)<input name="amount" min={0} max="9999999999.99" required step="0.01" type="number" defaultValue={latest?(latest.amount/100).toFixed(2):''}/></label>
 <label>{latest?'Correction reason':'Source or reference'}<input name="reason" required maxLength={180}/></label>
 <div className="actions"><button disabled={busy}>{latest?'Save correction':'Save opening'}</button>{latest&&<button className="secondary" type="button" onClick={()=>setChange(false)}>Cancel</button>}</div>
 </form>}</article>
 {latest&&<article className="stocktable"><h3>Opening history</h3><p>Only the latest revision is used. Previous values are retained for review.</p>
 <table className="n3"><thead><tr><th>Recorded</th><th>Revision</th><th>Balance</th><th>Reference</th></tr></thead><tbody>{history.map(x=><tr key={x.revision}><td>{showTime(x.created)}</td><td>{x.revision===latest.revision?'Current':'Prior'} · {x.revision}</td><td><Balance entry={x}/></td><td>{x.reason}</td></tr>)}</tbody></table></article>}
 </>}
 </>
}
export function Directory(props:Props){
 const [revision,reset]=useState(0)
 const {supplier,v}=props,b=v.book!
 const [selected,select]=useState(0),[edit,editing]=useState(false),[q,search]=useState(''),[farmers,filter]=useState(false)
 const person=b.people.find(r=>r.id===selected)
 const section=props.all?'account':supplier?'supplier':'customer'
 useRecordScroll(edit||!!person)
 if(edit)return <Editor {...props} person={person} exit={saved=>{editing(false);if(saved){search('');filter(false);select(0)}}}/>
 if(person)return <Ledger {...props} p={person} edit={()=>editing(true)} back={()=>select(0)}/>
 const latest=new Map(b.entries.map(e=>[e.party,e]))
 const key=q.trim().toLowerCase()
 const rows=b.people.filter(r=>(props.all||(supplier?['Supplier','Both','FarmerSupplier'].includes(r.kind):r.kind!=='Supplier'))&&(!farmers||r.kind.startsWith('Farmer'))&&
 ([r.name,r.code,r.phone,r.mandal,r.village,r.gstin].join(' ').toLowerCase().includes(key)||(/^\d+$/.test(key)&&r.phone.replace(/\D/g,'').includes(key))))
 return <div className={props.master&&!props.all?'splitEntry':'directory'}>
 {props.master&&<Editor {...props} key={revision} exit={saved=>{reset(n=>n+1);if(saved){search('');filter(false)}}}/>}
 <section className="directoryList">{props.master&&<h3>{props.all?'Accounts List':'Farmers & Customers'}</h3>}
 <div className="actions catalogue"><input placeholder="Find by name, code, phone or locality" aria-label="Find contact" value={q} onChange={e=>search(e.target.value)}/>
 {!supplier&&<button className="secondary" aria-pressed={farmers} onClick={()=>filter(!farmers)}>Farmers only</button>}
 {!props.master&&<button onClick={()=>editing(true)}><Plus size={16}/>Add {section}</button>}</div>
 <article className="stocktable">{!rows.length?<><ContactRound/><h3>{q||farmers?'No matching profiles':'No '+section+' profiles yet'}</h3><p>{q||farmers?'Try another name or clear the filters.':'Create a profile to record contact details and an opening balance.'}</p></>:
 <><p>{rows.length} shown · {v.profile?.active?'Opening balances for the selected year':'Choose a year in Business to see openings'}</p>
 <table className="n3 n4"><thead><tr><th>Name / Code</th><th>Location / Phone</th><th>Opening</th><th>Credit limit</th><th><span className="srOnly">Actions</span></th></tr></thead>
 <tbody>{rows.map(r=><tr key={r.id}><td><strong>{r.name}</strong><div>{r.code} · {labels[r.kind]}</div></td>
 <td>{[r.village,r.mandal].filter(Boolean).join(', ')||'—'}<div>{r.phone}</div></td>
 <td data-label="Opening"><Balance entry={latest.get(r.id)}/>{v.priorClosing?.[r.id]!==undefined&&<small>Prior close {money(BigInt(v.priorClosing[r.id]))} · {BigInt(v.priorClosing[r.id])===BigInt(latest.get(r.id)?.amount||0)*(latest.get(r.id)?.side==='Credit'?-1n:1n)?'Matched':'Review opening'}</small>}</td><td data-label="Credit limit">{r.credit===null?'—':rupees(r.credit)}</td><td><button className="secondary" onClick={()=>select(r.id)}>View</button></td></tr>)}</tbody></table></>}
 </article></section></div>
}
