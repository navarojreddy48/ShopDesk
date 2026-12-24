import {showDate} from '../shared/dates'
import {Villages,Closing} from './accountTools'
import {Ageing,ShareLedger} from './accounts'
import {VoucherList} from './documentSheets'
import {Heading} from './output'
import {useState} from 'react'
import type {View,Command} from '../shared/types'
import type {Voucher} from '../desktop/cash'
import {money} from '../shared/payables'
import {journal,ledger} from '../shared/cash'

export function CashBook({v,busy,send}:{v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}){
 const year=v.profile!.active
 if(!year)return <article>Choose a financial year in Business to use the cash book.</article>
 return <Book key={year} v={v} year={year} busy={busy} send={send}/>
}
function Book({v,year,busy,send}:{v:View,year:number,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}){
 const start=year+'-04-01',end=(year+1)+'-03-31'
 const now=new Date(),local=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const people=v.book!.people
 const [date,day]=useState(local>end?end:local<start?start:local),[tab,set]=useState('Day book')
 const [kind,choose]=useState<Voucher['kind']>('Expense'),[id,select]=useState(people[0]?.id||0)
 const [paymentsOnly,showPayments]=useState(false)
 const [draft,review]=useState<Voucher>()
 const j=journal(v,date),l=ledger(v,j.lines,id)
 const count=j.counts.at(-1)
 const [physical,setPhysical]=useState('')
 const incoming=j.today.reduce((n,r)=>r.cash>0n?n+r.cash:n,0n)
 const outgoing=j.today.reduce((n,r)=>r.cash<0n?n-r.cash:n,0n)
 const counted=/^\d{1,10}(\.\d{1,2})?$/.test(physical)?BigInt(Math.round(Number(physical)*100)):undefined
 const names=new Map(people.map(p=>[p.id,p.name]))
 const methods=kind==='Supplier method'
 const manual=['Expense','Other receipt','Other payment','Deposit','Withdrawal','Opening','Count']
 const history=v.cash!.filter(a=>a.kind==='Opening'||a.kind==='Supplier method'||(a.date===date&&a.kind==='Count'))
 const tabs=<div className="actions tabs" role="group" aria-label="Cash book section">{['Day book','New voucher','Vouchers','Expenses','Party ledger','Balance ageing','Village collections','Daily closing','Bank reconciliation'].map(t=><button key={t} aria-pressed={tab===t} disabled={!!draft} className={tab===t?'':'secondary'} onClick={()=>set(t)}>{t}</button>)}</div>
 if(tab==='Vouchers')return <>{tabs}<VoucherList v={v} busy={busy} send={send} again={()=>set('New voucher')}/></>
 return <div className={tab==='New voucher'?'reports':'reports saleCopy'}><article>
 {tab!=='New voucher'&&<Heading title={v.shop+' / '+(tab==='Party ledger'?'Statement / '+(people.find(p=>p.id===id)?.code||'')+' / '+(names.get(id)||''):tab)+' / '+(tab==='Day book'?showDate(date):year+'–'+(year+1))}/>}
 {tabs}
 {['Village collections','Daily closing','Bank reconciliation'].includes(tab)&&<>
 <label className="outputTools">Review date<input type="date" name="reviewDate" min={start} max={end} disabled={busy} value={date} onChange={e=>{if(e.target.value>=start&&e.target.value<=end)day(e.target.value)}}/></label>
 {tab==='Village collections'?<Villages key={date} v={v} date={date} busy={busy} send={send} open={party=>{select(party);showPayments(false);set('Party ledger')}}/>:
 <Closing key={tab+date} bank={tab==='Bank reconciliation'} v={v} date={date} busy={busy} send={send}/>}</>}
 {tab==='Balance ageing'&&<Ageing v={v} open={party=>{select(party);showPayments(false);set('Party ledger')}}/>}
 {(tab==='Day book'||tab==='New voucher')&&<>
 <label>Book date<input name="bookDate" type="date" required min={start} max={end} value={date} disabled={!!draft} onChange={e=>{const d=e.target.value;if(d>=start&&d<=end)day(d)}}/></label>
 <div className="counts"><section>Opening cash<b>{money(j.cash)}</b></section><section>Closing cash<b>{money(j.closing)}</b></section><section>Expenses today<b>{money(j.expenses)}</b></section></div>
 <p>Bank including UPI and card · {money(j.bank)} opening / {money(j.bankEnd)} closing</p>
 {j.pending.length>0&&<p className="warn">Provisional balances. Assign a supplier method under New voucher for {j.pending.length} payment(s) through this date.</p>}
 <p>Cash in {money(incoming)} · Cash out {money(outgoing)}</p>
 {count?<p>Counted {money(BigInt(count.amount))} · Difference {money(BigInt(count.amount)-j.closing)}</p>:<p>No closing count for this date.</p>}
 {tab==='Day book'&&<div className="actions"><button className="secondary" onClick={()=>{setPhysical('');choose('Count');set('New voucher')}}>{count?'Recount cash':'Reconcile cash'}</button></div>}
 </>}
 {tab==='Expenses'&&<>
 <h3>Year expenses · {money(j.lines.reduce((sum,x)=>sum+x.expense,0n))}</h3>
 {j.lines.some(x=>x.expense!==0n)?<div className="stocktable"><table className="n4"><thead><tr><th>Date</th><th>Reason</th><th>Account</th><th>Amount</th></tr></thead><tbody>
 {j.lines.filter(x=>x.expense!==0n).map((x,i)=><tr key={i}><td>{showDate(x.date)}</td><td>{x.label}</td><td>{x.cash?'Cash':'Bank'}</td><td>{money(x.expense)}</td></tr>)}
 </tbody></table></div>:<p>No expenses recorded this year.</p>}</>}
 {tab==='Day book'&&<>
 <h3>Daily activity</h3>
 {j.today.length?<div className="stocktable"><table className="n3 n4 n5"><thead><tr><th>Entry</th><th>Account</th><th>Cash</th><th>Bank</th><th>Party change</th></tr></thead><tbody>
 {j.today.map((x,i)=><tr key={i}><td>{x.label}</td><td>{names.get(x.party!)||'—'}</td><td>{money(x.cash)}</td><td>{money(x.bank)}</td><td>{money(x.change)}</td></tr>)}
 </tbody></table></div>:<p>No transactions on this day.</p>}
 <p>Each day starts at the previous book closing. Counts compare physical cash with the current records and never adjust them.</p>
 <h3>Year openings, payment methods and selected day counts</h3>
 {history.map(a=><p key={a.request}>{showDate(a.date)} · {a.kind} · {a.account} · {a.payment?j.payments.find(p=>p.id===a.payment)?.ref:money(BigInt(a.amount))} · {a.note}</p>)}
 </>}
 {tab==='New voucher'&&<form onSubmit={async e=>{
  e.preventDefault()
  if(draft){if(await send('cash',draft)){review(undefined);set('Day book')}return}
  const data=new FormData(e.currentTarget),pay=methods?j.payments.find(p=>p.id===Number(data.get('payment'))):null
  const [whole,fraction='']=String(data.get('voucherAmount')||'0').split('.')
  review({kind,period:year,date:pay?.date||(kind==='Opening'?start:date),amount:Number(whole+fraction.padEnd(2,'0')),note:String(data.get('voucherNote')).trim(),payment:pay?.id||null,account:data.get('account')==='Bank'?'Bank':'Cash',request:crypto.randomUUID()})
 }}>
 <fieldset disabled={!!draft||busy}><div className="fields">
 <label>Entry type<select name="voucherKind" value={kind} onChange={e=>{setPhysical('');choose(e.target.value as Voucher['kind'])}}>{[...manual,'Supplier method'].map(k=><option key={k}>{k}</option>)}</select></label>
 {methods?<label>Supplier payment<select required name="payment"><option value="">Choose payment</option>{j.payments.map(p=><option key={p.id} value={p.id}>{showDate(p.date)} / {names.get(p.party)} / {p.ref} / {money(p.n)} / {p.method||'Unassigned'}</option>)}</select></label>:
 <label>{kind==='Count'?'Physical cash (₹)':'Amount (₹)'}<input key={kind} name="voucherAmount" onChange={e=>setPhysical(e.target.value)} required inputMode="decimal" pattern="[0-9]{1,10}([.][0-9]{1,2})?"/></label>}
 {!['Deposit','Withdrawal','Count'].includes(kind)&&<label>Account<select name="account"><option>Cash</option><option>Bank</option></select></label>}
 <label>Reason or reference<input key={kind} defaultValue={kind==='Count'?'Closing cash count':''} name="voucherNote"  required maxLength={160} pattern=".*\S.*"/></label></div></fieldset>
 {kind==='Count'&&counted!==undefined&&<strong role="status">{counted===j.closing?'Cash matches the book':counted>j.closing?'Cash excess '+money(counted-j.closing):'Cash short '+money(j.closing-counted)}</strong>}
 <p>Deposit moves cash to bank. Withdrawal moves bank funds to cash. Use Other only for amounts outside sales and purchases. No funds are transferred.</p>
 <p>Opening replaces the account opening on {showDate(start)}. The latest count or supplier method replaces the previous selection. History is retained.</p>
 {draft&&<p className="posting">{showDate(draft.date)} · {draft.kind} · {draft.account} · {methods?j.payments.find(p=>p.id===draft.payment)?.ref:money(BigInt(draft.amount))} · {draft.note}</p>}
 <div className="actions">{draft&&<button type="button" className="secondary" disabled={busy} onClick={()=>review(undefined)}>Edit voucher</button>}<button disabled={busy}>{draft?'Confirm voucher':'Review voucher'}</button></div>
 </form>}
 {tab==='Party ledger'&&<><label>Year ledger<select value={id} onChange={e=>select(Number(e.target.value))}>{people.map(p=><option key={p.id} value={p.id}>{p.code} / {p.name} / {p.kind}</option>)}</select></label>
 {!people.length?<p>Create a customer or supplier first.</p>:<>
 <div className="actions"><button className="secondary" onClick={()=>showPayments(!paymentsOnly)}>{paymentsOnly?'Full ledger':'Payment history'}</button></div>
 {!paymentsOnly&&<ShareLedger key={id+':'+l.net} v={v} id={id} net={l.net}/>}
 {paymentsOnly&&<h3>Payment history · balances include all transactions</h3>}
 <p>Positive balances are owed to the shop. Negative balances are owed by the shop.</p>
 <h3>Opening {money(l.initial)} · Closing {money(l.net)}</h3>
 <div className="stocktable"><table className="n3 n4 n5 n6"><thead><tr><th>Date</th><th>Document</th><th>Cash</th><th>Bank / UPI / card</th><th>Change</th><th>Balance</th></tr></thead><tbody>
 {l.rows.filter(r=>!paymentsOnly||r.cash||r.bank||r.label.startsWith('Supplier Payment ')).map((r,i)=><tr key={i}><td>{showDate(r.date)}</td><td>{r.label}</td><td>{money(r.cash)}</td><td>{money(r.bank)}</td><td>{money(r.change)}</td><td>{money(r.balance)}</td></tr>)}
 </tbody></table></div></>}</>}
 </article></div>
}
