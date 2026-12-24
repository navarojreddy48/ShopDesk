import {useState} from 'react'
import type {Command,View} from '../shared/types'
import {billNumber,numberJump} from '../shared/billing'
import {showDate} from '../shared/dates'
import {yearName} from '../shared/yearOpening'
type Props={v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}
const names:Record<string,string>={FR:'Fertilizer retail',FW:'Fertilizer wholesale',PR:'Pesticide retail',PW:'Pesticide wholesale',SR:'Seed retail',SW:'Seed wholesale',OR:'Other retail',OW:'Other wholesale',CN:'Credit notes',RC:'Payment receipts',RF:'Refund receipts',VD:'Cancellations'}
function Numbers({v,busy,send}:Props){
 const year=v.profile!.active!,x=v.preferences!.numbers!,bases=v.profile!.billing||{}
 const base=(k:string)=>bases[k]||0,[problem,warn]=useState(''),[jump,ask]=useState('')
 const form=<form onSubmit={async e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget),last:Record<string,number>={},big:string[]=[]
  for(const k of Object.keys(names)){
   const typed=Number(f.get('last'+k)),known=(x.last[k]||0)+base(k)
   if(!Number.isSafeInteger(typed)||typed<known)return warn(names[k]+' cannot be lower than '+known+', which ShopDesk has already used.')
   if(typed>known)last[k]=typed-base(k)
   if(typed-known>numberJump)big.push(names[k]+' to '+typed)
  }
  warn('')
  if(big.length&&f.get('sure')!==big.join())return ask(big.join())
  ask('');await send('numbers',{period:year,last,...(big.length?{sure:true}:{})})
 }}><fieldset disabled={busy}><div className="fields numberFields">{Object.entries(names).map(([k,name])=><label key={k+(x.last[k]||0)}>{name} · {k}<input name={'last'+k} type="number" min={0} max={999999999} step={1} required defaultValue={(x.last[k]||0)+base(k)}/></label>)}</div>
 {problem&&<p role="alert">{problem}</p>}{jump&&<><p role="alert">This skips more than {numberJump.toLocaleString('en-IN')} numbers: {jump}. Skipped numbers can never be used.</p><label className="checkline"><input key={jump} name="sure" type="checkbox" value={jump} required/>These numbers are correct</label></>}<div className="actions"><button>{x.confirm?'Confirm last printed numbers':'Save last printed numbers'}</button></div></fieldset></form>
 return <article><h3>Bill numbers · FY {yearName(year)}</h3>
 {x.confirm?<><p role="alert">Older records were put back. Look at your printed bills and enter the last number used in each series, so no number is issued twice. New bills are paused until you confirm.</p>{form}</>:
 <><p>Next numbers: {Object.keys(names).slice(0,8).filter(k=>x.last[k]||base(k)).map(k=>billNumber(bases,k,(x.last[k]||0)+1)).join(' · ')||'each series starts at 1'}. Numbers restart every April.</p>
 <details><summary>Skip numbers already used on paper</summary><p>Enter the last number printed in each series. ShopDesk continues after it. A number cannot be lowered.</p>{form}</details></>}</article>
}
export function SafetyDesk({v,busy,send}:Props){
 const p=v.preferences!,saved=v.protectedIds?.length||0
 const reset=(cmd:Command,data:(f:FormData)=>unknown)=>async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=e.currentTarget;if(await send(cmd,data(new FormData(f))))f.reset()}
 return <>
 {p.encryption==='off'&&<p role="alert">Disk encryption is off on this PC. If the PC is stolen, the records on it can be read. Turn on BitLocker or Device encryption in Windows Settings, under Privacy &amp; security.</p>}
 {p.numbers&&v.sales&&<Numbers v={v} busy={busy} send={send}/>}
 <div className="splitEntry">
 <article><h3>Screen lock</h3><p>ShopDesk locks when nobody has used this PC, and when Windows locks or sleeps. An unfinished bill stays open behind the lock.</p>
 <form onSubmit={e=>{e.preventDefault();send('preferences',{idle:Number(new FormData(e.currentTarget).get('idle'))})}}>
 <label>Lock after<select name="idle" key={p.idle} defaultValue={p.idle}>{[5,10,15,30,60].map(n=><option key={n} value={n}>{n} minutes</option>)}<option value={0}>Never</option></select></label>
 <div className="actions"><button disabled={busy}>Save screen lock</button><button type="button" className="secondary" disabled={busy} onClick={()=>send('lock')}>Lock now</button></div></form></article>
 <article><h3>Lock the books</h3><p>{p.books?'Locked through '+showDate(p.books)+'. Nothing dated on or before that day can be added or changed.':'After your accountant finishes a period, lock it so nothing in it can be added or changed.'}</p>
 <form key={p.books||''} onSubmit={reset('books',f=>({password:f.get('booksOwner'),through:f.get('through')}))}>
 <label>Books locked up to<input name="through" type="date" defaultValue={p.books}/></label><p>Leave the date empty to unlock.</p>
 <label>Sign-in password<input name="booksOwner" type="password" required maxLength={128} autoComplete="current-password"/></label>
 <div className="actions"><button disabled={busy}>Save books lock</button></div></form></article></div>
 <div className="splitEntry">
 <article><h3>Aadhaar numbers</h3>{saved?<><p>{saved} full {saved===1?'number is':'numbers are'} saved. New full numbers are no longer collected. Erasing keeps the last four digits and cannot be undone. Older backups still contain the full numbers.</p>
 <form onSubmit={reset('eraseIds',f=>({password:f.get('eraseOwner'),confirm:f.get('erase')}))}>
 <label>Type ERASE to confirm<input name="erase" required pattern="ERASE" autoComplete="off"/></label>
 <label>Sign-in password<input name="eraseOwner" type="password" required maxLength={128} autoComplete="current-password"/></label>
 <div className="actions"><button className="secondary" disabled={busy}>Erase full numbers</button></div></form></>:<p>No full Aadhaar numbers are saved. Only the last four digits can be recorded, in Customers.</p>}</article>
 <article><h3>Support file</h3><p>Saves versions, sizes, recent errors and backup results as a text file you can read and send for help. Customer names, phone numbers, bills and balances are left out. Nothing is sent by ShopDesk.</p>
 <p>Disk encryption on this PC · {p.encryption==='on'?'On':p.encryption==='off'?'Off':'Could not be checked'}</p>
 <div className="actions"><button className="secondary" disabled={busy} onClick={()=>send('diagnostics')}>Save support file</button></div></article></div></>
}
