import type {View} from './types'
import {validGST} from './invoiceChecks'

// The licence printed on each kind of bill.
export function licenceFor(series:string,p?:{fertilizer:string,wholesale:string,pesticide:string,seed:string}){
 return p?({FR:p.fertilizer,FW:p.wholesale,PR:p.pesticide,PW:p.pesticide,SR:p.seed,SW:p.seed} as Record<string,string>)[series]||'':''
}
// Rules for a new official bill. The sale screen shows them early and saving enforces them.
// Fertilizer details follow Form M of the Fertiliser (Control) Order, 1985.
export function officialSaleIssue(x:{series:string,licence:string,buyer?:{name:string,place:string,gstin:string},rates:string[]}){
 if(x.buyer?.gstin&&x.rates.some(r=>Number(r)>0)&&x.rates.some(r=>!Number(r)))return 'This customer has a GSTIN. Make two bills: one for items with GST and one for items without GST.'
 if(x.series[0]!=='F')return ''
 if(!x.buyer||!x.buyer.name.trim()||!x.buyer.place.trim())return 'Official fertilizer bills need the customer’s name and village or address.'
 if(!x.licence.trim())return 'Enter the '+(x.series==='FW'?'wholesale':'fertilizer')+' licence number in Business. Official fertilizer bills need it.'
 return ''
}
// What only the owner can confirm before bills lose their test label.
export const ownerChecks=[
 ['format','My accountant has approved a printed sample bill, including its title, GST and HSN summary.'],
 ['rates','My accountant has checked the GST rate and HSN list.'],
 ['openings','Opening dues, cash and bank balances for this year are entered and checked.'],
 ['stock','Stock has been counted and corrected in ShopDesk.'],
 ['parallel','I will stop issuing bills from the old system from this moment, so numbers cannot be used twice.']
] as const
// Conditions ShopDesk can check itself.
export function officialProblems(v:View,now=new Date()){
 const p=v.profile,x=v.preferences,out:string[]=[]
 if(!validGST(p?.gstin||''))out.push('Enter a valid business GSTIN in Business.')
 if(!p?.address.trim())out.push('Enter the business address in Business.')
 if(v.backupLock?.state!=='ready')out.push('Set a backup password in Backups.')
 if(!x?.offsite)out.push('Choose an off-PC backup drive in Backups.')
 else if(x.offsite.sameDisk===true)out.push('Choose a backup drive that is not on the same disk as ShopDesk. One disk failure would lose both copies.')
 else if(!x.offsite.last||now.getTime()-Date.parse(x.offsite.last)>7*86400000)out.push('Make an off-PC backup copy in Backups. The last one is missing or over a week old.')
 if(x?.numbers?.confirm)out.push('Confirm the last printed bill numbers in Safety & settings.')
 return out
}
