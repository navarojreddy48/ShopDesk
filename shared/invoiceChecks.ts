import {calculate,supplyIssue,type Invoice} from './sales'

export function validGST(raw:string){
 const id=raw.trim().toUpperCase(),alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
 if(!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(id)||id.startsWith('00'))return false
 let sum=0
 for(let i=0;i<14;i++){
  const v=alphabet.indexOf(id[i])*(1+i%2)
  sum+=Math.floor(v/36)+v%36
 }
 return alphabet[(36-sum%36)%36]===id[14]
}
export function issues(s:Invoice){
 const d=s.draft,out:string[]=[]
 if(d.tax!=='None'){
  if(!validGST(s.gstin||''))out.push('Check business GSTIN')
  const problem=supplyIssue(s.gstin||'',d.tax,d.place)
  if(problem)out.push(problem)
  d.lines.forEach((_,i)=>{if(!/^[0-9]{4}([0-9]{2}){0,2}$/.test(s.details[i]?.hsn||''))out.push('Check HSN on line '+(i+1))})
 }
 if(s.customerGST&&!validGST(s.customerGST))out.push('Check customer GSTIN')
 try{
  const {lines,...totals}=calculate(d,s.rule??1)
  if(Object.entries(totals).some(([k,v])=>v!==s.result[k as keyof typeof totals])||
   lines.length!==s.result.lines.length||lines.some((line,i)=>Object.entries(line).some(([k,v])=>v!==s.result.lines[i]?.[k as keyof typeof line])))out.push('Saved amounts differ from recalculation')
 }catch{out.push('Unable to recalculate invoice')}
 return out
}
export const validVpa=(v:string)=>/^[a-z0-9][a-z0-9._-]{1,127}@[a-z][a-z0-9.-]{1,63}$/i.test(v)
export function paymentUri(id:string,name:string,due:number,ref:string){
 if(!validVpa(id)||!name.trim()||!Number.isSafeInteger(due)||due<=0)return ''
 return 'upi://pay?pa='+encodeURIComponent(id)+'&pn='+encodeURIComponent(name)+'&am='+(due/100).toFixed(2)+'&cu=INR&tn='+encodeURIComponent('Invoice '+ref)
}
