import {useEffect,useState} from 'react'
import type {ArchivePage} from '../desktop/legacy'
declare global{interface Window{legacyRecords:(query:{folder:string,table:string,search:string,page:number,mode:string})=>Promise<ArchivePage|null>}}
const titles:Record<string,string>={MASTER:'Accounts',PARTY:'Party names',ITEM:'Products',BATCH:'Batch stock',SALES1:'Invoice headers',SALES2:'Invoice lines',TRANS:'Ledger entries',STAXTRAN:'Tax entries',TECH:'Technical names',PLACE:'Places',REP:'Brokers',GROUP:'Groups'}
const keyFields:Record<string,string>={
 MASTER:'CODE DESC TYPE CITY OPBAL BALANCE',PARTY:'PARNAME CITY MANDAL PHONENO',ITEM:'ITEMCODE DESC PACKING UOM STOCK ITEMRATE',BATCH:'ITEMCODE BATCHNO MFGDATE EXPDATE OPQTY STOCKQTY',
 SALES1:'INVDATE TYPE INVTYPE INVNO CUSCODE BILLAMT',SALES2:'INVDATE TYPE INVTYPE INVNO ITEMCODE BATCHNO QTY',TRANS:'VOUDATE TYPE VOUNO CODE DRCR VOU_AMT'
}
function yearLabel(folder:string){return folder==='Root'?'Top-level files':'20'+folder.slice(3,5)+'–20'+folder.slice(5)}
export function Legacy({year}:{year:number}){
 const [q,set]=useState({folder:'LGF'+String(year).slice(-2)+String(year+1).slice(-2),table:'ITEM',mode:'Active',page:0,search:''})
 const [text,type]=useState(''),[data,load]=useState<ArchivePage|null>(),[error,fail]=useState(''),[detail,open]=useState<string[]>()
 const change=(patch:Partial<typeof q>)=>{open(undefined);load(undefined);fail('');set({...q,page:0,...patch})}
 useEffect(()=>{
  let current=true
  window.legacyRecords(q).then(r=>{
   if(!current)return
   if(r&&!r.tables.some(t=>t.folder===q.folder)){
    const first=r.tables.find(t=>t.folder!=='Root')||r.tables[0]
    if(first){change({folder:first.folder,table:r.tables.some(t=>t.folder===first.folder&&t.name==='ITEM')?'ITEM':first.name});return}
   }
   load(r)
  }).catch(()=>{if(current)fail('Cannot open the encrypted import. Check the Windows account and workspace.')})
  return ()=>{current=false}
 },[q])
 if(error)return <p role="alert">{error}</p>
 if(data===undefined)return <article>Opening imported records…</article>
 if(!data)return <article>No imported database in this workspace.</article>
 const tables=data.tables.filter(t=>t.folder===q.folder)
 const selected=tables.find(t=>t.name===q.table)!
 const total=data.tables.reduce((n,t)=>n+t.records,0)
 const shown=(keyFields[q.table]?.split(' ')||data.fields.slice(2,8)).filter(k=>data.fields.includes(k))
 const folders=[...new Set(data.tables.map(t=>t.folder))].sort().reverse().sort((a,b)=>Number(a==='Root')-Number(b==='Root'))
 return <div className="reports legacy">
 <article><h3>Imported records · {yearLabel(q.folder)}</h3>
 <p>{total.toLocaleString('en-IN')} original rows across {data.tables.length} tables. Read-only. Original dates, codes and balances are separate from new billing activity.</p>
 <div className="fields">
 <label>Source year<select name="legacyYear" value={q.folder} onChange={e=>{
 const folder=e.target.value,choices=data.tables.filter(t=>t.folder===folder)
 type('');change({folder,table:choices.find(t=>t.name===q.table)?.name||choices[0].name,mode:'Active',search:''})
 }}>{folders.map(f=><option key={f} value={f}>{yearLabel(f)}</option>)}</select></label>
 <label>Original table<select name="legacyTable" value={q.table} onChange={e=>{type('');change({table:e.target.value,search:'',mode:'Active'})}}>{tables.map(t=><option key={t.name} value={t.name}>{titles[t.name]?titles[t.name]+' / ':''}{t.name} ({t.records})</option>)}</select></label>
 <label>Record marker<select name="legacyMarker" value={q.mode} onChange={e=>change({mode:e.target.value})}>{['Active','Deleted','All'].map(m=><option key={m}>{m}</option>)}</select></label>
 </div>
 <div className="actions tabs" role="group" aria-label="Common tables">{['ITEM','BATCH','MASTER','PARTY','SALES1','SALES2','TRANS'].filter(k=>tables.some(t=>t.name===k)).map(k=><button aria-pressed={q.table===k} className={q.table===k?'':'secondary'} key={k} onClick={()=>{type('');change({table:k,mode:'Active',search:''})}}>{titles[k]} DBF</button>)}</div>
 <p>{selected.records-selected.deleted} active · {selected.deleted} marked deleted. Hidden fields include identity numbers, bank account numbers and credentials.</p></article>
 {!data.fields.length?<article>System table preserved. Contents hidden.</article>:detail?<article>
 <button className="secondary" onClick={()=>open(undefined)}>Back to results</button>
 <h3>{q.table} · Original row {detail[0]}</h3><dl>{data.fields.map((f,i)=><div key={i}><dt>{f}</dt><dd>{detail[i]||'—'}</dd></div>)}</dl>
 </article>:<article>
 <form className="actions" onSubmit={e=>{e.preventDefault();change({search:text})}}>
 <input aria-label="Search original records" name="originalSearch" placeholder="Name, code, invoice, batch or row" value={text} maxLength={120} onChange={e=>type(e.target.value)}/>
 <button>Search records</button><button type="button" className="secondary" onClick={()=>{type('');change({search:''})}}>Clear</button></form>
 <div className="actions"><button className="secondary" disabled={!q.page} onClick={()=>change({page:q.page-1})}>Previous page</button>
 <b>{data.matches?q.page*40+1:0}–{q.page*40+data.rows.length} of {data.matches}</b>
 <button className="secondary" disabled={(q.page+1)*40>=data.matches} onClick={()=>change({page:q.page+1})}>Next page</button></div>
 <div className="stocktable"><table><thead><tr><th>Row</th>{shown.map(k=><th key={k}>{k}</th>)}<th>Details</th></tr></thead>
 <tbody>{data.rows.map(r=><tr key={r[0]}><td>{r[0]} {r[1]==='Deleted'?'(Deleted)':''}</td>{shown.map(k=><td key={k}>{r[data.fields.indexOf(k)]}</td>)}<td><button className="secondary" onClick={()=>open(r)}>View row</button></td></tr>)}</tbody></table></div>
 </article>}</div>
}
