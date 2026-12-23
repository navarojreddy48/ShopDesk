import {useState} from 'react'
import type {Command,View} from '../shared/types'
import {money} from '../shared/payables'
import {batchLabel} from '../shared/stockFlow'
import {changes,yearName,type YearPlan} from '../shared/yearOpening'

const side=(value:string)=>{const n=BigInt(value);return n===0n?'Settled':(n<0n?'Payable ':'Receivable ')+money(n<0n?-n:n)}
const paise=(text:string)=>{const [,minus,whole,part='']=/^(-?)(\d+)(?:\.(\d*))?$/.exec(text)!;return Number(whole+part.padEnd(2,'0'))*(minus?-1:1)}
type Props={v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
export function YearNotice({v,go}:{v:View,go:(tab:string)=>void}){
 const p=v.yearPlan
 if(v.nextStarted)return <p className="warn">FY {yearName(v.profile!.active!+1)} has already been opened from this year. After changing records here, select that year and use Update opening.</p>
 if(!p||!changes(p))return null
 return <div className="warn yearNotice"><span>{p.revision?'Balances for FY '+yearName(p.to-1)+' have changed since they were carried forward.':'FY '+yearName(p.to)+' has not been opened. Stock, dues, cash and bank are still in FY '+yearName(p.to-1)+'.'}</span>
 <button onClick={()=>go('Year opening')}>{p.revision?'Review changes':'Start FY '+yearName(p.to)}</button></div>
}
export function YearOpening(props:Props){
 const {v}=props,p=v.yearPlan,year=v.profile!.active!
 if(!p)return <article><h3>Nothing to carry forward</h3><p>{v.profile!.years.includes(year-1)?'FY '+yearName(year)+' was imported with its own products, parties and stock.':'No records exist for FY '+yearName(year-1)+'. Select the year you want to open from Business or the dashboard.'}</p></article>
 return <Review key={p.fingerprint} {...props} p={p}/>
}
function Review({v,busy,send,p}:Props&{p:YearPlan}){
 const [lots,setLots]=useState<number[]>([]),[parties,setParties]=useState<number[]>([]),[accounts,setAccounts]=useState<string[]>([])
 const [counted,count]=useState({Cash:'',Bank:''}),[shortages,accept]=useState(false),[checked,check]=useState(false)
 const [request]=useState(()=>crypto.randomUUID())
 const from=yearName(p.to-1),to=yearName(p.to),again=p.revision>0
 const batches=new Map(v.inventory!.lots.map(l=>[l.id,l])),products=new Map(v.inventory!.products.map(x=>[x.id,x])),people=new Map(v.book!.people.map(x=>[x.id,x]))
 const batch=(id:number)=>{const l=batches.get(id),x=products.get(l?.product||0);return x?x.name+' · '+batchLabel(l!.number):'Batch ID '+id}
 const party=(id:number)=>{const x=people.get(id);return x?x.name+' · '+x.code:'Account ID '+id}
 const typedLots=p.stock.filter(x=>x.entered!==undefined),typedDues=p.dues.filter(x=>x.entered)
 const below=p.stock.filter(x=>x.change<0&&x.result<0&&(x.entered===undefined||lots.includes(x.lot)))
 const flip=<T,>(list:T[],x:T)=>list.includes(x)?list.filter(y=>y!==x):[...list,x]
 const bad=(['Cash','Bank'] as const).some(k=>counted[k]&&!(k==='Cash'?/^\d{1,10}(\.\d{1,2})?$/:/^-?\d{1,10}(\.\d{1,2})?$/).test(counted[k]))
 const cashBelow=p.cash.some(c=>c.account==='Cash'&&!c.counted&&!c.entered&&BigInt(c.closing)<0n)&&!counted.Cash
 const amounts={...(counted.Cash?{Cash:paiseSafe(counted.Cash)}:{}),...(counted.Bank?{Bank:paiseSafe(counted.Bank)}:{})}
 const pending=changes(p)+lots.length+parties.length+accounts.length+Object.keys(amounts).length
 const nothing=again&&!pending
 return <form className="yearOpening" onSubmit={e=>{e.preventDefault();if(!checked||bad||cashBelow||below.length&&!shortages)return
  send('openYear',{to:p.to,request,fingerprint:p.fingerprint,shortages,lots,parties,accounts,counted:amounts})}}>
 <fieldset disabled={busy}>
 <article><small>{again?'UPDATE OPENING':'START NEW YEAR'}</small><h3>FY {to} from FY {from}</h3>
 <p>{again?'Only differences since the last opening are posted. Entries already made in FY '+to+' are kept.':'Balances on 31 March '+p.to+' become the opening on 1 April '+p.to+'. FY '+from+' records are not changed.'}</p>
 {(p.drafts>0||p.pending>0||p.cash.some(c=>c.missing))&&<div className="warn"><b>Check FY {from} first</b><ul>
 {p.drafts>0&&<li>{p.drafts} unposted draft{p.drafts===1?' stays':'s stay'} in FY {from}.</li>}
 {p.pending>0&&<li>{p.pending} supplier payment{p.pending===1?' has':'s have'} no cash or bank method, so closing cash and bank are incomplete.</li>}
 {p.cash.filter(c=>c.missing).map(c=><li key={c.account}>No {c.account.toLowerCase()} opening was entered for FY {from}. Enter the actual {c.account.toLowerCase()} balance below.</li>)}</ul></div>}
 <div className="counts"><section>Imported products and parties<b>{(p.products+p.parties).toLocaleString('en-IN')}</b></section>
 <section>Batches with a balance<b>{p.totals.batches}</b></section><section>Below zero<b>{p.totals.shortages}</b></section>
 <section>Customer dues<b>{money(BigInt(p.totals.receivable))}</b></section><section>Supplier dues<b>{money(BigInt(p.totals.payable))}</b></section></div></article>

 <article><h3>Stock · {p.stock.length-typedLots.length} batch{p.stock.length-typedLots.length===1?'':'es'} to {again?'update':'carry'}</h3>
 {p.stock.length>0&&<details><summary>View batches</summary><div className="stocktable"><table className="n2 n3 n4"><thead><tr><th>Batch</th><th>31 March closing</th><th>Change to post</th><th>FY {to} stock after</th></tr></thead>
 <tbody>{p.stock.filter(x=>x.entered===undefined).map(x=><tr key={x.lot}><td>{batch(x.lot)}</td><td>{x.closing/1000}</td><td>{x.change>0?'+':''}{x.change/1000}</td><td>{x.result/1000}</td></tr>)}</tbody></table></div></details>}
 {typedLots.length>0&&<><p>These batches already have a typed opening. Tick a batch to use the 31 March closing instead.</p><div className="stocktable"><table className="n3 n4"><thead><tr><th>Use closing</th><th>Batch</th><th>Typed</th><th>31 March closing</th></tr></thead>
 <tbody>{typedLots.map(x=><tr key={x.lot}><td><input type="checkbox" aria-label={'Use closing for '+batch(x.lot)} checked={lots.includes(x.lot)} onChange={()=>setLots(flip(lots,x.lot))}/></td><td>{batch(x.lot)}</td><td>{x.entered!/1000}</td><td>{x.closing/1000}</td></tr>)}</tbody></table></div></>}
 {below.length>0&&<div className="warn"><b>{below.length} batch{below.length===1?' ends':'es end'} below zero</b><ul>{below.slice(0,10).map(x=><li key={x.lot}>{batch(x.lot)} · {x.result/1000}</li>)}</ul>{below.length>10&&<p>And {below.length-10} more in the batch list.</p>}
 <label className="checkline"><input type="checkbox" name="shortages" checked={shortages} onChange={e=>accept(e.target.checked)}/>Carry these shortages. I will correct them after a physical count.</label></div>}</article>

 <article><h3>Customer and supplier dues · {p.dues.length-typedDues.length} account{p.dues.length-typedDues.length===1?'':'s'} to {again?'update':'carry'}</h3>
 <p>Only dues recorded in ShopDesk are included. Bill dates are kept for ageing.</p>
 {p.dues.length>typedDues.length&&<details><summary>View accounts</summary><div className="stocktable"><table className="n2 n3"><thead><tr><th>Account</th><th>Current opening</th><th>31 March closing</th></tr></thead>
 <tbody>{p.dues.filter(x=>!x.entered).map(x=><tr key={x.party}><td>{party(x.party)}</td><td>{x.current===null?'—':side(x.current)}</td><td>{side(x.closing)}</td></tr>)}</tbody></table></div></details>}
 {typedDues.length>0&&<><p>These accounts have a typed opening. Tick an account to use the 31 March closing instead.</p><div className="stocktable"><table className="n3 n4"><thead><tr><th>Use closing</th><th>Account</th><th>Typed</th><th>31 March closing</th></tr></thead>
 <tbody>{typedDues.map(x=><tr key={x.party}><td><input type="checkbox" aria-label={'Use closing for '+party(x.party)} checked={parties.includes(x.party)} onChange={()=>setParties(flip(parties,x.party))}/></td><td>{party(x.party)}</td><td>{side(x.current!)}</td><td>{side(x.closing)}</td></tr>)}</tbody></table></div></>}</article>

 <article><h3>Cash and bank</h3><p>Enter the counted cash or bank statement amount if it differs. That amount then stays fixed when March changes.</p>
 <div className="fields">{p.cash.map(c=><div key={c.account}><b>{c.account} · Book closing {money(BigInt(c.closing))}</b>
 <p>{c.current===null?'No opening yet':(c.counted?'Counted opening ':c.entered?'Typed opening ':'Current opening ')+money(BigInt(c.current))}</p>
 <label>{c.account==='Cash'?'Counted cash (₹)':'Statement balance (₹)'}<input name={'counted'+c.account} inputMode="decimal" autoComplete="off" value={counted[c.account]} onChange={e=>count({...counted,[c.account]:e.target.value.trim()})}/></label>
 {c.entered&&!counted[c.account]&&String(c.current)!==c.closing&&<label className="checkline"><input type="checkbox" checked={accounts.includes(c.account)} onChange={()=>setAccounts(flip(accounts,c.account as string))}/>Use the book closing instead</label>}</div>)}</div>
 {bad&&<p role="alert">Enter amounts with up to two decimal places.</p>}{cashBelow&&<p role="alert">Book cash is below zero. Enter the counted cash.</p>}</article>

 <article>{nothing?<p role="status">FY {to} matches the closing balances of FY {from}. Nothing needs to be posted.</p>:<>
 <label className="checkline"><input type="checkbox" name="checked" checked={checked} onChange={e=>check(e.target.checked)}/>I have checked these balances</label>
 <p>A verified safety backup is made first. There is no one-click undo.</p></>}
 {!p.open&&<p className="warn">You can review now. Confirming is available from 1 April {p.to}.</p>}
 {!nothing&&<button disabled={!p.open||!checked||bad||cashBelow||below.length>0&&!shortages}>{again?'Update opening':'Start FY '+to}</button>}</article>
 </fieldset></form>
}
const paiseSafe=(text:string)=>{try{return paise(text)}catch{return 0}}
