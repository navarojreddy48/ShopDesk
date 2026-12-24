import {useState} from 'react'
import {plainInvoice,previewFirst,usePrinters,type InvoiceChoices} from './office'
import type {Command,View} from '../shared/types'
// Choices saved by versions before 0.19 in this window's own storage.
export function earlierChoices(shop:string,gst:string):InvoiceChoices|undefined{
 try{
  const x=JSON.parse(window.localStorage.getItem('invoice.v1.'+JSON.stringify([shop,gst]))||'null')
  if(x&&typeof x.logo==='string'&&(!x.logo||/^data:image[/](png|jpeg);base64,/.test(x.logo))&&typeof x.id==='string'&&['A4','A5','80'].includes(x.paper))
   return {logo:x.logo,id:x.id,paper:x.paper,telugu:!!x.telugu,bank:false}
 }catch{/* Nothing usable was saved. */}
}
export function InvoiceSettings({v,busy,send}:{v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}){
 const tail=v.profile?.legacyProfile?.accountTail
 const [x,set]=useState<InvoiceChoices>(()=>v.preferences?.invoice||plainInvoice),[msg,say]=useState(''),[loading,wait]=useState(false)
 const [printer,pickPrinter]=useState(v.preferences?.printer||''),{names}=usePrinters()
 function update(p:Partial<InvoiceChoices>){set(old=>({...old,...p}));say('')}
 async function upload(f:File){
  wait(true)
  try{
   if(!['image/png','image/jpeg'].includes(f.type)||f.size>1024*1024)throw Error()
   const logo=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(f)})
   const img=new Image();img.src=logo;await img.decode()
   if(img.width*img.height>16000000)throw Error()
   update({logo})
  }catch{say('Choose a valid PNG or JPEG up to 1 MB and 16 megapixels.')}
  finally{wait(false)}
 }
 return <article><h3>Invoice printing</h3>
 
 <form onSubmit={async e=>{e.preventDefault()
 if(await send('preferences',{invoice:x,printer}))say('Invoice preferences saved.')
 }}>
 <div className="fields">
 <label>Paper size<select name="defaultPaper" value={x.paper} onChange={e=>update({paper:e.target.value as InvoiceChoices['paper']})}><option value="Half">Half A4 for retail, full A4 for wholesale</option><option>A4</option><option>A5</option><option value="80">80 mm receipt</option></select></label>
 <label>Bill printer<select name="billPrinter" value={printer} onChange={e=>{pickPrinter(e.target.value);say('')}}><option value="">{names.length===1?names[0]+' (only printer)':names.length?'Choose a printer':'No printer found on this PC'}</option>{[...new Set([...names,...(printer&&printer!==previewFirst?[printer]:[])])].map(n=><option key={n} value={n}>{n}{names.includes(n)?'':' (not connected)'}</option>)}<option value={previewFirst}>Show a preview first</option></select></label>
 <label>Invoice language<select value={x.telugu?'te':'en'} onChange={e=>update({telugu:e.target.value==='te'})}><option value="en">English</option><option value="te">తెలుగు</option></select></label>
 <label>Business logo<input type="file" disabled={loading} accept="image/png,image/jpeg" onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value=''}}/></label>
 <label className="checkline"><input type="checkbox" name="printBank" disabled={!tail} checked={x.bank&&!!tail} onChange={e=>update({bank:e.target.checked})}/>{tail?'Print bank details on invoices':'Add bank details above to print them on invoices'}</label></div>
 <div className="actions">{x.logo&&<><img height="54" alt="Business logo" src={x.logo}/><button type="button" className="secondary" onClick={()=>update({logo:''})}>Remove logo</button></>}
 <button disabled={loading||busy}>Save invoice preferences</button><span role="status">{msg}</span></div></form></article>
}
