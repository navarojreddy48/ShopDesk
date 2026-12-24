import {yearName} from '../shared/yearOpening'
import {useState} from 'react'
import type {Migration} from '../desktop/migration'
import {Grid} from './table'
declare global{interface Window{previewLegacy:()=>Promise<{preview?:Migration,error?:string}>}}
export function MigrationDesk({year}:{year:number}){
 const [data,set]=useState<Migration>(),[busy,wait]=useState(false),[error,warn]=useState('')
 const [section,choose]=useState('Customers'),[issue,focus]=useState(''),[q,search]=useState(''),[page,go]=useState(0)
 const rows=data?.rows||[],list=rows.filter(r=>r.section===section)
 const matches=list.filter(r=>(!issue||(issue==='flag'?r.issues.length:issue==='clear'?!r.issues.length:r.issues.includes(issue)))&&[r.name,r.code,r.mapping,r.row].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const flags=rows.filter(r=>r.issues.length).length
 const sections=['Customers','Suppliers','Farmers','Products','Batches']
 function reset(s:string){choose(s);search('');focus('');go(0)}
 return <div className="reports"><article>
 <h3>Check a legacy financial year</h3>
 <p>Choose an extracted LGF year folder. This preview compares active records with your catalogue and contacts. No records are written. Leaving this page clears the preview.</p>
 <button disabled={busy} onClick={async()=>{
  wait(true);warn('')
  try{const r=await window.previewLegacy()
   if(r.error){set(undefined);warn(r.error)}
   if(r.preview){set(r.preview);reset('Customers')}
  }catch{set(undefined);warn('Could not open the preview.')}finally{wait(false)}
 }}>{busy?'Checking tables…':'Preview year folder'}</button>
 {error&&<p role="alert">{error}</p>}</article>
 {data&&<><article><h3>Source FY {yearName(data.year)}</h3>
 {year!==data.year&&<p className="warn">ShopDesk is set to {yearName(year)}. The source year differs.</p>}
 <div className="counts"><section>Candidate rows<b>{rows.length}</b></section><section>Need review<b>{flags}</b></section><section>No flags<b>{rows.length-flags}</b></section></div>
 <p>{data.excluded} other accounts excluded. Shared names and phones are review hints. No automatic merging or stock posting.</p>
 <details><summary>Stock checks and source tables</summary>
 <p>{data.lines} movement lines · {data.unmatched} missing batch links · {data.missingItems} missing product links · {data.invalid} invalid quantities · {data.ignored} excluded movement types or lines.</p>
 <p>{data.blankOpenings} blank batch openings counted as zero for comparison. OP movements are included only at batch level. Negative balances and differences require review.</p>
 <Grid heads={['Table','Active','Deleted','SHA-256']} rows={data.manifest.map(t=>[t.file,String(t.records-t.deleted),String(t.deleted),t.digest])}/></details></article>
 <article><div className="actions tabs" role="group" aria-label="Record type">{sections.map(s=><button key={s} aria-pressed={s===section} className={s===section?'':'secondary'} onClick={()=>reset(s)}>{s} ({rows.filter(x=>x.section===s).length})</button>)}</div>
 <div className="fields"><label>Search preview<input value={q} name="legacyQuery" placeholder="Row, code, name or batch" onChange={e=>{search(e.target.value);go(0)}}/></label>
 <label>Review filter<select value={issue} name="legacyIssue" onChange={e=>{focus(e.target.value);go(0)}}><option value="">All rows</option><option value="flag">Needs review</option><option value="clear">No flags</option>
 {[...new Set(list.flatMap(r=>r.issues))].sort().map(i=><option key={i}>{i}</option>)}</select></label></div>
 <p>{list.filter(r=>r.issues.length).length} flagged in {section.toLowerCase()}. {section==='Farmers'?'Farmer codes are provisional. Only the last four phone digits are shown.':''}</p>
 <Grid heads={['DBF row','Code',section==='Batches'?'Batch':'Name',section==='Batches'?'Made / Expiry':section==='Products'?'Group / Unit / Pack / Tech':'Locality / Phone','Opening → Closing','Review']} rows={matches.slice(page*40,page*40+40).map(r=>[r.row,r.code,r.name,r.mapping,r.stock,r.issues.join(' · ')||'No flags'])}/>
 <div className="actions"><button className="secondary" disabled={!page} onClick={()=>go(page-1)}>Previous page</button><span>{matches.length?page*40+1:0}–{Math.min(matches.length,page*40+40)} of {matches.length}</span><button className="secondary" disabled={(page+1)*40>=matches.length} onClick={()=>go(page+1)}>Next page</button></div></article></>}
 </div>
}
