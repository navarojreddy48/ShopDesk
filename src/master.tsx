import {useState} from 'react'
import type {View,Command} from '../shared/types'
import {directories,type DirectoryKind} from '../shared/master'
import {Directory} from './parties'
import {Catalogue} from './inventory'
type Props={v:View,busy:boolean,send:(cmd:Command,input?:unknown)=>Promise<boolean>}
export function MasterDesk({tab,...props}:Props&{tab:string}){
 if(tab==='Account Master'||tab==='Master Entry')return <Directory {...props} supplier={false} all master/>
 if(tab==='Party Name Master')return <Directory {...props} supplier={false} master/>
 if(tab==='Item Master')return <Catalogue {...props} master/>
 return <>{directories.map(k=>tab===k+' Master'?<Lookup key={k} {...props} kind={k}/>:null)}</>
}
function Lookup({v,busy,send,kind}:Props&{kind:DirectoryKind}){
 const [q,search]=useState(''),[selected,edit]=useState<string|null>(null),[archived,show]=useState(false)
 const rows=v.masters!.records.filter(x=>x.kind===kind)
 const one=rows.find(x=>x.code===selected)
 const filtered=rows.filter(x=>(archived||x.active)&&[x.code,x.name,x.hsn].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const [revision,reset]=useState(0)
 const clear=()=>{edit(null);reset(x=>x+1)}
 return <div className="splitEntry"><article><h3>{one?'Edit':'Add'} {kind}</h3>
 <form key={revision} className="fields stacked" onSubmit={async e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  if(await send('master',{kind,code:f.get('masterCode'),name:f.get('masterName'),hsn:f.get('masterHsn')||'',active:!f.has('archived'),edit:!!one})){
   search('');show(f.has('archived'));clear()
  }
 }}>
 <label>{kind} code<input required name="masterCode" readOnly={!!one} pattern="[A-Za-z0-9][A-Za-z0-9._\/\-]{0,31}" maxLength={32} defaultValue={one?.code}/></label>
 <label>{kind} name<input required name="masterName" maxLength={120} defaultValue={one?.name}/></label>
 {kind==='Technical'&&<label>HSN code<input name="masterHsn" pattern="[0-9]{4}([0-9]{2}){0,2}" defaultValue={one?.hsn}/></label>}
 {one&&<label className="checkline"><input type="checkbox" name="archived" defaultChecked={!one.active}/>Archive for new entries</label>}
 <p>Codes stay fixed. Renaming a code leaves previously copied names and HSN values unchanged.</p>
 <div className="actions"><button disabled={busy}>Save {kind.toLowerCase()}</button><button type="button" className="secondary" onClick={clear}>Cancel</button></div>
 </form></article>
 <article className="stocktable"><h3>{kind==='Technical'?kind:kind+'s'} List</h3><div className="actions catalogue"><input aria-label="Find master record" placeholder="Find code or name" value={q} onChange={e=>search(e.target.value)}/>
 <button className="secondary" aria-pressed={archived} onClick={()=>show(!archived)}>Include archived</button>
 </div>
 {filtered.length?<table className={kind==='Technical'?'n4':'n3'}><thead><tr><th>Code</th><th>Name</th>{kind==='Technical'&&<th>HSN</th>}<th>Linked records</th><th>Status</th><th><span className="srOnly">Actions</span></th></tr></thead>
 <tbody>{filtered.map(x=><tr key={x.code}><td>{x.code}</td><td>{x.name}</td>{kind==='Technical'&&<td>{x.hsn}</td>}<td>{v.masters!.details.filter(d=>d.data[kind]===x.code).length}</td><td>{x.active?'Active':'Archived'}</td><td><button className="secondary" onClick={()=>{edit(x.code);reset(n=>n+1)}}>Edit</button></td></tr>)}</tbody></table>:<p>{q?'No matching records.':rows.length?'All records are archived.':'No records yet. Add the first one here.'}</p>}</article></div>
}
