import {useMemo,useState} from 'react'
import type {Command,View} from '../shared/types'
import {money} from '../shared/payables'
import {yearName} from '../shared/yearOpening'
type Props={v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
type Row={amount:string,side:'Debit'|'Credit'}
const limit=100,valid=(x:string)=>/^\d{1,10}(\.\d{1,2})?$/.test(x)
export function Openings({v,busy,send}:Props){
 const year=v.profile!.active!,[edits,edit]=useState<Record<number,Row>>({}),[query,search]=useState(''),[only,filter]=useState(false),[checked,check]=useState(false)
 const saved=useMemo(()=>new Map(v.book!.entries.map(e=>[e.party,e])),[v.book])
 const people=useMemo(()=>[...v.book!.people].sort((a,b)=>a.name.localeCompare(b.name)),[v.book])
 const row=(id:number,kind:string):Row=>{const e=saved.get(id);return edits[id]||{amount:e?(e.amount/100).toFixed(2):'',side:e?.side||(kind==='Supplier'?'Credit':'Debit')}}
 const cents=(x:string)=>BigInt(Math.round(Number(x)*100))
 const changed=people.filter(p=>{const x=edits[p.id],e=saved.get(p.id);return x&&(!valid(x.amount)?!!x.amount||!!e?.amount:e?cents(x.amount)!==BigInt(e.amount)||!!e.amount&&x.side!==e.side:cents(x.amount)>0n)})
 const bad=changed.filter(p=>!valid(edits[p.id].amount))
 const totals=people.reduce((n,p)=>{const x=row(p.id,p.kind);if(valid(x.amount))n[x.side]+=cents(x.amount);return n},{Debit:0n,Credit:0n})
 const needle=query.trim().toLowerCase()
 const found=people.filter(p=>[p.name,p.code,p.village,p.phone].some(x=>x.toLowerCase().includes(needle))&&(!only||edits[p.id]||!!saved.get(p.id)?.amount))
 const change=(id:number,kind:string,x:Partial<Row>)=>{check(false);edit(old=>({...old,[id]:{...row(id,kind),...x}}))}
 return <form className="openingsDesk" onSubmit={async e=>{e.preventDefault()
  if(!checked||bad.length||!changed.length)return
  const reason=String(new FormData(e.currentTarget).get('openingReason'))
  if(await send('openings',{period:year,reason,rows:changed.map(p=>({party:p.id,revision:(saved.get(p.id)?.revision||0)+1,...edits[p.id]}))})){edit({});check(false)}
 }}><fieldset disabled={busy}>
 <article><h3>Dues on 1 April {year}</h3><p>Enter what each customer owed you and what you owed each supplier at the start of FY {yearName(year)}. Take the figures from your old books. Accounts with no balance can stay empty.</p>
 <div className="counts"><section>Customers and others owe the shop<b>{money(totals.Debit)}</b></section><section>The shop owes<b>{money(totals.Credit)}</b></section><section>Accounts to save<b>{changed.length}</b></section></div></article>
 <article><div className="fields"><label>Find an account<input type="search" name="openingSearch" value={query} onChange={e=>search(e.target.value)} placeholder="Name, code, village or phone"/></label>
 <label className="checkline"><input type="checkbox" checked={only} onChange={e=>filter(e.target.checked)}/>Only accounts with an amount</label></div>
 {found.length?<div className="stocktable openingTable"><table><thead><tr><th>Account</th><th>Type</th><th>Place</th><th>Amount ₹</th><th>Meaning</th></tr></thead><tbody>
 {found.slice(0,limit).map(p=>{const x=row(p.id,p.kind);return <tr key={p.id}><td><b>{p.name}</b><div>{p.code}</div></td><td>{p.kind}</td><td>{p.village}</td>
 <td><input aria-label={'Opening for '+p.name+' '+p.code} name={'opening'+p.id} inputMode="decimal" aria-invalid={!!x.amount&&!valid(x.amount)} value={x.amount} onFocus={e=>e.target.select()} onChange={e=>change(p.id,p.kind,{amount:e.target.value.trim()})}/></td>
 <td><select aria-label={'Meaning for '+p.name+' '+p.code} value={x.side} onChange={e=>change(p.id,p.kind,{side:e.target.value as Row['side']})}><option value="Debit">Owes the shop</option><option value="Credit">Shop owes them</option></select></td></tr>})}
 </tbody></table></div>:<p>No matching accounts. Add customers and suppliers first.</p>}
 {found.length>limit&&<p>Showing {limit} of {found.length} accounts. Search to find the others. Amounts you typed are kept.</p>}</article>
 <article><h3>Check and save</h3>{bad.length>0&&<p role="alert">Enter an amount such as 1500 or 1500.50 for {bad.slice(0,3).map(p=>p.name).join(', ')}. Use 0 to clear a saved opening.</p>}
 <label>Source<input name="openingReason" required maxLength={180} defaultValue="Old books"/></label>
 <label className="checkline"><input type="checkbox" checked={checked} disabled={!changed.length||!!bad.length} onChange={e=>check(e.target.checked)}/>I compared both totals with my old books</label>
 <div className="actions"><button disabled={!checked||!!bad.length||!changed.length}>Save {changed.length||''} opening {changed.length===1?'balance':'balances'}</button></div>
 <p>All rows are saved together or not at all. Earlier values stay in each account’s history.</p></article></fieldset></form>
}
