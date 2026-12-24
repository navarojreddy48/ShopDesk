import type {View} from './types'
// Points for an accountant to check. ShopDesk never changes a rate or HSN by itself.
export function rateNotes(category:string,hsn:string,gst:string){
 const out:string[]=[],n=Number(gst)
 if(!hsn)out.push('HSN missing')
 else if(!/^[0-9]{4}([0-9]{2}){0,2}$/.test(hsn))out.push('HSN needs 4, 6 or 8 digits')
 if(gst.trim()==='')return [...out,'GST rate missing']
 if([12,28].includes(n))out.push(n+'% was largely withdrawn in September 2025')
 else if(![0,5,18,40].includes(n))out.push('Unusual GST rate')
 if(hsn.startsWith('31')&&n!==5&&n!==18)out.push('Fertilizer HSN is usually 5%')
 if(hsn.startsWith('3808')&&n!==18&&n!==5)out.push('Pesticide HSN is usually 18%, or 5% for listed bio-pesticides')
 if(hsn.startsWith('1209')&&n!==0)out.push('Seed for sowing is usually 0%')
 const expected=({Fertilizer:['31'],Pesticide:['3808'],Seed:['12','07','10']} as Record<string,string[]>)[category]
 if(expected&&hsn&&!expected.some(x=>hsn.startsWith(x)))out.push('HSN is unusual for '+category.toLowerCase())
 return out
}
export function rateReview(v:View){
 const details=new Map(v.masters!.details.filter(d=>d.kind==='product').map(d=>[d.id,d.data]))
 return v.inventory!.products.map(p=>{const gst=details.get(p.id)?.gst||'';return {p,gst,notes:rateNotes(p.category,p.hsn,gst)}})
  .sort((a,b)=>b.notes.length-a.notes.length||a.p.category.localeCompare(b.p.category)||a.p.name.localeCompare(b.p.name))
}
