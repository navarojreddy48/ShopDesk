import {money} from '../shared/payables'

export function PreviousBalance({amount,supplier=false}:{amount:bigint,supplier?:boolean}){
 const direction=amount===0n?'Settled':amount>0n?'Shop owes':supplier?'Supplier owes':'Customer owes'
 return <span role="status" className={'previousBalance '+(amount===0n?'settled':amount>0n?'payable':'receivable')}>
  Previous balance · {direction} {money(amount<0n?-amount:amount)}
 </span>
}
