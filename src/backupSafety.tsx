import type {Command,View} from '../shared/types'
import {showTime} from '../shared/dates'
type Props={v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
export function OffsiteCopies({v,busy,send}:Props){
 const x=v.preferences?.offsite,ready=v.backupLock?.state==='ready'
 return <article><h3>Copy outside this PC · {!x?'Not set':x.missed||x.failed?'Needs attention':'On'}</h3>
 <p>A disk failure, theft or fire can take this PC and its backups together. Choose a USB drive or another folder, and ShopDesk copies the newest encrypted backup there once a day while it is open.</p>
 {!ready&&<p className="warn">Set a backup password first. Only protected copies leave this PC.</p>}
 {x&&<p>Folder · {x.folder}<br/>Last verified copy · {x.last?showTime(x.last):'None yet'}</p>}
 {x?.sameDisk===true&&<p role="alert">This folder is on the same physical disk as ShopDesk, so one disk failure would lose both. Choose a USB drive or a drive on another device.</p>}
 {x?.sameDisk===null&&<p className="warn">ShopDesk could not check whether this folder is on a different disk. Make sure it is.</p>}
 {(x?.failed||x?.missed)&&<p role="alert">{x.failed||'No copy was made today or yesterday.'} Connect the drive, then choose Copy now.</p>}
 <div className="actions">{x&&<button disabled={busy||!ready} onClick={()=>send('offsite',{action:'copy'})}>Copy now</button>}
 <button className={x?'secondary':''} disabled={busy||!ready} onClick={()=>send('offsite',{action:'choose'})}>{x?'Choose another folder':'Choose drive or folder'}</button>
 {x&&<button className="secondary" disabled={busy} onClick={()=>send('offsite',{action:'stop'})}>Stop copies</button>}</div></article>
}
export function EarlierVersion({v,busy,send}:Props){
 const copies=v.preferences?.upgrades||[]
 if(!copies.length)return null
 return <article><h3>Copies made before updates</h3><p>ShopDesk keeps the last three databases from before an update. Use one only if a new version does not work for you.</p>
 <details><summary>Go back to an earlier version</summary>
 <p className="warn">Everything entered after the copy was made will be missing. The current database is kept beside it and is not deleted. ShopDesk closes afterwards, and you then need to install the earlier version.</p>
 <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);send('rollback',{file:f.get('upgradeCopy'),password:f.get('rollbackOwner'),confirm:f.get('goBack')})}}><fieldset disabled={busy}>
 <label>Copy<select name="upgradeCopy">{copies.map(c=><option key={c.file} value={c.file}>{showTime(c.time)} · from {c.from==='earlier'?'an earlier version':'version '+c.from}</option>)}</select></label>
 <label>Sign-in password<input name="rollbackOwner" type="password" required maxLength={128} autoComplete="current-password"/></label>
 <label>Type GO BACK to confirm<input name="goBack" required pattern="GO BACK" autoComplete="off"/></label>
 <div className="actions"><button className="secondary">Put this copy back</button></div></fieldset></form></details></article>
}
