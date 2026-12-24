export type BasketLine={lot:number,quantity:string,rate:string,discount:string,gst:string}
export type Draft={hamali?:string,freight?:string,otherCharges?:string,allowShortage?:boolean,period:number,date:string,series:string,party:number|null,tax:'None'|'Local'|'Interstate',inclusive:boolean,place:string,round:boolean,discount:string,cash:string,upi:string,card:string,lines:BasketLine[],request:string}
function parse(s:string,scale:number){
 if(!new RegExp('^[0-9]{1,9}([.][0-9]{1,'+scale+'})?$').test(s))throw Error('Use positive numbers, up to '+scale+' decimal places.')
 const [whole,part='']=s.split('.')
 return BigInt(whole+part.padEnd(scale,'0'))
}
const safe=(n:bigint)=>{
 if(n>99999999999999n)throw Error('Invoice amount exceeds the supported range.')
 return Number(n)
}
const halfUp=(n:bigint,d:bigint)=>(2n*n+d)/(2n*d)
// Rule 1 split a line's tax in two and gave any odd paisa to SGST. Rule 2 works out CGST and SGST alike, so they
// always match; the line total is the same. Saved bills keep the rule they were made with.
export type TaxRule=1|2
export function calculate(d:Draft,rule:TaxRule=2){
 const raw=d.lines.map(l=>{
  const q=parse(l.quantity,3),r=parse(l.rate,3),cut=parse(l.discount,2),gst=parse(l.gst,2)
  if(!q||!r)throw Error('Enter a positive quantity and rate.')
  if(gst>10000n||d.tax==='None'&&gst)throw Error('Check the selected tax mode and rate.')
  const gross=halfUp(q*r,10000n)
  if(cut>=gross)throw Error('Each item must retain a positive amount after discount.')
  return {gross,cut,gst,value:gross-cut}
 })
 const subtotal=raw.reduce((n,l)=>n+l.value,0n),discount=parse(d.discount,2)
 if(discount>=subtotal)throw Error('Invoice discount must be below the item subtotal.')
 const charges=parse(d.hamali??'0',2)+parse(d.freight??'0',2)+parse(d.otherCharges??'0',2)
 if(charges&&!d.series.startsWith('F'))throw Error('Additional charges apply to fertilizer only.')
 // Cumulative allocation keeps every paise, even on mixed-rate invoices.
 let cumulative=0n,allocated=0n,charged=0n
 const lines=raw.map(l=>{
  cumulative+=l.value
  const target=halfUp(discount*cumulative,subtotal),share=target-allocated
  allocated=target
  const nextCharge=halfUp(charges*cumulative,subtotal)
  const value=l.value-share+(nextCharge-charged)
  charged=nextCharge
  if(value<=0n)throw Error('Reduce the discount to retain a positive amount on every line.')
  const whole=10000n+(d.inclusive?l.gst:0n)
  const tax=rule===2&&d.tax==='Local'?2n*halfUp(value*l.gst,2n*whole):halfUp(value*l.gst,whole)
  const base=d.inclusive?value-tax:value
  const cg=d.tax==='Local'?tax/2n:0n,sg=d.tax==='Local'?tax-cg:0n,ig=d.tax==='Interstate'?tax:0n
  return {gross:safe(l.gross),cut:safe(l.cut),share:safe(share),base:safe(base),cg:safe(cg),sg:safe(sg),ig:safe(ig),total:safe(base+tax)}
 })
 const sum=(k:keyof typeof lines[number])=>safe(lines.reduce((n,l)=>n+BigInt(l[k]),0n))
 const before=sum('total'),total=d.round?Math.floor((before+50)/100)*100:before
 if(!total)throw Error('The rounded total must be positive.')
 const cash=safe(parse(d.cash,2)),upi=safe(parse(d.upi,2)),card=safe(parse(d.card,2))
 return {lines,gross:sum('gross'),discount:sum('cut')+Number(discount),base:sum('base'),cg:sum('cg'),sg:sum('sg'),ig:sum('ig'),before,rounding:total-before,total,cash,upi,card,due:total-cash-upi-card}
}
export type Invoice={rule?:2,official?:true,licence?:string,versions?:string[],internalNumber?:string,number:string,seq:number,draft:Draft,shop:string,address:string,gstin:string,customer:string,customerAddress:string,customerGST:string,details:{costRate?:string,sku:string,name:string,brand?:string,batch:string,made?:string,expiry:string,unit:string,hsn:string,movement:number}[],result:ReturnType<typeof calculate>}
export const rupees=(n:number)=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
export function seriesFor(category:string){return ({Fertilizer:'F',Seed:'S',Pesticide:'P',Other:'O'} as Record<string,string>)[category]}

export function localPlace(gstin:string){
 const code=gstin.slice(0,2)
 return code==='36'?'36 Telangana':code==='37'?'37 Andhra Pradesh':''
}
export function supplyIssue(gstin:string,tax:Draft['tax'],place:string){
 if(tax==='None')return ''
 const home=gstin.slice(0,2),dest=place.trim().slice(0,2)
 if(!/^\d{2}$/.test(home))return 'Enter the business GSTIN in Business before adding GST.'
 if(!/^\d{2}\s+\S/.test(place.trim()))return 'Enter the two-digit state code followed by the state name.'
 if((dest===home)!==(tax==='Local'))return 'Shop state '+(localPlace(gstin)||home)+' and supply code '+dest+'. '+(dest===home?'Check the destination or choose CGST + SGST for a local sale.':'Check the destination or choose IGST for an interstate sale.')
 return ''
}
