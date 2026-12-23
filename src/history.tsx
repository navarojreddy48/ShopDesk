import {showDate} from '../shared/dates'
import {PurchaseReturnSheet} from './documentSheets'
import {useMemo,useState} from 'react'
import {transactions,matching,emptyFilter,type Filter} from '../shared/history'
import type {View} from '../shared/types'
import {money} from '../shared/payables'
import {balanceText} from './settlement'
import {Heading} from './output'
import {Grid} from './table'
import {useRecordScroll} from './scroll'
export function HistoryDesk({v,purchase=false,open,returns=false,saved,remember}:{saved?:Filter,remember?:(f:Filter)=>void,v:View,purchase?:boolean,open?:(id:string)=>void,returns?:boolean}){
 const [local,update]=useState(emptyFilter),filter=saved||local,apply=remember||update,set=(f:Filter)=>apply({...f,page:0}),[chosen,pick]=useState('')
 const page=filter.page||0,go=(n:number)=>apply({...filter,page:n})
 const all=useMemo(()=>transactions(v,purchase),[v,purchase])
 const rows=matching(all,filter),year=v.profile!.active!
 const one=all.find(r=>r.id===chosen)
 useRecordScroll(!!one)
 if(one)return <><button className="secondary" onClick={()=>pick('')}>{purchase?'Back to purchases':'Back to sales'}</button>
 {purchase&&(one.status==='Return'||('type' in one&&one.type==='RP'))?<PurchaseReturnSheet v={v} one={one}/>:<DocumentCopy v={v} one={one}/>}</>
 const title=purchase?'Purchase history':returns?'Sales return lookup':'Sales history'
 return <div className="reports saleCopy"><Heading title={v.shop+' / '+title+' / '+year+'–'+(year+1)}/>
 <article className="searchPanel"><h3>{returns?'Return Details':'Search Transactions'}</h3>{returns&&<p>Open a ShopDesk invoice, then choose Return items. Imported invoices are read-only. Fully returned or cancelled invoices cannot be returned again.</p>}
 <label>{returns?'Original Invoice No':'Reference, party or item'}<input name="historyQuery" placeholder="Reference, name, product, batch or date" value={filter.query} onChange={e=>set({...filter,query:e.target.value})}/></label>
 <div className="fields">
 {(['from','to'] as const).map(k=><label key={k}>{k==='from'?'From':'Through'}<input type="date" name={'history'+k} min={year+'-04-01'} max={year+1+'-03-31'} value={filter[k]} onChange={e=>set({...filter,[k]:e.target.value})}/></label>)}
 {(['method','status'] as const).map(k=><label key={k}>{k==='method'?'Payment':purchase?'Document type':'Status'}<select name={'history'+k} value={filter[k]} onChange={e=>set({...filter,[k]:e.target.value})}><option value="">All</option>
 {[...new Set(all.flatMap(r=>k==='method'?r.methods:[r.status]))].sort().map(x=><option key={x}>{x}</option>)}</select></label>)}
 </div>
 <button className="secondary" onClick={()=>set(emptyFilter)}>Clear filters</button>
 {filter.from&&filter.to&&filter.from>filter.to&&<p className="warn">Choose an end date on or after the start date.</p>}
 <p>{rows.length} of {all.length} documents · {showDate(filter.from||year+'-04-01')} to {showDate(filter.to||year+1+'-03-31')}{[filter.method,filter.status,filter.query].map(x=>x&&' · '+x)}</p>
 <p>{purchase?'Bill methods show payment at purchase. Credit is the amount left for later.':'Original amounts are shown with current balances. Payment includes checkout and later collections. Credit indicates an unpaid amount at checkout.'}</p>
 {rows.length>100&&<div className="actions"><button className="secondary" disabled={!page} onClick={()=>go(page-1)}>Previous page</button><span>Page {page+1} of {Math.ceil(rows.length/100)} · Export covers this page</span><button className="secondary" disabled={(page+1)*100>=rows.length} onClick={()=>go(page+1)}>Next page</button></div>}
 {!rows.length?<p>No matching documents.</p>:<div className="stocktable"><table className={purchase?'n6':'n6 n7'}><thead><tr><th>Reference</th><th>Date</th><th>{purchase?'Supplier':'Customer'}</th><th>Payment</th><th>{purchase?'Type':'Status'}</th><th>Amount</th>{!purchase&&<th>Balance</th>}<th className="outputTools">View</th></tr></thead>
 <tbody>{rows.slice(page*100,page*100+100).map(r=><tr key={r.id}><td>{r.ref}</td><td>{showDate(r.date)}</td><td>{r.party}</td><td>{r.methods.join(', ')||'—'}</td><td>{r.status}</td><td>{money(r.amount)}</td>{!purchase&&<td>{r.net===null?'Original':balanceText(r.net)}</td>}<td className="outputTools"><button className="secondary" onClick={()=>purchase||r.id.startsWith('original-')?pick(r.id):open!(r.id)}>Open</button></td></tr>)}</tbody></table></div>}
 </article></div>
}

export function DocumentCopy({v,one}:{v:View,one:ReturnType<typeof transactions>[number]}){
 const split=v.purchases?.docs.find(d=>String(d.id)===one.id)?.adjustments?.payment
 return ( <div className="reports saleCopy"><Heading title={v.shop+' / '+one.status+' / '+one.ref}/>
 <article><h3>{one.party}</h3><p>{[showDate(one.date),one.methods.join(', '),one.note].filter(Boolean).join(' · ')}</p>
 <Grid heads={['Item / Batch','Quantity',one.id.startsWith('original-')?'Rate':'Source','Amount']} rows={one.details.map(d=>[d.item,d.qty,d.source,money(d.amount)])}/>
 <h3>Document total {money(one.amount)}</h3>
 {split&&<p>Cash {money(BigInt(split.cash))} · UPI {money(BigInt(split.upi))} · Card {money(BigInt(split.card))} · Credit at purchase {money(BigInt(split.credit))}</p>}</article></div>)
}
