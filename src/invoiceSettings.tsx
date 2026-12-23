import {useState} from 'react'
import {validVpa} from '../shared/invoiceChecks'
const key=(shop:string,gst:string)=>'invoice.v1.'+JSON.stringify([shop,gst])
const blank={logo:'',id:'',paper:'A4',telugu:false}
export function preferences(shop:string,gst:string){
 try{
  const x=JSON.parse(window.localStorage.getItem(key(shop,gst))||'null')
  if(x&&typeof x.logo==='string'&&(!x.logo||/^data:image[/](png|jpeg);base64,/.test(x.logo))&&typeof x.id==='string'&&['A4','A5','80'].includes(x.paper))return x as typeof blank
 }catch{}
 return blank
}
export function InvoiceSettings({shop,gst}:{shop:string,gst:string}){
 const [x,set]=useState(()=>preferences(shop,gst)),[msg,say]=useState(''),[loading,wait]=useState(false)
 function update(p:Partial<typeof blank>){set(old=>({...old,...p}));say('')}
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
 <p>Saved on this device for this business name and GSTIN. Leave UPI ID blank to disable payment codes. Verify the recipient in your UPI app before sharing a code.</p>
 <form onSubmit={e=>{e.preventDefault()
 if(x.id&&!validVpa(x.id))return say('Check the UPI ID, including the @ handle.')
 try{window.localStorage.setItem(key(shop,gst),JSON.stringify(x));say('Invoice preferences saved.')}catch{say('Could not save. Check local storage or use a smaller logo.')}
 }}>
 <div className="fields">
 <label>Paper size<select value={x.paper} onChange={e=>update({paper:e.target.value})}><option>A4</option><option>A5</option><option value="80">80 mm receipt</option></select></label>
 <label>Invoice language<select value={x.telugu?'te':'en'} onChange={e=>update({telugu:e.target.value==='te'})}><option value="en">English</option><option value="te">తెలుగు</option></select></label>
 <label>UPI ID for unpaid invoices<input name="payeeVpa" maxLength={192} value={x.id} onChange={e=>update({id:e.target.value.trim()})}/></label>
 <label>Business logo<input type="file" disabled={loading} accept="image/png,image/jpeg" onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value=''}}/></label></div>
 <div className="actions">{x.logo&&<><img height="54" alt="Business logo" src={x.logo}/><button type="button" className="secondary" onClick={()=>update({logo:''})}>Remove logo</button></>}
 <button disabled={loading}>Save invoice preferences</button><span role="status">{msg}</span></div></form></article>
}
