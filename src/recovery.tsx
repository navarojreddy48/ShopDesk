import {showTime} from '../shared/dates'
import {useState} from 'react'
import {backupPasswordProblem,suggestBackupPassword} from '../shared/backupPassword'
import type {View,Command} from '../shared/types'
import {OffsiteCopies,EarlierVersion} from './backupSafety'
type Props={v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
const stamp=(iso:string|number)=>showTime(iso)
export function BackupNotice({v,go}:{v:View,go:(tab:string)=>void}){
 const state=v.backupLock?.state
 if(!state||state==='ready')return null
 return <div className="warn yearNotice"><span>{state==='broken'?'Backups are paused. This Windows account cannot unlock the backup password.':'Your backups open with your sign-in password. If a copy is lost or stolen, a short password can be guessed.'}</span>
 <button onClick={()=>go('Backups')}>{state==='broken'?'Set it again':'Set backup password'}</button></div>
}
// Only problems the owner can act on are shown, most urgent first.
export function SafetyNotice({v,go}:{v:View,go:(tab:string)=>void}){
 const p=v.preferences,x=p?.offsite,out:[string,string,string][]=[]
 if(p?.numbers?.confirm)out.push(['Older records were put back. Confirm the last printed bill numbers before billing.','Confirm numbers','Safety & settings'])
 if(v.backupLock?.state==='ready'){
  if(!x)out.push(['All backups are on this PC. A disk failure or theft would lose them with your records.','Choose a USB drive','Backups'])
  else if(x.failed||x.missed)out.push([(x.failed||'The daily off-PC copy was missed.')+' Connect the backup drive.','Open Backups','Backups'])
 }
 if(p?.encryption==='off')out.push(['Disk encryption is off, so a stolen PC would expose your records.','See what to do','Safety & settings'])
 return <>{out.map(([text,label,tab])=><div className="warn yearNotice" key={text}><span>{text}</span><button onClick={()=>go(tab)}>{label}</button></div>)}</>
}
function BackupPassword({v,busy,send}:Props){
 const [value,set]=useState(''),[again,repeat]=useState(''),[shown,show]=useState(false),[problem,warn]=useState('')
 const lock=v.backupLock!,ready=lock.state==='ready'
 const form=<form onSubmit={async e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget),form=e.currentTarget
  const wrong=value!==again?'The backup passwords do not match.':backupPasswordProblem(value,[v.me!.name,v.shop||''])
  warn(wrong)
  if(!wrong&&await send('backupKey',{old:f.get('backupOwner'),password:value,relock:f.has('relock')})){set('');repeat('');show(false);form.reset()}
 }}>
 <label>{ready?'New backup password':'Backup password'}<input name="backupPass" type={shown?'text':'password'} autoComplete="new-password" required maxLength={128} value={value} onChange={e=>set(e.target.value)} placeholder="At least 12 characters"/></label>
 <label>Confirm backup password<input name="backupAgain" type={shown?'text':'password'} autoComplete="new-password" required maxLength={128} value={again} onChange={e=>repeat(e.target.value)}/></label>
 <div className="actions"><button type="button" className="secondary" onClick={()=>{const x=suggestBackupPassword();set(x);repeat(x);show(true);warn('')}}>Suggest one</button>
 <button type="button" className="secondary" aria-pressed={shown} onClick={()=>show(!shown)}>{shown?'Hide password':'Show password'}</button></div>
 <label>Current sign-in password<input name="backupOwner" type="password" autoComplete="current-password" required maxLength={128}/></label>
 <label className="checkline"><input type="checkbox" name="relock" defaultChecked/>Also protect the copies already in this backup folder</label>
 <label className="checkline"><input type="checkbox" name="written" required/>I have written this password down and will keep it away from this PC</label>
 <p>Nobody can recover a forgotten backup password. Copies on other drives keep the password they were made with.</p>
 {problem&&<p role="alert">{problem}</p>}
 <div className="actions"><button disabled={busy}>{ready?'Save new backup password':'Set backup password'}</button></div></form>
 return <article><h3>Backup password · {ready?'On':lock.state==='broken'?'Needs attention':'Not set'}</h3>
 {lock.state==='broken'&&<p role="alert">Backups are paused because this Windows account cannot unlock the backup password. Set it again to continue.</p>}
 <p>{ready?'New copies open only with your backup password. ShopDesk remembers it on this PC, so hourly copies need no prompt.':'Set a long password used only for backups. Your sign-in password can stay short.'}</p>
 {!!lock.weak.length&&<p className="warn">{lock.weak.length} {lock.weak.length===1?'copy still opens':'copies still open'} with a sign-in password.</p>}
 {!!v.relocked&&v.relocked.done+v.relocked.left>0&&<p role="status">{v.relocked.done} older {v.relocked.done===1?'copy':'copies'} protected with the new password.{v.relocked.left?' '+v.relocked.left+' could not be changed because an earlier password locked '+(v.relocked.left===1?'it':'them')+'.':''}</p>}
 {ready?<details className="changeLock"><summary>Change backup password</summary>{form}</details>:form}</article>
}
export function RecoveryPanel({v,busy,send}:Props){
 const [pick,choose]=useState('external')
 const [opened,show]=useState(false)
 const files=v.backups||[]
 const p=v.preview
 if(p)return <article className="recovery"><small>VERIFIED SNAPSHOT</small><h3>{p.shop}</h3>
 <p>{stamp(p.created)} · {p.years} financial years · {p.files} staged tables · {p.products} products · {p.movements} movements · {p.contacts} contacts · {p.openings} opening revisions · {p.purchases} purchase documents · {p.sales} sales · {p.settlements} follow-up entries / {p.cash} cash records / {p.tax} tax reviews / {p.masters} master records</p>
 <p>{p.drafts===undefined?'Older backup without drafts. Restoring replaces all current drafts.':p.drafts+' saved drafts including '+p.held+' held bills. These replace current drafts.'}</p>
 <p>{v.first?'This will create your workspace using the saved owner name. Choose a new sign-in password.':'This replaces your business settings, years, products, batches, movements, contacts, opening balances, purchases, sales, returns, payments and staging inventory. The current password and activity history stay in place. A verified safety copy will be saved first.'}</p>
 <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);send('restore',{password:f.get('password'),confirm:f.get('confirm')})}}>
 <label>{v.first?'New owner password':'Current owner password'}<input name="password" type="password" required minLength={4} maxLength={128}/></label>
 <label>Type RESTORE to confirm<input name="confirm" pattern="RESTORE" required/></label>
 <div className="actions"><button disabled={busy}>Restore verified snapshot</button><button type="button" className="secondary" onClick={()=>send('cancel')}>Cancel</button></div></form></article>
 if(v.first&&!opened)return <button className="secondary" onClick={()=>show(true)}>Recover from backup</button>
 return <div className="recovery">
 {!v.first&&<><article><small>Current System Status</small><h3>{files.length?'Latest copy · '+stamp(Number(files[0].slice(0,13))):'Create your first backup'}</h3>
 {v.profile?.log.find(x=>['hourly','manual','safety'].includes(x.kind))?.result==='Failed'&&<p role="alert">Last backup failed. Check disk space and Windows access, then back up again.</p>}
 <p>Encrypted snapshots run hourly while signed in. Older hourly copies are thinned to one a day after two days and one a month after 90 days. Manual and safety copies are kept.</p>
 <p>Check database verifies saved transactions and their stock links without changing your bills.</p>
 <div className="actions"><button disabled={busy} onClick={()=>send('backup')}>Back up now</button><button className="secondary" onClick={()=>send('folder')}>Open folder</button><button className="secondary" onClick={()=>send('check')}>Check database</button></div></article></>}
 {!v.first&&v.backupLock&&<BackupPassword v={v} busy={busy} send={send}/>}
 {!v.first&&v.preferences&&<OffsiteCopies v={v} busy={busy} send={send}/>}
 {v.verification&&<article role="status"><h3>Transaction checks passed</h3><p>{v.verification}</p><p>Replayed in a separate temporary database. Archive-only documents excluded.</p></article>}
 <article><h3>Verify a backup</h3><p>Use your backup password. Copies made before you set one need the sign-in password from their date. Verification only opens a preview.</p>
 <form onSubmit={e=>{e.preventDefault();const password=new FormData(e.currentTarget).get('secret');send(pick==='external'?'external':'preview',{file:pick,password})}}>
 {!v.first&&<label>Snapshot<select value={pick} onChange={e=>choose(e.target.value)}><option value="external">Choose a file on this computer…</option>{files.map(f=><option key={f} value={f}>{stamp(+f.slice(0,13))} · {f.split('-')[1]} · {f.slice(0,13).slice(-3)}{v.backupLock?.weak.includes(f)?' · sign-in password':''}</option>)}</select></label>}
 <label>Backup password<input name="secret" type="password" autoComplete="off" required maxLength={128}/></label>
 <div className="actions"><button disabled={busy}>{pick==='external'?'Choose file and verify':'Verify snapshot'}</button>
 {v.first&&<button className="secondary" type="button" onClick={()=>show(false)}>Cancel</button>}</div></form></article>
 {!v.first&&<article><div className="row"><h3>Recovery history</h3><button className="secondary" onClick={()=>send('status')}>Refresh</button></div>
 {v.profile?.log.map((r,i)=><div className="row" key={i}><span>{stamp(r.created)}</span><span>{r.kind}</span><strong>{r.result}</strong></div>)}</article>}
 {!v.first&&<EarlierVersion v={v} busy={busy} send={send}/>}
 </div>
}
import {InvoiceSettings} from './invoiceSettings'
export function Business({v,busy,send}:Props){
 const p=v.profile!,extra=p.legacyProfile
 const now=new Date()
 return <>
 <article><small>ACCOUNTING PERIOD</small><h3>{p.active?'1 Apr '+p.active+' – 31 Mar '+(p.active+1):'Choose your financial year'}</h3>
 <p>Switching years does not move stock or balances. Use Year opening in Business Management to carry them forward.</p>
 <div className="actions tabs" role="group" aria-label="Financial year">{p.years.map(y=><button key={y} aria-pressed={p.active===y} className={p.active===y?'':'secondary'} disabled={busy||p.active===y} onClick={()=>send('year',{start:y})}>{y}–{y+1}</button>)}</div>
 <form className="actions yearForm" onSubmit={e=>{e.preventDefault();send('year',{start:Number(new FormData(e.currentTarget).get('start'))})}}>
 <label>Starting year<input type="number" name="start" required min={1900} max={2199} defaultValue={p.active||now.getFullYear()-(now.getMonth()<3?1:0)}/></label><button disabled={busy}>Add or select year</button></form></article>
 <form className="businessEditor" key={JSON.stringify([v.shop,p.address,p.phone,p.gstin,extra])} onSubmit={async e=>{
  e.preventDefault()
  const form=e.currentTarget,f=new FormData(form)
  const details:Record<string,string>={}
  f.forEach((value,k)=>{if(k.startsWith('detail.'))details[k.slice(7)]=String(value).trim()})
  const account=String(f.get('account')||'').trim()
  if(await send('business',{shop:f.get('shop'),address:f.get('address'),phone:f.get('phone'),gstin:f.get('gstin'),details,...(account?{account}:{}),removeAccount:f.has('removeAccount')})){
   const field=form.elements.namedItem('account') as HTMLInputElement|null
   if(field)field.value=''
  }
 }}>
 <fieldset disabled={busy}>
 <article><h3>Business details</h3>
 <div className="fields">
 <label>Business name<input name="shop" required minLength={2} maxLength={80} defaultValue={v.shop}/></label>
 <label>GSTIN (optional)<input name="gstin" pattern="[a-zA-Z0-9]{15}" title="15 letters or digits" defaultValue={p.gstin}/></label>
 <label className="fullAddress">Business address and PIN<input name="address" maxLength={300} defaultValue={p.address}/></label>
 <label>Shop mobile number 1<input name="phone" type="tel" maxLength={24} defaultValue={p.phone}/></label>
 <label>Shop mobile number 2<input name="detail.alternate" type="tel" maxLength={120} defaultValue={extra?.alternate}/></label>
 </div><p>Both mobile numbers print on every bill, receipt and credit note.</p></article>
 <article><h3>Licences</h3><div className="fields">
 {([['fertilizer','Fertilizer licence (retail)'],['wholesale','Fertilizer licence (wholesale)'],['pesticide','Pesticide licence'],['seed','Seed licence'],['cotton','Cotton seed licence']] as const).map(([key,label])=><label key={key}>{label}<input name={'detail.'+key} maxLength={120} defaultValue={extra?.[key]}/></label>)}
 </div></article>
 <article><h3>Bank details</h3><div className="fields">
 <label>Bank name<input name="detail.bank" maxLength={120} defaultValue={extra?.bank}/></label>
 <label>Branch<input name="detail.branch" maxLength={120} defaultValue={extra?.branch}/></label>
 <label>Account number<input name="account" inputMode="numeric" autoComplete="off" pattern="[0-9]{4,34}" maxLength={34} title="Enter the complete account number using digits only" placeholder={extra?.accountTail?'•••• '+extra.accountTail+' · Enter a new number to replace':'Enter account number'}/></label>
 <label>IFSC<input name="detail.ifsc" maxLength={120} defaultValue={extra?.ifsc}/></label>
 {extra?.accountTail&&<label className="checkline"><input type="checkbox" name="removeAccount"/>Remove saved account ending in {extra.accountTail}</label>}
 </div><p>Leave the account number blank to keep it unchanged. A replacement is encrypted and shown by its last four digits.</p></article>
 <div className="actions"><button disabled={busy}>Save business details</button><button type="reset" className="secondary">Reset changes</button></div>
 </fieldset></form>
 <InvoiceSettings v={v} busy={busy} send={send}/>
 <article><h3>Legacy inventory check</h3><p>Choose one extracted year folder. This replaces the previous scan summary only. No invoices or customer records are imported.</p>
 <p>{p.stats.files} DBFs · {p.stats.records} active rows · {p.stats.deleted} deleted markers</p>
 <button disabled={busy} onClick={()=>send('scan')}>Inspect year folder</button></article></>
}
