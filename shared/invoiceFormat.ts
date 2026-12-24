import type {Invoice} from './sales'
// A regular GST shop issues a tax invoice for taxed goods and a bill of supply for exempt goods.
// One bill holding both, for a buyer without GSTIN, may use the combined title.
// The shop's two numbers as they print on every document. Entries without a real number are left out.
export function shopContacts(p?:{phone?:string,legacyProfile?:{alternate?:string}}){
 const digits=(x:string)=>x.replace(/\D/g,'').slice(-10),out:string[]=[]
 for(const raw of [p?.phone,p?.legacyProfile?.alternate]){const x=(raw||'').trim();if(digits(x).length>=6&&!out.some(y=>digits(y)===digits(x)))out.push(x)}
 // Unbreakable spaces keep a number on one line.
 return out.map(x=>x.replace(/ +/g,'\u00a0'))
}
export const isExempt=(s:Invoice,i:number)=>s.draft.tax==='None'||!Number(s.draft.lines[i].gst)
// Freight, hamali and other charges added to one line, in paise.
export function lineCharge(s:Invoice,i:number){
 const r=s.result.lines[i]
 return (s.draft.inclusive?r.total:r.base)-(r.gross-r.cut-r.share)
}
// Each part of the tax is printed with its own rate.
export const partRate=(s:Invoice,i:number)=>String(Number(s.draft.lines[i].gst)/(s.draft.tax==='Local'?2:1))+'%'
export function invoiceTitle(s:Invoice){
 if(!s.gstin)return 'Invoice'
 const taxed=s.draft.tax!=='None'&&s.draft.lines.some(l=>Number(l.gst)>0),exempt=s.draft.tax==='None'||s.draft.lines.some(l=>!Number(l.gst))
 return !taxed?'Bill of Supply':exempt&&!s.customerGST?'Invoice-cum-Bill of Supply':'Tax Invoice'
}
export type TaxRow={hsn:string,rate:string,base:number,cg:number,sg:number,ig:number}
export function taxSummary(s:Invoice){
 const rows=new Map<string,TaxRow>()
 s.draft.lines.forEach((l,i)=>{
  const hsn=s.details[i].hsn||'—',rate=String(Number(l.gst)),key=hsn+'/'+rate,r=s.result.lines[i]
  const x=rows.get(key)||{hsn,rate,base:0,cg:0,sg:0,ig:0}
  x.base+=r.base;x.cg+=r.cg;x.sg+=r.sg;x.ig+=r.ig
  rows.set(key,x)
 })
 return [...rows.values()].sort((a,b)=>a.hsn.localeCompare(b.hsn)||Number(a.rate)-Number(b.rate))
}
