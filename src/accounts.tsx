import {showDate} from '../shared/dates'
import {useState} from 'react'
import type {View} from '../shared/types'
import {ageing} from '../shared/ageing'
import {money} from '../shared/payables'

declare global{interface Window{whatsappDraft:(phone:string,text:string)=>Promise<void>}}
export function Ageing({v,open}:{v:View,open:(id:number)=>void}){
 const year=v.profile!.active!,start=year+'-04-01',end=(year+1)+'-03-31'
 const now=new Date(),today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const [date,day]=useState(today>end?end:today<start?start:today)
 const [side,filter]=useState('All'),[query,search]=useState(''),[interest,toggle]=useState(false)
 const [rate,change]=useState(''),[grace,delay]=useState('30')
 const valid=/^\d{1,3}(\.\d{1,2})?$/.test(rate)&&+rate>0&&/^\d{1,4}$/.test(grace)
 const rows=ageing(v,date,interest&&valid?Math.round(+rate*100):0,valid?+grace:0)
  .filter(x=>(side==='All'||(side==='Receivable')===(x.net>0n))&&[x.p.name,x.p.phone,x.p.code].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const due=rows.filter(x=>x.net>0n).reduce((n,x)=>n+x.net,0n),pay=rows.reduce((n,x)=>x.net<0n?n-x.net:n,0n)
 return <>
 <div className="fields outputTools">
  <label>As of<input type="date" min={start} max={end} value={date} onChange={e=>{if(e.target.value>=start&&e.target.value<=end)day(e.target.value)}}/></label>
  <label>Balances<select value={side} onChange={e=>filter(e.target.value)}>{['All','Receivable','Payable'].map(x=><option key={x}>{x}</option>)}</select></label>
  <label>Find account<input value={query} placeholder="Name, code or phone" onChange={e=>search(e.target.value)}/></label>
  <label className="checkline"><input type="checkbox" name="interest" checked={interest} onChange={e=>toggle(e.target.checked)}/>Estimate interest</label>
  {interest&&<><label>Annual rate %<input type="number" name="annualRate" min="0" step=".01" value={rate} onChange={e=>change(e.target.value)}/></label>
   <label>Grace period (days)<input type="number" min="0" value={grace} onChange={e=>delay(e.target.value)}/></label></>}
 </div>
 <h3>As of {showDate(date)} · Receivable {money(due)} · Payable {money(pay)}</h3>
 <p>Age starts on the bill date. Balances carried by Year opening keep their bill dates. Typed openings start on the first day of the financial year. Unassigned payments reduce the oldest dues first. Archive-only bills are excluded.</p>
 {interest&&<p>{valid?'Estimated simple interest on remaining receivables at '+rate+'% per year after '+grace+' days, using 365 days. No ledger changes.':'Enter a positive annual rate and whole grace days.'}</p>}
 {rows.length?<div className="stocktable"><table className={'n3 n4 n5 n6 n7'+(interest?' n8':'')}><thead><tr><th>Account</th><th>Balance</th><th>0–30 days</th><th>31–60</th><th>61–90</th><th>91+</th><th>Total</th>{interest&&<th>Interest</th>}<th className="outputTools">View</th></tr></thead>
 <tbody>{rows.map(x=><tr key={x.p.id}><td>{x.p.name} · {x.p.code}</td><td>{x.net>0n?'Receivable':'Payable'}</td>{x.buckets.map((n,i)=><td key={i}>{money(n)}</td>)}<td><b>{money(x.net>0n?x.net:-x.net)}</b></td>
 {interest&&<td>{valid&&x.net>0n?money(x.interest):'—'}</td>}<td className="outputTools"><button className="secondary" onClick={()=>open(x.p.id)}>Ledger</button></td></tr>)}</tbody></table></div>:<p>No outstanding balances match these filters.</p>}</>
}
export function ShareLedger({v,id,net,reminderDate}:{v:View,id:number,net:bigint,reminderDate?:string}){
 const person=v.book!.people.find(p=>p.id===id)!
 const raw=person.phone.replace(/[^0-9]/g,'')
 const [phone,setPhone]=useState(raw.length===10?'91'+raw:raw)
 const [text,edit]=useState('Hello '+person.name+', '+(net>0n?'your outstanding balance with '+v.shop+(reminderDate?' as of '+showDate(reminderDate):'')+' is '+money(net)+'. Please arrange payment or let us know if already paid.':'here is your account statement from '+v.shop+'.'))
 const [status,note]=useState(''),[busy,wait]=useState(false)
 async function prepare(pdf:boolean){
  wait(true);note('')
  try{
   if(pdf){
    const result=await window.saveDocument({format:'pdf',title:'Ledger '+person.code,rows:[]})
    if(!result.startsWith('Saved ')){note(result);return}
    note(result+' · Attach this PDF in WhatsApp before sending.')
   }
   await window.whatsappDraft(phone,text)
  }catch{note('Could not prepare the draft. Check the saved file and WhatsApp connection.')}
  finally{wait(false)}
 }
 const disabled=busy||!/^\d{8,15}$/.test(phone)||!text.trim()
 return <details open={reminderDate?true:undefined} className="outputTools accountShare"><summary>{reminderDate?'WhatsApp payment reminder':'WhatsApp reminder and ledger PDF'}</summary>
 <label>Phone with country code<input name="reminderPhone" inputMode="tel" value={phone} onChange={e=>setPhone(e.target.value.replace(/[^0-9]/g,''))}/></label>
 <label>Message<textarea rows={3} maxLength={1000} value={text} onChange={e=>edit(e.target.value)}/></label>
 <p>Check the recipient and message. WhatsApp opens a draft for manual sending. {!reminderDate&&'Attach any saved PDF yourself.'}</p>
 <div className="actions"><button disabled={disabled} onClick={()=>prepare(false)}>Open WhatsApp draft</button>{!reminderDate&&<button className="secondary" disabled={disabled} onClick={()=>prepare(true)}>Save PDF and open WhatsApp</button>}</div>
 <p role="status">{status}</p></details>
}
