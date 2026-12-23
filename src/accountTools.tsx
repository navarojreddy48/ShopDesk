import {showDate} from '../shared/dates'
import {useEffect,useRef,useState} from 'react'
import type {View,Command} from '../shared/types'
import {ageing} from '../shared/ageing'
import {collectionPlan} from '../shared/collection'
import {money} from '../shared/payables'
import {journal} from '../shared/cash'
import {notes,noteTotal,bankLines,reconciliation} from '../shared/closingReview'
import {ShareLedger} from './accounts'

type Props={v:View,date:string,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
const cents=(s:string)=>/^\d{1,10}(\.\d{1,2})?$/.test(s)?Math.round(+s*100):NaN
function Collect({v,date,busy,send,id,done}:Props&{id:number,done:()=>void}){
 const [amount,enter]=useState(''),[method,choose]=useState('Cash'),[note,change]=useState('')
 const [review,set]=useState(false),[request]=useState(()=>crypto.randomUUID())
 const n=cents(amount),plan=collectionPlan(v,id,date,n)
 const valid=n>0&&n<=plan.limit
 return <section className="outputTools accountPanel">
 <h3>Collect up to {money(BigInt(plan.limit))}</h3>
 {!plan.limit&&<p>There are no eligible unpaid bills or opening dues for this date. Check the latest ledger before collecting.</p>}
 <fieldset disabled={busy||review} className="fields">
 <label>Amount ₹<input name="collectDue" inputMode="decimal" value={amount} onChange={e=>enter(e.target.value)}/></label>
 <label>Payment method<select value={method} onChange={e=>choose(e.target.value)}>{['Cash','UPI','Card','Bank'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Reference (optional)<input value={note} maxLength={60} onChange={e=>change(e.target.value)}/></label>
 </fieldset>
 {amount&&!valid&&<p role="alert">Enter a positive amount within the available balance, using up to two decimal places.</p>}
 {valid&&<p>{method} · {money(BigInt(n))} on {showDate(date)} · {plan.parts.map(p=>(p.invoice||'Opening balance')+' '+money(BigInt(p.value))).join(' · ')}</p>}
 <div className="actions">{review&&<button className="secondary" disabled={busy} onClick={()=>set(false)}>Edit payment</button>}
 <button disabled={busy||!valid} onClick={async()=>{
  if(!review){set(true);return}
  const parts=plan.parts.map(p=>({...p,invoice:v.sales?.find(s=>s.number===p.invoice)?.internalNumber||p.invoice}))
  if(await send('cash',{kind:'Collection',period:v.profile!.active,customer:id,request,amount:n,date,method,note,parts}))done()
  else set(false)
 }}>{review?'Confirm collection':'Review collection'}</button></div>
 </section>
}

export function Villages(props:Props&{open:(id:number)=>void}){
 const {v,date,open}=props
 const [place,filter]=useState(''),[query,find]=useState(''),[id,pick]=useState(0),[action,mode]=useState('')
 const [notice,say]=useState('')
 const village=(s:string)=>s.trim().replace(/\s+/g,' ').toUpperCase()||'Unassigned'
 const people=v.book!.people.filter(p=>p.kind!=='Supplier')
 const dues=new Map(ageing(v,date).map(r=>[r.p.id,r.net]))
 const paid=new Map<number,bigint>()
 const bills=new Map(v.sales!.map(s=>[s.number,s.draft.party]))
 const credit=(id:number,n:number)=>paid.set(id,(paid.get(id)||0n)+BigInt(n))
 for(const c of v.cash!)if(c.date===date&&c.customer)credit(c.customer,c.amount)
 for(const e of v.settlements!){
  const party=bills.get(e.input.invoice)
  if(party&&e.input.date===date&&e.input.kind==='Collect')credit(party,e.value)
 }
 const rows=people.map(p=>({p,place:village(p.village),due:dues.get(p.id)||0n,paid:paid.get(p.id)||0n}))
  .filter(r=>r.due>0n||r.paid>0n).sort((a,b)=>a.place.localeCompare(b.place)||Number(b.due-a.due))
 const visible=rows.filter(r=>(!place||place===r.place)&&[r.p.name,r.p.code,r.p.phone].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const groups=new Map<string,{due:bigint,paid:bigint,count:number}>()
 for(const r of visible){
  const g=groups.get(r.place)||{due:0n,paid:0n,count:0}
  if(r.due>0n){g.due+=r.due;g.count++}
  g.paid+=r.paid;groups.set(r.place,g)
 }
 const selected=visible.find(r=>r.p.id===id)
 // The panel opens above the list, so bring it into view when a row below is chosen.
 const panel=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(id)panel.current?.scrollIntoView?.({block:'center'})},[id,action])
 return <>
 <div className="fields outputTools"><label>Village<select value={place} onChange={e=>{filter(e.target.value);pick(0)}}><option value="">All villages</option>{[...new Set([...rows.map(x=>x.place),...(place?[place]:[])])].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Customer search<input type="search" value={query} placeholder="Name, phone or code" onChange={e=>{find(e.target.value);pick(0)}}/></label></div>
 <p>{place||'All villages'} · {showDate(date)} · Outstanding through this date. Collections show payments on previous dues received this day, excluding checkout payments. Archive-only bills are excluded.</p>
 <div className="counts"><section>Outstanding<b>{money([...groups.values()].reduce((n,g)=>n+g.due,0n))}</b></section><section>Collected on {showDate(date)}<b>{money([...groups.values()].reduce((n,g)=>n+g.paid,0n))}</b></section></div>
 {notice&&<p role="status">{notice}</p>}
 {selected&&<div ref={panel} className="outputTools accountPanel"><div className="row"><strong>{selected.p.name} · {selected.p.code}</strong><button className="secondary" onClick={()=>pick(0)}>Close</button></div>
 {action==='Collect'?<Collect key={id} {...props} id={id} done={()=>{pick(0);say('Collection recorded for '+selected.p.name)}}/>:
 <ShareLedger key={id+':'+selected.due} v={v} id={id} net={selected.due} reminderDate={date}/>}</div>}
 {!!visible.length&&<><div className="stocktable"><table className="n2 n3 n4"><thead><tr><th>Village</th><th>Customers owing</th><th>Outstanding</th><th>Collected</th></tr></thead><tbody>
 {[...groups].map(([name,g])=><tr key={name}><td>{name}</td><td>{g.count}</td><td>{money(g.due)}</td><td>{money(g.paid)}</td></tr>)}</tbody></table></div>
 <h3>Customer balances</h3><div className="stocktable"><table className="n3 n4"><thead><tr><th>Customer</th><th>Village</th><th>Balance</th><th>Collected</th><th className="outputTools">Actions</th></tr></thead><tbody>
 {visible.map(r=><tr key={r.p.id}><td>{r.p.name} · {r.p.code}</td><td>{r.place}</td><td>{money(r.due)}</td><td>{money(r.paid)}</td>
 <td className="outputTools"><div className="actions">{r.due>0n&&['Collect','Remind'].map(a=><button key={a} className="secondary" onClick={()=>{pick(r.p.id);mode(a);say('')}}>{a}</button>)}
 <button className="secondary" onClick={()=>open(r.p.id)}>Ledger</button></div></td></tr>)}</tbody></table></div></>}
 {!visible.length&&<p>No customer dues or collections for these filters.</p>}</>
}

export function Closing({v,date,busy,send,bank}:Props&{bank:boolean}){
 const book=journal(v,date),lines=bankLines(v,date,book)
 const previous=v.cash!.filter(c=>c.statement&&c.date<=date).sort((a,b)=>a.date.localeCompare(b.date)).at(-1)
 const [matched,tick]=useState(()=>new Set(previous?.statement?.matched||[]))
 const [counts,update]=useState(()=>notes.map(()=>'')),[value,enter]=useState(''),[note,change]=useState('')
 const [only,filter]=useState(false),[review,set]=useState(false),[message,say]=useState('')
 const {pending,expected,outstanding}=reconciliation(lines,matched,book.bankEnd)
 const loose=cents(value||'0'),amount=bank?(value.startsWith('-')?-cents(value.slice(1)):cents(value)):noteTotal(counts.map(Number),loose)
 const valid=Number.isSafeInteger(amount)&&(bank||amount>=0)&&Math.abs(amount)<=999999999999&&(bank||counts.every(n=>/^\d{0,7}$/.test(n))&&(!!value||counts.some(Boolean)))
 const difference=valid?BigInt(amount)-(bank?expected:book.closing):0n
 const history=v.cash!.filter(c=>c.date===date&&!!(bank?c.statement:c.closing))
 const last=history.at(-1)
 return <>
  {!bank&&<p>Opening cash {money(book.cash)} · In {money(book.today.reduce((s,r)=>r.cash>0n?s+r.cash:s,0n))} · Out {money(book.today.reduce((s,r)=>r.cash<0n?s-r.cash:s,0n))}</p>}
 <h3>{bank?'Bank statement through ':'Cash drawer on '}{showDate(date)}</h3>
 {!!book.pending.length&&<p role="alert">Assign payment methods to {book.pending.length} supplier payments in New voucher before closing.</p>}
 {last&&<p>Last saved {money(BigInt(last.amount))} · {last.note} · {history.length} review(s)
 {BigInt((last.statement||last.closing)!.expected)!==(bank?book.bankEnd:book.closing)&&' · Book balance changed since review'}</p>}
 <fieldset disabled={busy||review} className="outputTools">
 {bank?<><p>Tick posted entries found on the bank statement. Matches carry forward from the latest review through this date. The opening bank balance is assumed cleared.</p>
 <label className="checkline"><input type="checkbox" checked={only} onChange={e=>filter(e.target.checked)}/>Unmatched only</label>
 <div className="stocktable bankLines"><table className="n4"><thead><tr><th>Cleared</th><th>Date</th><th>Entry</th><th>Amount</th></tr></thead><tbody>
 {lines.filter(l=>!only||!matched.has(l.key)).map(l=><tr key={l.key}><td><input type="checkbox" aria-label={'Cleared '+l.label} checked={matched.has(l.key)} onChange={e=>{
  const next=new Set(matched);if(e.target.checked)next.add(l.key);else next.delete(l.key);tick(next)
 }}/></td><td>{showDate(l.date)}</td><td>{l.label}</td><td>{money(l.amount)}</td></tr>)}</tbody></table></div></>:
 <div className="noteGrid">{notes.map((n,i)=><label key={n}>₹{n} ×<input name={'notes'+n} type="number" min="0" step="1" value={counts[i]} onChange={e=>update(counts.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>}
 <div className="fields"><label>{bank?'Statement closing ₹':'Other cash and coins ₹'}<input name="closingAmount" inputMode="decimal" value={value} onChange={e=>enter(e.target.value)}/></label>
 <label>Reference or explanation<input maxLength={160} name="closingNote" value={note} onChange={e=>change(e.target.value)}/></label></div>
 </fieldset>
 {bank&&<p>Book balance {money(book.bankEnd)} · {outstanding.length} unmatched totalling {money(pending)}</p>}
 <div className="counts"><section>{bank?'Expected statement':'Expected cash'}<b>{money(bank?expected:book.closing)}</b></section><section>{bank?'Statement':'Counted'}<b>{valid?money(BigInt(amount)):'—'}</b></section><section>Difference<b>{valid?money(difference):'—'}</b></section></div>
 {difference!==0n&&<p className="warn">Explain the difference before saving. A review does not adjust the ledger.</p>}
 <div className="actions outputTools">{review&&<button className="secondary" disabled={busy} onClick={()=>set(false)}>Edit review</button>}
 <button disabled={busy||!valid||!!book.pending.length||difference!==0n&&!note.trim()} onClick={async()=>{
  if(!review){say('');set(true);return}
  const details=bank?{statement:{expected:Number(book.bankEnd),matched:lines.filter(l=>matched.has(l.key)).map(l=>l.key),pending:Number(pending),lineCount:lines.length}}:
   {closing:{expected:Number(book.closing),counts:counts.map(Number),loose}}
  if(await send('cash',{request:crypto.randomUUID(),date,period:v.profile!.active,kind:bank?'Bank review':'Count',account:bank?'Bank':'Cash',payment:null,amount,note:note.trim()||(bank?'Bank reconciliation':'Daily cash closing'),...details}))say('Review saved. Book balances unchanged.')
  set(false)
 }}>{review?'Confirm review':bank?'Review statement':'Review cash count'}</button></div>
 {message&&<p role="status">{message}</p>}
 {!!history.length&&<div className="stocktable"><table className="n2 n3 n4"><thead><tr><th>Review</th><th>Expected</th><th>Actual</th><th>Difference</th><th>Reference</th></tr></thead><tbody>
 {history.map((c,i)=>{const expected=BigInt((c.statement||c.closing)!.expected)-BigInt(c.statement?.pending||0)
 return <tr key={c.request}><td>{i+1}</td><td>{money(expected)}</td><td>{money(BigInt(c.amount))}</td><td>{money(BigInt(c.amount)-expected)}</td><td>{c.note}{c.statement&&<small> · {c.statement.matched.length} of {c.statement.lineCount} cleared</small>}
 {c.closing&&<small> · {[...c.closing.counts.map((n,i)=>n?'₹'+notes[i]+' × '+n:''),c.closing.loose?'Other '+money(BigInt(c.closing.loose)):''].filter(Boolean).join(', ')||'Empty drawer'}</small>}</td></tr>})}</tbody></table></div>}
 </>
}
