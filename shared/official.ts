import type {View} from './types'
import {validGST} from './invoiceChecks'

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
