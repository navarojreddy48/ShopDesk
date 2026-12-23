export const emptyCharges=()=>({hamali:'0',freight:'0',otherCharges:'0',discount:'0',round:true})
export type BillCharges=ReturnType<typeof emptyCharges>&{amounts:string[],discounts:string[]}
function cents(s:string){
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(s))throw Error('Enter amounts with up to two decimal places.')
 const [n,p='']=s.split('.')
 return BigInt(n+p.padEnd(2,'0'))
}
export function priceBill(a:BillCharges){
 const weights=a.amounts.map((n,i)=>cents(n)-cents(a.discounts[i]))
 if(weights.some(n=>n<=0n))throw Error('Each item discount must be below its line amount.')
 const sum=weights.reduce((n,x)=>n+x,0n)
 if(cents(a.discount)>=sum)throw Error('Bill discount must be below the subtotal.')
 const before=sum-cents(a.discount)+cents(a.hamali)+cents(a.freight)+cents(a.otherCharges)
 const total=a.round?(before+50n)/100n*100n:before
 let cumulative=0n,posted=0n
 const lines=weights.map(w=>{
  cumulative+=w
  const next=(2n*total*cumulative+sum)/(2n*sum),value=next-posted
  if(value<=0n||value>999999999999n)throw Error('Check the adjusted line amount.')
  posted=next
  return value
 })
 return {total,lines,rounding:total-before}
}

// Quantity is in thousandths, rate in millionths of a rupee. Round once to paise.
export function purchaseAmount(qty:string,rate:string){
 if(!/^\d{1,9}(\.\d{1,3})?$/.test(qty)||!/^\d{1,13}(\.\d{1,6})?$/.test(rate))return ''
 const scaled=(s:string,n:number)=>{const [a,b='']=s.split('.');return BigInt(a+b.padEnd(n,'0'))}
 const value=(scaled(qty,3)*scaled(rate,6)+5000000n)/10000000n
 return String(value/100n)+'.'+String(value%100n).padStart(2,'0')
}
