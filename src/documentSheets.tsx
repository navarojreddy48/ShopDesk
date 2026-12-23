import {showDate,dateText} from '../shared/dates'
import {useState} from 'react'
import type {View} from '../shared/types'
import type {transactions} from '../shared/history'
import {money} from '../shared/payables'
import {Heading} from './output'
import {Grid} from './table'

function Sheet({v,title,refNo,date,children}:{v:View,title:string,refNo:string,date:string,children:React.ReactNode}){
 return <div className="reports saleCopy paperSheet">
  <Heading title={title+' · '+refNo}/>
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
export function VoucherList({v}:{v:View}){
 const [query,search]=useState(''),[selected,pick]=useState('')
 const manual=v.cash!.filter(c=>!['Supplier method','Opening','Count','Bank review'].includes(c.kind)).map(c=>({
  refNo:'CV-'+c.period+'-'+c.request.slice(0,12).toUpperCase(),id:c.request,date:c.date,kind:c.kind,
  account:c.kind==='Deposit'?'Cash to bank':c.kind==='Withdrawal'?'Bank to cash':c.account,
  party:v.book!.people.find(p=>p.id===c.customer)?.name||'',note:c.note,amount:BigInt(c.amount)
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
  <Sheet v={v} title={entry.kind+' voucher'} refNo={entry.refNo} date={entry.date}>
   {entry.party&&<><h3>{entry.kind==='Supplier payment'?'Supplier':'Customer'}</h3><p>{entry.party}</p></>}
   <Grid heads={['Account','Description','Amount']} rows={[[entry.account,entry.note,money(entry.amount)]]}/>
   <h3 className="paperTotal">Voucher total {money(entry.amount)}</h3>
  </Sheet></>
 const matches=rows.filter(x=>[dateText(x.date),x.refNo,x.kind,x.account,x.party,x.note].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 return <article><h3>Voucher printing</h3>
  <label>Find voucher<input type="search" placeholder="Reference, date, supplier or reason" value={query} onChange={e=>search(e.target.value)}/></label>
  {matches.length?<div className="stocktable"><table className="n5"><thead><tr>{['Date','Reference','Type','Party / Note','Amount','View'].map(t=><th key={t}>{t}</th>)}</tr></thead>
  <tbody>{matches.map(x=><tr key={x.id}><td>{showDate(x.date)}</td><td>{x.refNo}</td><td>{x.kind}</td><td>{[x.party,x.note].filter(Boolean).join(' · ')}</td><td>{money(x.amount)}</td><td><button className="secondary" onClick={()=>pick(x.id)}>Open voucher</button></td></tr>)}</tbody></table></div>:<p>No matching vouchers for this year.</p>}
 </article>
}
