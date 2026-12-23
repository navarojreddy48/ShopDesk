import type {View} from '../shared/types'
import {accountFields,itemFields,formats} from '../shared/master'
export function withExtras(form:HTMLFormElement){
 const data=new FormData(form),extra:Record<string,string>={}
 for(const key of Array.from(data.keys()))if(key.startsWith('extra.')){
  extra[key.slice(6)]=String(data.get(key));data.delete(key)
 }
 return {...Object.fromEntries(data),extra}
}
export function Extras({v,kind,id,expanded,farmer}:{farmer?:boolean,expanded?:boolean,v:View,kind:'party'|'product',id?:number}){
 const old=v.masters!.details.find(d=>d.kind===kind&&d.id===id)?.data||{}
 const party=kind==='party'
 const field=([k,label]:[string,string])=><label key={k}>{label}<input name={'extra.'+k} defaultValue={old[k]} maxLength={k.endsWith('Tail')?4:120} pattern={formats[k]} onInvalid={e=>{const section=e.currentTarget.closest('details');if(section)section.open=true}}/></label>
 const fields=Object.entries(party?accountFields:itemFields)
 const primary=([k]:[string,string])=>(!party&&k==='gst')||(farmer&&(k==='father'||k==='aadhaarTail'))
 return <>{fields.filter(primary).map(field)}<details open={expanded} className="extraFields"><summary>{party?'Place, broker and account details':'Technical code, wholesale pricing and item details'}</summary>
 <div className="fields">
 {(party?['Place','Broker']:['Technical']).map(k=><label key={k}>{k} code<select name={'extra.'+k} defaultValue={old[k]||''} onChange={e=>{
   const r=v.masters!.records.find(x=>x.kind===k&&x.code===e.target.value)
   if(!r)return
   const fill=(key:string,value:string)=>{const input=e.target.form!.elements.namedItem(key) as HTMLInputElement;input.value=value}
   if(k==='Technical'){fill('technical',r.name);if(r.hsn)fill('hsn',r.hsn)}
   if(k==='Place')fill('village',r.name)
 }}><option value="">No link</option>{v.masters!.records.filter(x=>x.kind===k&&(x.active||x.code===old[k])).map(x=><option key={x.code} value={x.code}>{x.code} · {x.name}{x.active?'':' (archived)'}</option>)}</select></label>)}
 {fields.filter(entry=>!primary(entry)).map(field)}
 </div><p>{party?'Choosing a place fills the village or town. Store only the last four digits of sensitive identifiers.':'Selecting a technical code fills the name and available HSN. Check the defaults before saving. Opening quantities belong in Inventory by batch.'}</p></details></>
}
