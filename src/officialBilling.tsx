import type {Command,View} from '../shared/types'
import {officialProblems,ownerChecks} from '../shared/official'
import {rateReview} from '../shared/rateReview'
import {showDate} from '../shared/dates'
type Props={v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>,go:(tab:string)=>void}
export function OfficialBilling({v,busy,send,go}:Props){
 const done=v.preferences?.official
 if(done)return <article><h3>Official billing is on</h3><p>Started {showDate(done.started.slice(0,10))} · Approved by {done.accountant} on {showDate(done.approved)}.</p>
 <p>New bills print without the test label and must have an HSN and GST rate on every item. Bills saved earlier keep their test label and stay in reports.</p></article>
 const problems=officialProblems(v),flagged=rateReview(v).filter(x=>x.notes.length).length
 const place=(text:string)=>text.endsWith('in Business.')?'Business':text.endsWith('settings.')?'Safety & settings':'Backups'
 return <><article><h3>What changes</h3><p>Until this is complete, every bill is marked TEST COPY · NOT FOR TAX USE. Afterwards new bills are issued as Tax Invoice or Bill of Supply, and an item without an HSN or GST rate cannot be billed. This cannot be switched back.</p>
 <p>Start on a day when the old system has stopped. Bills saved here during testing stay in your stock, dues and GST reports, so cancel any that were only trials first.</p></article>
 <article><h3>Set up in ShopDesk</h3>
 {problems.length?<ul className="todo">{problems.map(x=><li key={x}><span>{x}</span><button className="secondary" onClick={()=>go(place(x))}>Open {place(x)}</button></li>)}</ul>:<p role="status">Everything ShopDesk can check is ready.</p>}
 {flagged>0&&<p className="warn">{flagged} {flagged===1?'product has':'products have'} an HSN or GST rate worth checking. <button className="secondary" onClick={()=>go('GST reports')}>Open GST reports</button></p>}</article>
 <article><h3>Your confirmation</h3><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget)
  send('official',{password:f.get('officialOwner'),accountant:f.get('accountant'),approved:f.get('approved'),checks:ownerChecks.map(([k])=>k).filter(k=>f.has('check.'+k))})}}>
 <fieldset disabled={busy||!!problems.length}>{ownerChecks.map(([k,text])=><label className="checkline" key={k}><input type="checkbox" name={'check.'+k} required/>{text}</label>)}
 <div className="fields"><label>Accountant’s name or initials<input name="accountant" required minLength={2} maxLength={120} autoComplete="off"/></label><label>Date they approved<input name="approved" type="date" required/></label>
 <label>Sign-in password<input name="officialOwner" type="password" required maxLength={128} autoComplete="current-password"/></label></div>
 <div className="actions"><button>Start official billing</button></div></fieldset></form></article></>
}
