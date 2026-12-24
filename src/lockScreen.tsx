import {useLayoutEffect,useRef,useState} from 'react'
import {LockKeyhole} from 'lucide-react'
import {showDate} from '../shared/dates'

// Both are modal dialogs, so they sit above every screen and nothing behind them can be used.
export function LockScreen({shop,name,error,busy,unlock,signOut}:{shop?:string,name?:string,error:string,busy:boolean,unlock:(password:string)=>void,signOut:()=>void}){
 const box=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{
  const dialog=box.current!
  dialog.showModal()
  const keep=()=>{if(dialog.isConnected&&!dialog.open)dialog.showModal()}
  // Shortcuts belong to the screen underneath.
  const keys=(e:KeyboardEvent)=>{if(e.key==='Escape')e.preventDefault();e.stopPropagation()}
  dialog.addEventListener('close',keep);window.addEventListener('keydown',keys,true)
  return ()=>{dialog.removeEventListener('close',keep);window.removeEventListener('keydown',keys,true);dialog.close()}
 },[])
 return <dialog ref={box} className="lockScreen portal" aria-label="ShopDesk is locked" onCancel={e=>e.preventDefault()}>
 <form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;unlock(String(new FormData(f).get('unlockPassword')));f.reset()}}>
 <LockKeyhole size={34}/><h2>{shop||'ShopDesk'} is locked</h2><p>Your unfinished work is kept. Enter the password for {name||'the owner'} to continue.</p>
 <label>Password<input name="unlockPassword" type="password" autoFocus required maxLength={128} autoComplete="current-password"/></label>
 {error&&<p role="alert">{error}</p>}
 <div className="actions"><button disabled={busy}>Unlock</button><button type="button" className="secondary" disabled={busy} onClick={signOut}>Sign out</button></div>
 <small>Signing out closes the open screen. Saved drafts are kept.</small></form></dialog>
}
export function ClosedDay({day,answer}:{day:string,answer:(reason:string)=>void}){
 const box=useRef<HTMLDialogElement>(null),[reason,set]=useState('')
 useLayoutEffect(()=>{const dialog=box.current!;dialog.showModal();return ()=>dialog.close()},[])
 return <dialog ref={box} className="askReason portalDesk" aria-label="Entry on a closed day" onCancel={e=>{e.preventDefault();answer('')}}>
 <form onSubmit={e=>{e.preventDefault();e.stopPropagation();if(reason.trim())answer(reason.trim())}}>
 <h3>{showDate(day)} is already closed</h3><p>Cash was counted for this day. This entry will change its totals, so the reason is kept in the activity history. Count cash again afterwards if the difference changes.</p>
 <label>Reason<input name="closedReason" autoFocus required maxLength={160} value={reason} onChange={e=>set(e.target.value)} placeholder="Example: customer returned after closing"/></label>
 <div className="actions"><button>Save with this reason</button><button type="button" className="secondary" onClick={()=>answer('')}>Go back</button></div></form></dialog>
}
