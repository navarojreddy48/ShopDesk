import {showDate,dateText} from '../shared/dates'
import {useState} from 'react'
import type {Command,View} from '../shared/types'
import type {Voucher} from '../desktop/cash'
import type {transactions} from '../shared/history'
import {money} from '../shared/payables'
import {Heading} from './output'
import {Grid} from './table'

function Sheet({v,title,refNo,date,children}:{v:View,title:string,refNo:string,date:string,children:React.ReactNode}){
 return <div className="reports saleCopy paperSheet">
  <Heading title={title+' · '+refNo} screen={title+' · '+refNo}/>
  <article>
   <header><div><h2>{v.shop}</h2><p>{v.profile?.address}</p>
   {v.profile?.gstin&&<p>GSTIN {v.profile.gstin}</p>}</div>
   <div><h3>{title}</h3><p>{refNo}</p><p>{showDate(date)}</p></div></header>
   {children}
   <div className="signOff"><span>Prepared by</span><span>Received by</span></div>
  </article>
 </div>
}
export function PurchaseReturnSheet({v,one}:{v:View,one:ReturnType<typeof transactions>[number]}){
 const imported=one.id.startsWith('original-')
 const doc=v.purchases!.docs.find(d=>String(d.id)===one.id)
 const supplier=v.book!.people.find(p=>p.id===doc?.party)
 return <Sheet v={v} title="Purchase return" refNo={one.ref} date={one.date}>
  <h3>Supplier</h3><p>{one.party}</p>
  {supplier?.address&&<p>{supplier.address}</p>}
  {supplier?.gstin&&<p>Supplier GSTIN {supplier.gstin}</p>}
  {one.note&&<p>{imported?'':'Reason · '}{one.note}</p>}
  <Grid heads={['Item / Batch','Quantity',imported?'Original rate':'Source document',imported?'Amount':'Credit']}
    rows={one.details.map(l=>[l.item,l.qty,l.source,money(l.amount)])}/>
  <h3 className="paperTotal">{imported?'Original return total':'Supplier credit'} {money(one.amount)}</h3>
  {!imported&&one.details.some(l=>l.source.startsWith('Receipt '))&&<p>Items returned against an unbilled receipt reduce stock only.</p>}
 </Sheet>
}
type Row={id:string,date:string,kind:string,refNo:string,amount:bigint}
const undoable=['Expense','Deposit','Withdrawal','Other receipt','Other payment','Supplier payment']
// A posted voucher is never edited. An equal opposite entry cancels it, and both stay in the books.
function Reverse({v,row,busy,send,done}:{v:View,row:Row,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>,done:()=>void}){
 const year=v.profile!.active!,end=(year+1)+'-03-31',now=new Date()
 const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
 const [request]=useState(()=>crypto.randomUUID()),[open,show]=useState(false)
 const old=v.cash!.find(c=>c.request===row.id),doc=v.purchases!.docs.find(d=>d.request===row.id)
 const method=doc&&v.cash!.filter(c=>c.kind==='Supplier method'&&c.payment===doc.id).at(-1)?.account
 if(!undoable.includes(row.kind)||v.cash!.some(c=>c.reverses===row.id))return null
 if(doc&&!method)return <article><p>Assign cash or bank to this payment under New voucher before reversing it.</p></article>
 if(!open)return <div className="actions"><button className="secondary" onClick={()=>show(true)}>Reverse this voucher</button></div>
 return <article><h3>Reverse {row.refNo}</h3><p>This posts an equal opposite entry for {money(row.amount)}. The original stays in the books. Enter the correct voucher afterwards.</p>
 <form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget)
  const entry:Voucher={request,period:year,kind:'Reversal',date:String(f.get('reversalDate')),note:String(f.get('reversalReason')).trim(),reverses:row.id,undoes:row.kind as Voucher['undoes'],
   ...(doc?{supplier:doc.party,payment:doc.id,account:method!,amount:Number(row.amount)}:{payment:null,account:old!.account,amount:old!.amount,...(old!.customer?{customer:old!.customer}:{})})}
  if(await send('cash',entry))done()}}>
 <fieldset disabled={busy}><div className="fields"><label>Reversal date<input name="reversalDate" type="date" required min={row.date} max={end} defaultValue={today>=row.date&&today<=end?today:row.date}/></label>
 <label>Reason<input name="reversalReason" required maxLength={160} pattern=".*\S.*" placeholder="Example: entered twice"/></label></div>
 <div className="actions"><button>Post reversal</button><button type="button" className="secondary" onClick={()=>show(false)}>Cancel</button></div></fieldset></form></article>
}
export function VoucherList({v,busy,send,again}:{v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>,again:()=>void}){
 const [query,search]=useState(''),[selected,pick]=useState('')
 const cv=(c:{period:number,request:string})=>'CV-'+c.period+'-'+c.request.slice(0,12).toUpperCase()
 const numberOf=(request:string)=>{const c=v.cash!.find(x=>x.request===request);return c?cv(c):v.purchases!.docs.find(d=>d.request===request)?.ref||''}
 const undone=new Set(v.cash!.map(c=>c.reverses).filter(Boolean))
 const manual=v.cash!.filter(c=>!['Supplier method','Opening','Count','Bank review'].includes(c.kind)).map(c=>({
  refNo:cv(c),id:c.request,date:c.date,kind:c.undoes?'Reversal of '+c.undoes.toLowerCase():c.kind,
  account:(c.undoes||c.kind)==='Deposit'?(c.undoes?'Bank to cash':'Cash to bank'):(c.undoes||c.kind)==='Withdrawal'?(c.undoes?'Cash to bank':'Bank to cash'):c.account,
  party:v.book!.people.find(p=>p.id===(c.customer||c.supplier))?.name||'',note:c.note+(c.reverses?' · reverses '+numberOf(c.reverses):''),amount:BigInt(c.amount)
 }))
 const methods=new Map(v.cash!.filter(c=>c.kind==='Supplier method').map(c=>[c.payment,c.account]))
 const suppliers=v.purchases!.docs.filter(d=>d.kind==='Payment').map(d=>({
  refNo:d.ref,id:d.request,date:d.date,kind:'Supplier payment',account:methods.get(d.id)||'Unassigned',
  party:v.book!.people.find(p=>p.id===d.party)?.name||'',note:d.note,
  amount:v.purchases!.lines.filter(l=>l.document===d.id).reduce((n,l)=>n+BigInt(l.amount),0n)
 }))
 const rows=[...manual,...suppliers].sort((a,b)=>b.date.localeCompare(a.date))
 const entry=rows.find(x=>x.id===selected)
 if(entry)return <><button className="secondary" onClick={()=>pick('')}>Back to vouchers</button>
  <Reverse key={entry.id} v={v} row={entry} busy={busy} send={send} done={again}/>
  {undone.has(entry.id)&&<p className="warn">This voucher has been reversed.</p>}
  <Sheet v={v} title={entry.kind+' voucher'} refNo={entry.refNo} date={entry.date}>
   {entry.party&&<><h3>{entry.kind==='Supplier payment'?'Supplier':'Customer'}</h3><p>{entry.party}</p></>}
   <Grid heads={['Account','Description','Amount']} rows={[[entry.account,entry.note,money(entry.amount)]]}/>
   <h3 className="paperTotal">Voucher total {money(entry.amount)}</h3>
  </Sheet></>
 const matches=rows.filter(x=>[dateText(x.date),x.refNo,x.kind,x.account,x.party,x.note].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 return <article><h3>Voucher printing</h3>
  <label>Find voucher<input type="search" placeholder="Reference, date, supplier or reason" value={query} onChange={e=>search(e.target.value)}/></label>
  {matches.length?<div className="stocktable"><table className="n5"><thead><tr>{['Date','Reference','Type','Party / Note','Amount','View'].map(t=><th key={t}>{t}</th>)}</tr></thead>
  <tbody>{matches.map(x=><tr key={x.id}><td>{showDate(x.date)}</td><td>{x.refNo}</td><td>{x.kind}{undone.has(x.id)&&' · Reversed'}</td><td>{[x.party,x.note].filter(Boolean).join(' · ')}</td><td>{money(x.amount)}</td><td><button className="secondary" onClick={()=>pick(x.id)}>Open voucher</button></td></tr>)}</tbody></table></div>:<p>No matching vouchers for this year.</p>}
 </article>
}
